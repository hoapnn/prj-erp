import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { CONTACTS, DEALS, EVENTS, NOTIFICATIONS, REPS, TASKS } from './data/seed';
import { CHANNELS, CONNECTIONS, CONVERSATIONS } from './data/channels';
import { messaging } from './services/messaging';
import { QUARTER_END, TODAY_ISO, dayDiff } from './lib/format';
import { demoNow, resetDemoClock } from './lib/messaging';
import { applyTheme } from './lib/themes';
import { AUDIT, DEPARTMENTS, MODULES, ORG, ROLES, SECURITY, SESSION, USERS } from './data/erp';
import { canRole, roleFor, scopeCrm, visibleOwners } from './lib/access';

const STORAGE_KEY = 'vvs-erp-v1';
const TYPING_TIMEOUT = 8000; // ms without a fresh typing:true before the indicator clears itself

const DEFAULT_SETTINGS = {
  theme: 'emerald',
  radius: 18,
  quota: 250,
  timeFormat: '12h',
  weekStart: 'mon',
  workspace: 'Vạn Vật Số',
  widgets: { kpis: true, insights: true, revenue: true, forecast: true, closing: true, agenda: true },
  notify: { dealMoves: true, overdue: true, digest: false, mentions: true },
};

const fresh = () => ({
  tasks: TASKS,
  deals: DEALS,
  contacts: CONTACTS,
  events: EVENTS,
  notifications: NOTIFICATIONS,
  settings: DEFAULT_SETTINGS,
  connections: CONNECTIONS,
  conversations: CONVERSATIONS,
  // organisation-wide directory shared by every ERP module
  erp: {
    org: ORG,
    modules: MODULES.map(({ icon, ...m }) => m), // icons are attached at render time (not serialisable)
    departments: DEPARTMENTS,
    users: USERS,
    roles: ROLES,
    security: SECURITY,
    audit: AUDIT,
  },
  session: SESSION,
});

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const TASK_TYPES = ['call', 'email', 'meeting', 'todo'];
const PRIORITIES = ['high', 'medium', 'low'];
const STAGE_IDS = ['lead', 'qualified', 'proposal', 'negotiation', 'won'];

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fresh();
    const s = JSON.parse(raw);
    if (!isObj(s)) return fresh();
    const base = fresh();
    // keep only well-formed records so one bad entry from an older version can't crash a page
    const arr = (v, d, ok = isObj) => (Array.isArray(v) ? v.filter(ok) : d);
    const tasks = arr(s.tasks, base.tasks, (t) => isObj(t) && t.id && typeof t.due === 'string').map((t) => ({
      ...t,
      type: TASK_TYPES.includes(t.type) ? t.type : 'todo',
      priority: PRIORITIES.includes(t.priority) ? t.priority : 'medium',
      done: !!t.done,
    }));
    const deals = arr(s.deals, base.deals, (d) => isObj(d) && d.id && typeof d.close === 'string').map((d) => ({ ...d, stage: STAGE_IDS.includes(d.stage) ? d.stage : 'lead', value: Number(d.value) || 0 }));
    // receipts that were still in flight when the page closed will never arrive: settle them
    const conversations = arr(s.conversations, base.conversations, (c) => isObj(c) && c.id && CHANNELS[c.channel]).map((c) => ({
      ...c,
      unread: Number(c.unread) || 0,
      messages: arr(c.messages, []).map((m) => (m.dir === 'out' && (m.status === 'sending' || m.status === 'sent') ? { ...m, status: 'delivered' } : m)),
    }));
    const savedErp = isObj(s.erp) ? s.erp : {};
    const erp = {
      ...base.erp,
      org: { ...base.erp.org, ...(isObj(savedErp.org) ? savedErp.org : {}) },
      modules: base.erp.modules.map((m) => ({ ...m, ...((Array.isArray(savedErp.modules) && savedErp.modules.find((x) => isObj(x) && x.id === m.id)) || {}) })),
      departments: arr(savedErp.departments, base.erp.departments, (d) => isObj(d) && d.id && typeof d.name === 'string'),
      users: arr(savedErp.users, base.erp.users, (u) => isObj(u) && u.id && typeof u.name === 'string').map((u) => ({ ...u, access: isObj(u.access) ? u.access : {} })),
      roles: arr(savedErp.roles, base.erp.roles, (r) => isObj(r) && r.id && r.module && isObj(r.permissions)),
      security: isObj(savedErp.security) ? { ...base.erp.security, ...savedErp.security } : base.erp.security,
      audit: arr(savedErp.audit, base.erp.audit).slice(0, 500),
    };
    const session = isObj(s.session) && erp.users.some((u) => u.id === s.session.userId) ? { userId: s.session.userId, viewAs: erp.users.some((u) => u.id === s.session.viewAs) ? s.session.viewAs : null } : base.session;
    const savedConn = isObj(s.connections) ? s.connections : {};
    const savedSettings = isObj(s.settings) ? s.settings : {};
    return {
      ...base,
      ...s,
      tasks,
      deals,
      erp,
      session,
      contacts: arr(s.contacts, base.contacts, (c) => isObj(c) && c.id && typeof c.name === 'string'),
      events: arr(s.events, base.events),
      notifications: arr(s.notifications, base.notifications),
      conversations,
      connections: Object.fromEntries(
        Object.entries(base.connections).map(([k, v]) => {
          const c = isObj(savedConn[k]) ? savedConn[k] : {};
          return [k, { ...v, ...c, settings: { ...(v.settings || {}), ...(isObj(c.settings) ? c.settings : {}) }, ...(v.rules ? { rules: { ...v.rules, ...(isObj(c.rules) ? c.rules : {}) } } : {}) }];
        }),
      ),
      settings: { ...base.settings, ...savedSettings, widgets: { ...base.settings.widgets, ...(isObj(savedSettings.widgets) ? savedSettings.widgets : {}) }, notify: { ...base.settings.notify, ...(isObj(savedSettings.notify) ? savedSettings.notify : {}) } },
    };
  } catch {
    return fresh();
  }
}

const erpSet = (state, patch) => ({ ...state, erp: { ...state.erp, ...patch } });

let uid = 100;
const nextId = (p) => `${p}${Date.now().toString(36)}${uid++}`;

function reducer(state, a) {
  switch (a.type) {
    case 'task/toggle':
      return { ...state, tasks: state.tasks.map((t) => (t.id === a.id ? { ...t, done: !t.done } : t)) };
    case 'task/update': // explicit patch, e.g. an Undo that must not flip a task the user has toggled again since
      return { ...state, tasks: state.tasks.map((t) => (t.id === a.id ? { ...t, ...a.patch } : t)) };
    case 'task/add':
      return { ...state, tasks: [{ id: nextId('t'), done: false, contact: null, time: null, priority: 'medium', owner: state.session.viewAs || state.session.userId, ...a.task }, ...state.tasks] };
    case 'task/delete':
      return { ...state, tasks: state.tasks.filter((t) => t.id !== a.id) };
    case 'task/restore': {
      // callers may hold a scoped (filtered) list: only bring back tasks that are missing, never drop others
      const have = new Set(state.tasks.map((t) => t.id));
      return { ...state, tasks: [...a.tasks.filter((t) => !have.has(t.id)), ...state.tasks] };
    }
    case 'task/insert': {
      if (state.tasks.some((t) => t.id === a.task.id)) return state;
      const tasks = [...state.tasks];
      tasks.splice(Math.min(Math.max(0, a.index ?? 0), tasks.length), 0, a.task);
      return { ...state, tasks };
    }
    case 'deal/move':
      return {
        ...state,
        deals: state.deals.map((d) => {
          if (d.id !== a.id || d.stage === a.stage) return d;
          if (a.stage === 'won') return { ...d, stage: 'won', close: TODAY_ISO, prevClose: d.close };
          if (d.stage === 'won' && d.prevClose) {
            const { prevClose, ...rest } = d;
            return { ...rest, stage: a.stage, close: prevClose };
          }
          return { ...d, stage: a.stage };
        }),
      };
    case 'deal/add': {
      const deal = { id: nextId('d'), ...a.deal };
      // a deal can't have been won in the future: date it today and keep the planned date for a later move out of Won
      if (deal.stage === 'won' && !(deal.close <= TODAY_ISO)) return { ...state, deals: [{ ...deal, close: TODAY_ISO, prevClose: deal.close }, ...state.deals] };
      return { ...state, deals: [deal, ...state.deals] };
    }
    case 'contact/add':
      return { ...state, contacts: [{ id: nextId('c'), created: TODAY_ISO, lastContact: TODAY_ISO, status: 'lead', ...a.contact }, ...state.contacts] };
    case 'contact/touch':
      return { ...state, contacts: state.contacts.map((c) => (c.id === a.id ? { ...c, lastContact: TODAY_ISO } : c)) };
    case 'notif/readAll':
      return { ...state, notifications: state.notifications.map((n) => ({ ...n, read: true })) };
    case 'notif/add':
      return { ...state, notifications: [{ id: nextId('n'), read: false, meta: 'Just now', ...a.n }, ...state.notifications].slice(0, 50) };
    // ---- messaging ----
    case 'conn/set':
      return { ...state, connections: { ...state.connections, [a.channel]: { ...state.connections[a.channel], ...a.patch } } };
    case 'conv/add':
      return state.conversations.some((c) => c.id === a.conversation.id) ? state : { ...state, conversations: [a.conversation, ...state.conversations] };
    case 'conv/update':
      return { ...state, conversations: state.conversations.map((c) => (c.id === a.id ? { ...c, ...a.patch } : c)) };
    case 'conv/read':
      return { ...state, conversations: state.conversations.map((c) => (c.id === a.id && c.unread ? { ...c, unread: 0 } : c)) };
    case 'msg/add':
      return {
        ...state,
        conversations: state.conversations.map((c) => {
          if (c.id !== a.id || c.messages.some((x) => x.id === a.message.id)) return c;
          const inbound = a.message.dir === 'in';
          return { ...c, messages: [...c.messages, a.message], status: 'open', unread: inbound && !a.active ? c.unread + 1 : c.unread, lastUserAt: inbound ? a.message.at : c.lastUserAt };
        }),
      };
    case 'msg/status':
      return {
        ...state,
        conversations: state.conversations.map((c) => (c.id === a.id ? { ...c, messages: c.messages.map((x) => (x.id === a.messageId ? { ...x, status: a.status } : x)) } : c)),
      };
    case 'settings/set':
      return { ...state, settings: { ...state.settings, ...a.patch } };
    // ---- ERP directory ----
    case 'erp/org.update':
      return erpSet(state, { org: { ...state.erp.org, ...a.patch } });
    case 'erp/user.add':
      return erpSet(state, { users: [{ id: nextId('u'), status: 'invited', mfa: false, lastActive: null, access: {}, ...a.user }, ...state.erp.users] });
    case 'erp/user.update':
      return erpSet(state, { users: state.erp.users.map((u) => (u.id === a.id ? { ...u, ...a.patch } : u)) });
    case 'erp/user.access':
      return erpSet(state, { users: state.erp.users.map((u) => (u.id === a.id ? { ...u, access: { ...u.access, [a.module]: a.role || undefined } } : u)) });
    case 'erp/user.remove':
      return erpSet(state, { users: state.erp.users.filter((u) => u.id !== a.id), departments: state.erp.departments.map((d) => (d.head === a.id ? { ...d, head: null } : d)) });
    case 'erp/dept.add':
      return erpSet(state, { departments: [...state.erp.departments, { id: nextId('d-'), head: null, ...a.dept }] });
    case 'erp/dept.update':
      return erpSet(state, { departments: state.erp.departments.map((d) => (d.id === a.id ? { ...d, ...a.patch } : d)) });
    case 'erp/dept.remove': {
      // children and people move up to the removed department's parent
      const gone = state.erp.departments.find((d) => d.id === a.id);
      if (!gone || !gone.parent) return state;
      return erpSet(state, {
        departments: state.erp.departments.filter((d) => d.id !== a.id).map((d) => (d.parent === a.id ? { ...d, parent: gone.parent } : d)),
        users: state.erp.users.map((u) => (u.dept === a.id ? { ...u, dept: gone.parent } : u)),
      });
    }
    case 'erp/role.add':
      return erpSet(state, { roles: [...state.erp.roles, { id: nextId('r-'), builtIn: false, permissions: {}, scope: 'own', ...a.role }] });
    case 'erp/role.update':
      return erpSet(state, { roles: state.erp.roles.map((r) => (r.id === a.id ? { ...r, ...a.patch } : r)) });
    case 'erp/role.remove': {
      // people holding the role fall back to a.fallback (or lose access to that module)
      const role = state.erp.roles.find((r) => r.id === a.id);
      if (!role || role.builtIn) return state;
      return erpSet(state, {
        roles: state.erp.roles.filter((r) => r.id !== a.id),
        users: state.erp.users.map((u) => (u.access?.[role.module] === a.id ? { ...u, access: { ...u.access, [role.module]: a.fallback || undefined } } : u)),
      });
    }
    case 'erp/module.update':
      return erpSet(state, { modules: state.erp.modules.map((m) => (m.id === a.id ? { ...m, ...a.patch } : m)) });
    case 'erp/security.update':
      return erpSet(state, { security: { ...state.erp.security, ...a.patch } });
    case 'erp/audit.add':
      return erpSet(state, { audit: [{ id: nextId('a'), ...a.entry }, ...state.erp.audit].slice(0, 500) });
    case 'session/viewAs':
      return { ...state, session: { ...state.session, viewAs: a.userId && a.userId !== state.session.userId ? a.userId : null } };
    case 'reset':
      return fresh();
    default:
      return state;
  }
}

const StoreCtx = createContext(null);
const UiCtx = createContext(null);

export function StoreProvider({ children }) {
  const [state, rawDispatch] = useReducer(reducer, undefined, load);
  const [typing, setTypingState] = useState({});
  // A lost typing:false (dropped connection, the customer closing the app) must not leave "typing…" up forever:
  // every typing:true arms an auto-clear that a newer typing:true re-arms and typing:false / a message cancels.
  const typingTimers = useRef({});
  const setTyping = useCallback((id, on) => {
    clearTimeout(typingTimers.current[id]);
    delete typingTimers.current[id];
    if (on) typingTimers.current[id] = setTimeout(() => setTyping(id, false), TYPING_TIMEOUT);
    setTypingState((t) => (!!t[id] === !!on ? t : { ...t, [id]: !!on }));
  }, []);
  const clearTyping = useCallback(() => {
    Object.values(typingTimers.current).forEach(clearTimeout);
    typingTimers.current = {};
    setTypingState({});
  }, []);
  useEffect(() => () => Object.values(typingTimers.current).forEach(clearTimeout), []);
  // "Reset demo data" also rewinds the demo clock to the seeds' afternoon and drops pending fake replies/receipts,
  // otherwise timers scheduled before the reset land in the fresh conversations.
  const auditRef = useRef(null); // latest full state, read by the audit trail below
  const dispatch = useCallback((a) => {
    if (a?.type === 'reset') {
      messaging.reset?.();
      resetDemoClock();
      clearTyping();
    }
    const entry = auditRef.current ? auditEntry(a, auditRef.current) : null;
    rawDispatch(a);
    if (entry) rawDispatch({ type: 'erp/audit.add', entry });
  }, [clearTyping]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage unavailable: keep working in memory */
    }
  }, [state]);

  useEffect(() => applyTheme(state.settings.theme, state.settings.radius), [state.settings.theme, state.settings.radius]);

  // Live messaging events (mock adapter in the demo, SSE from the backend in production)
  const stateRef = useRef(state);
  stateRef.current = state;
  auditRef.current = state;
  const activeConv = useRef(null); // conversation currently open in Inbox
  const toastRef = useRef(() => {});
  useEffect(
    () =>
      messaging.subscribe((e) => {
        if (!e || !e.type) return;
        const st = stateRef.current;
        const short = (ch) => CHANNELS[ch]?.short || ch;
        if (e.type === 'message.created') {
          if (!e.message) return;
          const conv = st.conversations.find((c) => c.id === e.conversationId);
          const active = activeConv.current === e.conversationId;
          dispatch({ type: 'msg/add', id: e.conversationId, message: e.message, active });
          if (e.message.dir === 'in' && conv && !conv.messages.some((x) => x.id === e.message.id)) {
            setTyping(e.conversationId, false);
            if (!active) {
              dispatch({ type: 'notif/add', n: { title: `${conv.name} on ${short(conv.channel)}: ${String(e.message.text || '').slice(0, 60)}`, kind: 'message', conversation: conv.id } });
              toastRef.current(`New ${short(conv.channel)} message from ${conv.name}`, { conversation: conv.id });
            }
          }
        } else if (e.type === 'message.status') dispatch({ type: 'msg/status', id: e.conversationId, messageId: e.messageId, status: e.status });
        else if (e.type === 'conversation.created') {
          const c = e.conversation;
          if (!c?.id || !CHANNELS[c.channel] || st.conversations.some((x) => x.id === c.id)) return; // unknown channel or a replayed event
          dispatch({ type: 'conv/add', conversation: { unread: 0, messages: [], ...c } });
          dispatch({ type: 'notif/add', n: { title: `New ${short(c.channel)} conversation: ${c.name}`, kind: 'message', conversation: c.id } });
          toastRef.current(`New ${short(c.channel)} conversation from ${c.name}`, { conversation: c.id });
        } else if (e.type === 'typing' && e.conversationId) setTyping(e.conversationId, !!e.typing);
      }),
    [dispatch, setTyping],
  );

  // UI-level state: toasts and modals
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
  toastRef.current = toast;

  const ui = useMemo(
    () => ({ toasts, toast, dismissToast, modal, openModal: (kind, props = {}) => setModal({ kind, props }), closeModal: () => setModal(null), palette, setPalette, typing, activeConv }),
    [toasts, toast, dismissToast, modal, palette, typing],
  );

  // Who is acting, what their roles allow, and the CRM records their data scope lets them see.
  const access = useMemo(() => {
    const { users, roles, departments } = state.erp;
    const real = users.find((u) => u.id === state.session.userId) || users[0];
    const me = (state.session.viewAs && users.find((u) => u.id === state.session.viewAs)) || real;
    const role = (module) => roleFor(me, module, roles);
    const can = (module, resource, action = 'view') => canRole(role(module), resource, action);
    const crmRole = role('crm');
    const scope = crmRole?.scope || 'own';
    const owners = crmRole ? visibleOwners(me, scope, users, departments) : new Set([me.id]);
    const modules = state.erp.modules.filter((m) => m.enabled && (m.id === 'admin' ? !!role('admin') : !!role(m.id)));
    return { me, real, previewing: me.id !== real.id, role, can, scope, owners, modules };
  }, [state.erp, state.session]);
  setDirectory(state.erp.users);
  const view = useMemo(() => scopeCrm(state, access.owners), [state, access.owners]);
  const store = useMemo(() => ({ state: view, fullState: state, dispatch, access }), [view, state, dispatch, access]);

  return (
    <StoreCtx.Provider value={store}>
      <UiCtx.Provider value={ui}>{children}</UiCtx.Provider>
    </StoreCtx.Provider>
  );
}

export const useStore = () => useContext(StoreCtx);
export const useUi = () => useContext(UiCtx);

/** Current actor, their roles and can(module, resource, action). See src/lib/access.js. */
export const useAccess = () => useContext(StoreCtx).access;

// People directory used by CRM owner/assignee lookups (kept in sync with the ERP users list).
let DIRECTORY = Object.fromEntries(USERS.map((u) => [u.id, u]));
function setDirectory(users) {
  if (DIRECTORY.__src === users) return;
  DIRECTORY = Object.fromEntries(users.map((u) => [u.id, u]));
  DIRECTORY.__src = users;
}
const initialsOf = (name = '') => name.split(/\s+/).filter(Boolean).map((p) => p[0]).slice(-2).join('').toUpperCase();
/** { id, name, role, initials } for an ERP user id; unknown ids get a neutral placeholder */
export const repById = (id) => {
  const u = DIRECTORY[id];
  if (u) return { id: u.id, name: u.name, nick: u.nick, role: u.title, initials: initialsOf(u.name), status: u.status };
  const legacy = REPS.find((r) => r.id === id);
  return legacy || { id: id || 'unknown', name: 'Unassigned', role: '', initials: '—' };
};
export const SELLING_ROLES = ['crm-admin', 'sales-manager', 'team-lead', 'sales-rep'];
/** Users who can own CRM records (active, with a selling role), sorted by name */
export function useReps({ includeInactive = false } = {}) {
  const { fullState } = useContext(StoreCtx);
  return useMemo(
    () =>
      fullState.erp.users
        .filter((u) => SELLING_ROLES.includes(u.access?.crm) && (includeInactive || u.status === 'active'))
        .map((u) => repById(u.id))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [fullState.erp.users, includeInactive],
  );
}

// Which actions leave a line in the audit log, and how they read. Actor = the signed-in user (not the previewed one).
function auditEntry(a, st) {
  const actor = st.session.userId;
  const via = st.session.viewAs ? ` (previewing as ${DIRECTORY[st.session.viewAs]?.name || st.session.viewAs})` : '';
  const now = demoNow();
  const user = (id) => st.erp.users.find((u) => u.id === id);
  const e = (action, target, module, meta = '') => ({ at: now, actor, action, target, module, meta: meta + via, ip: '203.0.113.24' });
  switch (a?.type) {
    case 'erp/user.add': return e('user.invited', a.user.email || a.user.name, 'admin', a.user.title || '');
    case 'erp/user.update': {
      const u = user(a.id);
      if (!u) return null;
      if (a.patch.status && a.patch.status !== u.status) return e(a.patch.status === 'suspended' ? 'user.suspended' : a.patch.status === 'active' ? 'user.reactivated' : 'user.updated', a.id, 'admin');
      return e('user.updated', a.id, 'admin', Object.keys(a.patch).join(', '));
    }
    case 'erp/user.access': {
      const r = st.erp.roles.find((x) => x.id === a.role);
      return e('user.access', a.id, 'admin', `${a.module} → ${r ? r.name : 'no access'}`);
    }
    case 'erp/user.remove': return e('user.deleted', user(a.id)?.name || a.id, 'admin');
    case 'erp/dept.add': return e('org.created', a.dept.name, 'admin');
    case 'erp/dept.update': return e('org.updated', st.erp.departments.find((d) => d.id === a.id)?.name || a.id, 'admin', Object.keys(a.patch).join(', '));
    case 'erp/dept.remove': return e('org.deleted', st.erp.departments.find((d) => d.id === a.id)?.name || a.id, 'admin');
    case 'erp/role.add': return e('role.created', a.role.name, 'admin', a.role.module);
    case 'erp/role.update': return e('role.updated', st.erp.roles.find((r) => r.id === a.id)?.name || a.id, 'admin', Object.keys(a.patch).join(', '));
    case 'erp/role.remove': return e('role.deleted', st.erp.roles.find((r) => r.id === a.id)?.name || a.id, 'admin');
    case 'erp/module.update': return e('module.updated', st.erp.modules.find((m) => m.id === a.id)?.name || a.id, 'admin', Object.entries(a.patch).map(([k, v]) => `${k}: ${v}`).join(', '));
    case 'erp/security.update': return e('security.updated', Object.keys(a.patch).join(', '), 'admin');
    case 'erp/org.update': return e('org.updated', st.erp.org.name, 'admin', Object.keys(a.patch).join(', '));
    case 'session/viewAs': return a.userId ? e('user.impersonated', a.userId, 'admin', 'Preview started') : null;
    case 'deal/move': {
      const d = st.deals.find((x) => x.id === a.id);
      return d && d.stage !== a.stage ? e('deal.moved', `${d.company} · ${d.name}`, 'crm', `${d.stage} → ${a.stage}`) : null;
    }
    case 'deal/add': return e('deal.created', `${a.deal.company} · ${a.deal.name}`, 'crm');
    case 'contact/add': return e('contact.created', a.contact.name, 'crm');
    case 'conn/set': {
      const prev = st.connections[a.channel]?.status;
      const next = a.patch?.status;
      if (!next || next === prev) return null;
      return e(next === 'disconnected' ? 'channel.disconnected' : 'channel.connected', CHANNELS[a.channel]?.label || a.channel, 'crm', a.patch.account || '');
    }
    case 'reset': return null;
    default: return null;
  }
}

const STAGES = ['lead', 'qualified', 'proposal', 'negotiation', 'won'];
export const STAGE_META = {
  lead: { label: 'Lead', prob: 10 },
  qualified: { label: 'Qualified', prob: 30 },
  proposal: { label: 'Proposal', prob: 55 },
  negotiation: { label: 'Negotiation', prob: 80 },
  won: { label: 'Won', prob: 100 },
};
export { STAGES };

const inQuarter = (iso) => iso >= '2026-10-01' && iso <= QUARTER_END;

// All derived numbers in one place, so every page follows the same pipeline.
export function useMetrics() {
  const { state } = useStore();
  return useMemo(() => {
    const { deals, tasks, contacts, settings } = state;
    const q = Number(settings.quota);
    const quota = q > 0 ? q : 250;
    const contactById = Object.fromEntries(contacts.map((c) => [c.id, c]));

    const won = deals.filter((d) => d.stage === 'won' && inQuarter(d.close));
    const open = deals.filter((d) => d.stage !== 'won');
    const sum = (arr) => arr.reduce((s, d) => s + d.value, 0);
    const revenueWon = sum(won);
    const openPipeline = sum(open);
    const commit = revenueWon + sum(open.filter((d) => d.stage === 'negotiation' || d.stage === 'proposal'));
    const bestCase = commit + sum(open.filter((d) => d.stage === 'qualified'));
    const gap = Math.max(0, quota - revenueWon);
    const quotaPct = Math.round((revenueWon / quota) * 100);
    // open pipeline over what's left to close; once quota is met there is nothing left, so measure against the full quota
    const coverage = gap > 0 ? openPipeline / gap : openPipeline / quota;
    const closingSoon = open.filter((d) => {
      const dd = dayDiff(d.close);
      return dd >= 0 && dd <= 7;
    });
    const weeksLeft = Math.ceil(dayDiff(QUARTER_END) / 7);

    const openTasks = tasks.filter((t) => !t.done);
    const overdue = openTasks.filter((t) => dayDiff(t.due) < 0);
    const today = tasks.filter((t) => t.due === TODAY_ISO);
    const todayOpen = today.filter((t) => !t.done);
    const upcoming = openTasks.filter((t) => dayDiff(t.due) > 0);
    const dueNow = overdue.length + todayOpen.length;

    const newLeads = contacts.filter((c) => c.created >= '2026-11-01').length;
    // longest-untouched prospect/customer, but only once it has actually gone quiet (a week or more)
    const stale = contacts
      .filter((c) => c.status !== 'lead' && c.lastContact)
      .map((c) => ({ ...c, days: -dayDiff(c.lastContact) }))
      .filter((c) => c.days >= 7)
      .sort((a, b) => b.days - a.days)[0];

    // funnel: deals that got at least this far. Won deals from earlier quarters are left out, like on the board.
    const funnelDeals = deals.filter((d) => d.stage !== 'won' || inQuarter(d.close));
    const reached = (stage) => {
      const idx = STAGES.indexOf(stage);
      return funnelDeals.filter((d) => STAGES.indexOf(d.stage) >= idx).length;
    };

    const conversations = state.conversations;
    const unreadConversations = conversations.filter((c) => c.unread > 0).length;
    const connectedChannels = Object.entries(state.connections).filter(([, c]) => c.status !== 'disconnected').map(([k]) => k);

    return {
      conversations, unreadConversations, connectedChannels,
      quota, won, open, revenueWon, openPipeline, commit, bestCase, gap, quotaPct, coverage, quotaMet: gap === 0,
      closingSoon, closingSoonValue: sum(closingSoon), weeksLeft,
      openTasks, overdue, today, todayOpen, upcoming, dueNow,
      newLeads, stale, contactById, reached,
    };
  }, [state]);
}
