// Platform store: tenants, the signed-in session, each tenant's directory (org, licences, departments, users,
// roles, security, audit), shared notifications and personal preferences. Module data (CRM deals, …) lives in
// each module's own store; modules talk to this one through the hooks exported below.
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { canRole, roleFor, visibleOwners } from './access';
import { demoNow, resetDemoClock } from './clock';
import { SESSION } from './data/erp';
import { HOST_TENANT, OPERATORS, TENANTS, TENANT_DATA } from './data/tenants';
import { personById, setDirectory } from './people';
import { getModules } from './registry';

const STORAGE_KEY = 'vvs-platform-v2';
export const LEGACY_KEY = 'vvs-erp-v1'; // single-store version before the ERP split; migrated on first load

export const DEFAULT_PREFS = { timeFormat: '12h', weekStart: 'mon', language: 'en', startModule: null };

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const clone = (v) => JSON.parse(JSON.stringify(v));
const arr = (v, d, ok = isObj) => (Array.isArray(v) ? v.filter(ok) : d);
let uid = 100;
const nextId = (p) => `${p}${Date.now().toString(36)}${uid++}`;

/** Seed notifications contributed by each registered module (manifest.seed.notifications(tenantId)). */
const seedNotifications = (tenantIds) =>
  Object.fromEntries(
    tenantIds.map((t) => [
      t,
      getModules()
        .flatMap((m) => (m.seed?.notifications?.(t) || []).map((n) => ({ module: m.id, ...n })))
        .slice(0, 50),
    ]),
  );

const fresh = () => ({
  version: 2,
  tenants: clone(TENANTS),
  data: clone(TENANT_DATA),
  notifications: seedNotifications(TENANTS.map((t) => t.id)),
  prefs: {},
  session: { tenantId: HOST_TENANT, userId: SESSION.userId, viewAs: null, operator: null, signedIn: false },
});

/** Keep only well-formed records so one bad entry from an older version can't crash a page. */
function cleanErp(saved, base) {
  const s = isObj(saved) ? saved : {};
  return {
    ...base,
    org: { ...base.org, ...(isObj(s.org) ? s.org : {}) },
    modules: base.modules.map((m) => ({ ...m, ...((Array.isArray(s.modules) && s.modules.find((x) => isObj(x) && x.id === m.id)) || {}) })),
    departments: arr(s.departments, base.departments, (d) => isObj(d) && d.id && typeof d.name === 'string'),
    users: arr(s.users, base.users, (u) => isObj(u) && u.id && typeof u.name === 'string').map((u) => ({ ...u, access: isObj(u.access) ? u.access : {} })),
    roles: arr(s.roles, base.roles, (r) => isObj(r) && r.id && r.module && isObj(r.permissions)),
    security: isObj(s.security) ? { ...base.security, ...s.security } : base.security,
    audit: arr(s.audit, base.audit).slice(0, 500),
  };
}

function load() {
  const base = fresh();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (!isObj(s) || s.version !== 2) return base;
      const tenants = arr(s.tenants, base.tenants, (t) => isObj(t) && t.id && t.name);
      const data = Object.fromEntries(tenants.map((t) => [t.id, cleanErp(s.data?.[t.id], base.data[t.id] || base.data[HOST_TENANT])]));
      const sess = isObj(s.session) ? s.session : {};
      const tenantId = data[sess.tenantId] ? sess.tenantId : HOST_TENANT;
      const users = data[tenantId].users;
      const userId = users.some((u) => u.id === sess.userId) ? sess.userId : base.session.userId;
      return {
        ...base,
        tenants,
        data,
        notifications: { ...base.notifications, ...(isObj(s.notifications) ? Object.fromEntries(Object.entries(s.notifications).map(([k, v]) => [k, arr(v, [])])) : {}) },
        prefs: isObj(s.prefs) ? s.prefs : {},
        session: {
          tenantId,
          userId,
          viewAs: users.some((u) => u.id === sess.viewAs) ? sess.viewAs : null,
          operator: isObj(sess.operator) && data[sess.operator.tenantId] ? sess.operator : null,
          signedIn: !!sess.signedIn,
        },
      };
    }
    // first run of the ERP build: bring the single-store demo data across (directory, session, notifications)
    const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || 'null');
    if (isObj(legacy)) {
      const userId = isObj(legacy.session) && base.data[HOST_TENANT].users.some((u) => u.id === legacy.session.userId) ? legacy.session.userId : base.session.userId;
      const prefs = isObj(legacy.settings) ? { timeFormat: legacy.settings.timeFormat, weekStart: legacy.settings.weekStart } : {};
      return {
        ...base,
        data: { ...base.data, [HOST_TENANT]: cleanErp(legacy.erp, base.data[HOST_TENANT]) },
        notifications: { ...base.notifications, [HOST_TENANT]: arr(legacy.notifications, base.notifications[HOST_TENANT]).map((n) => ({ module: 'crm', ...n })) },
        prefs: { [`${HOST_TENANT}:${userId}`]: Object.fromEntries(Object.entries(prefs).filter(([, v]) => v)) },
        session: { ...base.session, userId, signedIn: true },
      };
    }
  } catch {
    /* corrupt storage: start fresh */
  }
  return base;
}

const tenantErp = (state, id = state.session.tenantId) => state.data[id] || state.data[HOST_TENANT];
const erpSet = (state, patch, id = state.session.tenantId) => ({ ...state, data: { ...state.data, [id]: { ...tenantErp(state, id), ...patch } } });
const prefKey = (s) => `${s.tenantId}:${s.userId}`;

function reducer(state, a) {
  const erp = tenantErp(state);
  switch (a.type) {
    // ---- tenant directory ----
    case 'erp/org.update':
      return erpSet(state, { org: { ...erp.org, ...a.patch } });
    case 'erp/user.add':
      return erpSet(state, { users: [{ id: nextId('u'), status: 'invited', mfa: false, lastActive: null, access: {}, ...a.user }, ...erp.users] });
    case 'erp/user.update':
      return erpSet(state, { users: erp.users.map((u) => (u.id === a.id ? { ...u, ...a.patch } : u)) });
    case 'erp/user.access':
      return erpSet(state, { users: erp.users.map((u) => (u.id === a.id ? { ...u, access: { ...u.access, [a.module]: a.role || undefined } } : u)) });
    case 'erp/user.remove':
      return erpSet(state, { users: erp.users.filter((u) => u.id !== a.id), departments: erp.departments.map((d) => (d.head === a.id ? { ...d, head: null } : d)) });
    case 'erp/dept.add':
      return erpSet(state, { departments: [...erp.departments, { id: nextId('d-'), head: null, ...a.dept }] });
    case 'erp/dept.update':
      return erpSet(state, { departments: erp.departments.map((d) => (d.id === a.id ? { ...d, ...a.patch } : d)) });
    case 'erp/dept.remove': {
      // children and people move up to the removed department's parent
      const gone = erp.departments.find((d) => d.id === a.id);
      if (!gone || !gone.parent) return state;
      return erpSet(state, {
        departments: erp.departments.filter((d) => d.id !== a.id).map((d) => (d.parent === a.id ? { ...d, parent: gone.parent } : d)),
        users: erp.users.map((u) => (u.dept === a.id ? { ...u, dept: gone.parent } : u)),
      });
    }
    case 'erp/role.add':
      return erpSet(state, { roles: [...erp.roles, { id: nextId('r-'), builtIn: false, permissions: {}, scope: 'own', ...a.role }] });
    case 'erp/role.update':
      return erpSet(state, { roles: erp.roles.map((r) => (r.id === a.id ? { ...r, ...a.patch } : r)) });
    case 'erp/role.remove': {
      // people holding the role fall back to a.fallback (or lose access to that module)
      const role = erp.roles.find((r) => r.id === a.id);
      if (!role || role.builtIn) return state;
      return erpSet(state, {
        roles: erp.roles.filter((r) => r.id !== a.id),
        users: erp.users.map((u) => (u.access?.[role.module] === a.id ? { ...u, access: { ...u.access, [role.module]: a.fallback || undefined } } : u)),
      });
    }
    case 'erp/module.update':
      return erpSet(state, { modules: erp.modules.map((m) => (m.id === a.id ? { ...m, ...a.patch } : m)) });
    case 'erp/security.update':
      return erpSet(state, { security: { ...erp.security, ...a.patch } });
    case 'erp/audit.add': {
      const t = a.tenantId || state.session.tenantId;
      return erpSet(state, { audit: [{ id: nextId('a'), ...a.entry }, ...tenantErp(state, t).audit].slice(0, 500) }, t);
    }

    // ---- session ----
    case 'session/viewAs':
      return { ...state, session: { ...state.session, viewAs: a.userId && a.userId !== state.session.userId ? a.userId : null } };
    case 'session/login':
      if (!state.data[a.tenantId]?.users.some((u) => u.id === a.userId)) return state;
      return { ...state, session: { tenantId: a.tenantId, userId: a.userId, viewAs: null, operator: null, signedIn: true } };
    case 'session/logout':
      return { ...state, session: { ...state.session, viewAs: null, operator: null, signedIn: false } };
    case 'session/operate': {
      // a Vạn Vật Số operator opens a customer tenant as its first active organization admin
      const target = state.data[a.tenantId];
      const admin = target?.users.find((u) => u.access?.admin === 'org-admin' && u.status !== 'suspended') || target?.users[0];
      if (!admin) return state;
      const operator = state.session.operator || { tenantId: state.session.tenantId, userId: state.session.userId };
      return { ...state, session: { ...state.session, tenantId: a.tenantId, userId: admin.id, viewAs: null, operator } };
    }
    case 'session/stopOperate':
      if (!state.session.operator) return state;
      return { ...state, session: { ...state.session, tenantId: state.session.operator.tenantId, userId: state.session.operator.userId, viewAs: null, operator: null } };

    // ---- platform (Vạn Vật Số console) ----
    case 'platform/tenant.add':
      return {
        ...state,
        tenants: [...state.tenants, a.tenant],
        data: { ...state.data, [a.tenant.id]: a.data },
        notifications: { ...state.notifications, [a.tenant.id]: [] },
      };
    case 'platform/tenant.update':
      return { ...state, tenants: state.tenants.map((t) => (t.id === a.id ? { ...t, ...a.patch } : t)) };
    case 'platform/license.update': {
      const d = tenantErp(state, a.tenantId);
      return erpSet(state, { modules: d.modules.map((m) => (m.id === a.module ? { ...m, ...a.patch, enabled: a.patch.licensed === false ? false : a.patch.enabled ?? (a.patch.licensed ? true : m.enabled) } : m)) }, a.tenantId);
    }

    // ---- shared notifications ----
    case 'notif/add': {
      const t = a.tenantId || state.session.tenantId;
      const list = state.notifications[t] || [];
      return { ...state, notifications: { ...state.notifications, [t]: [{ id: nextId('n'), read: false, meta: 'Just now', at: demoNow(), module: 'crm', ...a.n }, ...list].slice(0, 80) } };
    }
    case 'notif/read':
    case 'notif/readAll': {
      const t = state.session.tenantId;
      const hit = (n) => (a.type === 'notif/read' ? n.id === a.id : !a.module || n.module === a.module);
      return { ...state, notifications: { ...state.notifications, [t]: (state.notifications[t] || []).map((n) => (hit(n) ? { ...n, read: true } : n)) } };
    }

    // ---- personal preferences (account level, follow the person across modules) ----
    case 'prefs/set': {
      const k = prefKey(state.session.operator ? state.session.operator : state.session);
      return { ...state, prefs: { ...state.prefs, [k]: { ...(state.prefs[k] || {}), ...a.patch } } };
    }

    case 'reset': {
      const f = fresh();
      // stay signed in as the same person when they still exist in the fresh data
      const ok = f.data[state.session.tenantId]?.users.some((u) => u.id === state.session.userId);
      return { ...f, session: ok ? { ...state.session, viewAs: null } : f.session };
    }
    default:
      return state;
  }
}

// Which actions leave a line in the audit log. Actor = the signed-in user (not the previewed one).
function auditEntry(a, st) {
  const erp = tenantErp(st);
  const actor = st.session.userId;
  const op = st.session.operator;
  const via = (st.session.viewAs ? ` (previewing as ${personById(st.session.viewAs)?.name || st.session.viewAs})` : '') + (op ? ' (Vạn Vật Số operator)' : '');
  const e = (action, target, module, meta = '') => ({ at: demoNow(), actor, action, target, module, meta: meta + via, ip: '203.0.113.24' });
  const user = (id) => erp.users.find((u) => u.id === id);
  switch (a?.type) {
    case 'erp/user.add': return e('user.invited', a.user.email || a.user.name, 'admin', a.user.title || '');
    case 'erp/user.update': {
      const u = user(a.id);
      if (!u) return null;
      if (a.patch.status && a.patch.status !== u.status) return e(a.patch.status === 'suspended' ? 'user.suspended' : a.patch.status === 'active' ? 'user.reactivated' : 'user.updated', a.id, 'admin');
      return e('user.updated', a.id, 'admin', Object.keys(a.patch).join(', '));
    }
    case 'erp/user.access': {
      const r = erp.roles.find((x) => x.id === a.role);
      return e('user.access', a.id, 'admin', `${a.module} → ${r ? r.name : 'no access'}`);
    }
    case 'erp/user.remove': return e('user.deleted', user(a.id)?.name || a.id, 'admin');
    case 'erp/dept.add': return e('org.created', a.dept.name, 'admin');
    case 'erp/dept.update': return e('org.updated', erp.departments.find((d) => d.id === a.id)?.name || a.id, 'admin', Object.keys(a.patch).join(', '));
    case 'erp/dept.remove': return e('org.deleted', erp.departments.find((d) => d.id === a.id)?.name || a.id, 'admin');
    case 'erp/role.add': return e('role.created', a.role.name, 'admin', a.role.module);
    case 'erp/role.update': return e('role.updated', erp.roles.find((r) => r.id === a.id)?.name || a.id, 'admin', Object.keys(a.patch).join(', '));
    case 'erp/role.remove': return e('role.deleted', erp.roles.find((r) => r.id === a.id)?.name || a.id, 'admin');
    case 'erp/module.update': return e('module.updated', erp.modules.find((m) => m.id === a.id)?.name || a.id, 'admin', Object.entries(a.patch).map(([k, v]) => `${k}: ${v}`).join(', '));
    case 'erp/security.update': return e('security.updated', Object.keys(a.patch).join(', '), 'admin');
    case 'erp/org.update': return e('org.updated', erp.org.name, 'admin', Object.keys(a.patch).join(', '));
    case 'session/viewAs': return a.userId ? e('user.impersonated', a.userId, 'admin', 'Preview started') : null;
    default: return null;
  }
}

const StoreCtx = createContext(null);
const UiCtx = createContext(null);

export function PlatformProvider({ children }) {
  const [state, rawDispatch] = useReducer(reducer, undefined, load);
  const stRef = useRef(state);
  stRef.current = state;
  const dispatch = useCallback((a) => {
    if (a?.type === 'reset') resetDemoClock();
    const st = stRef.current;
    const entry = auditEntry(a, st);
    rawDispatch(a);
    if (entry) rawDispatch({ type: 'erp/audit.add', entry });
    // console actions land in the customer's own audit log, so their admins can see what support did
    if (a?.type === 'platform/license.update') rawDispatch({ type: 'erp/audit.add', tenantId: a.tenantId, entry: { at: demoNow(), actor: st.session.userId, action: 'module.updated', target: a.module, module: 'admin', meta: `${Object.entries(a.patch).map(([k, v]) => `${k}: ${v}`).join(', ')} (Vạn Vật Số console)`, ip: '203.0.113.24' } });
    if (a?.type === 'session/operate') rawDispatch({ type: 'erp/audit.add', tenantId: a.tenantId, entry: { at: demoNow(), actor: st.session.userId, action: 'user.impersonated', target: 'org-admin', module: 'admin', meta: 'Vạn Vật Số operator opened this organization', ip: '203.0.113.24' } });
  }, []);

  // test hook: end-to-end tests drive the store directly instead of writing storage and reloading
  if (typeof window !== 'undefined') window.__vvsDispatch = dispatch;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage unavailable: keep working in memory */
    }
  }, [state]);

  const tenantId = state.session.tenantId;
  const erp = tenantErp(state);
  setDirectory(erp.users);

  // Who is acting, what their roles allow, and whose records each module's data scope lets them see.
  const access = useMemo(() => {
    const { users, roles, departments } = erp;
    const real = users.find((u) => u.id === state.session.userId) || users[0];
    const me = (state.session.viewAs && users.find((u) => u.id === state.session.viewAs)) || real;
    const licensed = (id) => erp.modules.find((m) => m.id === id)?.enabled;
    const role = (module) => (licensed(module) ? roleFor(me, module, roles) : null);
    const can = (module, resource, action = 'view') => canRole(role(module), resource, action);
    const scopeFor = (module) => {
      const r = role(module);
      const scope = r?.scope || 'own';
      return { scope, owners: r ? visibleOwners(me, scope, users, departments) : new Set([me.id]) };
    };
    const crm = scopeFor('crm');
    const modules = erp.modules.filter((m) => m.enabled && !!role(m.id));
    const opRef = state.session.operator || { tenantId, userId: real.id };
    const operator = OPERATORS.find((o) => o.tenantId === opRef.tenantId && o.userId === opRef.userId)?.role || null;
    return { me, real, previewing: me.id !== real.id, role, can, scopeFor, scope: crm.scope, owners: crm.owners, modules, operator, operating: !!state.session.operator, tenantId };
  }, [erp, state.session, tenantId]);

  const prefs = useMemo(() => ({ ...DEFAULT_PREFS, ...(state.prefs[prefKey(state.session.operator || state.session)] || {}) }), [state.prefs, state.session]);
  const tenant = state.tenants.find((t) => t.id === tenantId) || state.tenants[0];
  const view = useMemo(
    () => ({ erp, session: state.session, tenant, tenants: state.tenants, data: state.data, notifications: state.notifications[tenantId] || [], prefs }),
    [erp, state.session, tenant, state.tenants, state.data, state.notifications, tenantId, prefs],
  );
  const store = useMemo(() => ({ state: view, fullState: view, dispatch, access }), [view, dispatch, access]);

  // UI-level state shared by every module: toasts and the open modal
  const [toasts, setToasts] = useState([]);
  const [modal, setModal] = useState(null); // {kind, props}
  const [palette, setPalette] = useState(false);
  const timers = useRef({});
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);
  const dismissToast = useCallback((id) => {
    clearTimeout(timers.current[id]);
    delete timers.current[id];
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);
  const toast = useCallback(
    (msg, opts = {}) => {
      const id = Math.random().toString(36).slice(2);
      setToasts((t) => {
        // only three fit on screen; the ones pushed out lose their timers too
        t.slice(0, -2).forEach((x) => {
          clearTimeout(timers.current[x.id]);
          delete timers.current[x.id];
        });
        return [...t.slice(-2), { id, msg, ...opts }];
      });
      timers.current[id] = setTimeout(() => dismissToast(id), opts.duration || 3800);
    },
    [dismissToast],
  );
  const ui = useMemo(
    () => ({ toasts, toast, dismissToast, modal, openModal: (kind, props = {}) => setModal({ kind, props }), closeModal: () => setModal(null), palette, setPalette }),
    [toasts, toast, dismissToast, modal, palette],
  );

  return (
    <StoreCtx.Provider value={store}>
      <UiCtx.Provider value={ui}>{children}</UiCtx.Provider>
    </StoreCtx.Provider>
  );
}

/** { state: {erp, session, tenant, tenants, notifications, prefs}, dispatch, access } */
export const useStore = () => useContext(StoreCtx);
export const usePlatform = useStore;
export const useUi = () => useContext(UiCtx);
/** Current actor, their roles, can(module, resource, action) and scopeFor(module). See access.js. */
export const useAccess = () => useContext(StoreCtx).access;
export const usePrefs = () => useContext(StoreCtx).state.prefs;
/** Shared notification center: optionally only one module's notifications. */
export function useNotifications(module) {
  const { state, dispatch } = useContext(StoreCtx);
  const list = module ? state.notifications.filter((n) => n.module === module) : state.notifications;
  return { list, unread: list.filter((n) => !n.read).length, add: (n) => dispatch({ type: 'notif/add', n: { module, ...n } }), readAll: () => dispatch({ type: 'notif/readAll', module }), read: (id) => dispatch({ type: 'notif/read', id }) };
}
/** Write an audit line from a module (deal created, channel connected, …). */
export function useAudit() {
  const { dispatch, state } = useContext(StoreCtx);
  return useCallback(
    (action, target, module, meta = '') => dispatch({ type: 'erp/audit.add', entry: { at: demoNow(), actor: state.session.userId, action, target, module, meta: meta + (state.session.viewAs ? ` (previewing as ${personById(state.session.viewAs)?.name || state.session.viewAs})` : ''), ip: '203.0.113.24' } }),
    [dispatch, state.session],
  );
}

export { personById };
