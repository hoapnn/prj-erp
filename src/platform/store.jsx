// Platform store: tenants, the signed-in session, each tenant's directory (org, licences, departments, users,
// roles, security, audit), shared notifications and personal preferences. Module data (CRM deals, …) lives in
// each module's own store; modules talk to this one through the hooks exported below.
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { canRole, roleFor, visibleOwners } from './access';
import { demoNow, resetDemoClock } from './clock';
import { publish } from './events';
import { setMoneyCurrency } from './format';
import { SESSION } from './data/erp';
import { formatNumber, seedMasterData } from './data/masterdata';
import { HOST_TENANT, TENANTS, TENANT_DATA } from './data/tenants';
import { OPERATOR_ROLES, freshVvs } from './data/vvs';
import { HOST, MONTHS_OF, balanceOf, prorate, subOf } from './billing';
import { TODAY_ISO, addDays } from './format';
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
const stamp = () => {
  const d = new Date(demoNow());
  return `${TODAY_ISO} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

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

/** Each tenant's directory plus its shared master data (customers contributed by modules, e.g. the CRM) */
const freshData = () =>
  Object.fromEntries(
    TENANTS.map((t) => {
      const customers = getModules().flatMap((m) => m.seed?.partners?.(t.id) || []);
      const counters = Object.assign({}, ...getModules().map((m) => m.seed?.counters?.(t.id) || {}));
      const extraSeqs = Object.assign({}, ...getModules().map((m) => m.sequences || {}));
      const tasks = getModules().flatMap((m) => (m.seed?.tasks?.(t.id) || []).map((x) => ({ module: m.id, ...x })));
      const events = getModules().flatMap((m) => (m.seed?.events?.(t.id) || []).map((x) => ({ module: m.id, ...x })));
      return [t.id, { ...clone(TENANT_DATA[t.id]), ...seedMasterData(t.id, customers, counters, extraSeqs), approvals: [], tasks, events }];
    }),
  );

const fresh = () => ({
  version: 2,
  tenants: clone(TENANTS),
  data: freshData(),
  notifications: seedNotifications(TENANTS.map((t) => t.id)),
  prefs: {},
  vvs: freshVvs(),
  session: { tenantId: HOST_TENANT, userId: SESSION.userId, viewAs: null, operator: null, signedIn: false },
});

/** VVS slice from storage: keep well-formed lists, fill what an older save didn't have */
function cleanVvs(saved, base) {
  if (!isObj(saved)) return base;
  const out = { ...base };
  for (const k of ['operators', 'plans', 'coupons', 'subscriptions', 'invoices', 'payments', 'dunning', 'changes', 'requests', 'impersonations', 'audit', 'jobs']) out[k] = arr(saved[k], base[k]);
  out.sent = Array.isArray(saved.sent) ? saved.sent.filter((x) => typeof x === 'string') : base.sent;
  out.prices = isObj(saved.prices) ? Object.fromEntries(Object.entries(base.prices).map(([p, v]) => [p, { ...v, ...(isObj(saved.prices[p]) ? saved.prices[p] : {}) }])) : base.prices;
  out.settings = isObj(saved.settings) ? { ...base.settings, ...saved.settings } : base.settings;
  out.sequence = isObj(saved.sequence) ? { ...base.sequence, ...saved.sequence } : base.sequence;
  out.asOf = typeof saved.asOf === 'string' && saved.asOf >= TODAY_ISO ? saved.asOf : base.asOf;
  if (!out.operators.some((o) => o.role === 'owner')) out.operators = base.operators;
  return out;
}

const vvsSet = (state, patch) => ({ ...state, vvs: { ...state.vvs, ...patch } });
const takeBillingNo = (vvs, date) => formatNumber(vvs.sequence, vvs.sequence.next, Number(String(date || vvs.asOf).slice(0, 4)));

/** Keep only well-formed records so one bad entry from an older version can't crash a page. */
function cleanErp(saved, base) {
  const s = isObj(saved) ? saved : {};
  // modules released after this data was saved: people get the access the seed gives them there
  // (a module that only now has screens counts as released: its saved entry said built: false)
  const known = new Set(Array.isArray(s.modules) ? s.modules.filter((m) => !(m?.built === false && base.modules.find((b) => b.id === m.id)?.built)).map((m) => m?.id) : base.modules.map((m) => m.id));
  const fresh = base.modules.map((m) => m.id).filter((id) => !known.has(id));
  const baseUser = Object.fromEntries(base.users.map((u) => [u.id, u]));
  const withNew = (u) => (fresh.length && baseUser[u.id] ? { ...u, access: { ...u.access, ...Object.fromEntries(fresh.filter((m) => baseUser[u.id].access?.[m]).map((m) => [m, baseUser[u.id].access[m]])) } } : u);
  return {
    ...base,
    org: { ...base.org, ...(isObj(s.org) ? s.org : {}) },
    // only the organization's choices are kept (licence, on/off, seats); what a module is comes from the release
    modules: base.modules.map((m) => {
      const x = (Array.isArray(s.modules) && s.modules.find((y) => isObj(y) && y.id === m.id)) || {};
      return { ...m, ...Object.fromEntries(['licensed', 'enabled', 'seats'].filter((k) => k in x).map((k) => [k, x[k]])) };
    }),
    departments: arr(s.departments, base.departments, (d) => isObj(d) && d.id && typeof d.name === 'string'),
    users: arr(s.users, base.users, (u) => isObj(u) && u.id && typeof u.name === 'string').map((u) => withNew({ ...u, access: isObj(u.access) ? u.access : {} })),
    // built-in roles always come from the current release (they're read-only); custom roles are kept
    roles: [...base.roles, ...arr(s.roles, [], (r) => isObj(r) && r.id && r.module && isObj(r.permissions) && !r.builtIn && !base.roles.some((b) => b.id === r.id))],
    security: isObj(s.security) ? { ...base.security, ...s.security } : base.security,
    audit: arr(s.audit, base.audit).slice(0, 500),
    partners: arr(s.partners, base.partners, (x) => isObj(x) && x.id && typeof x.name === 'string'),
    products: arr(s.products, base.products, (x) => isObj(x) && x.id && typeof x.name === 'string'),
    sequences: isObj(s.sequences) ? { ...base.sequences, ...s.sequences } : base.sequences,
    business: isObj(s.business) ? { ...base.business, ...s.business } : base.business,
    approvals: arr(s.approvals, base.approvals || []),
    tasks: cleanTasks(s.tasks, base.tasks || []),
    events: arr(s.events, base.events || []),
  };
}

const TASK_TYPES = ['call', 'email', 'meeting', 'todo'];
const PRIORITIES = ['high', 'medium', 'low'];
function cleanTasks(v, d) {
  return arr(v, d, (t) => isObj(t) && t.id && typeof t.due === 'string').map((t) => ({
    module: 'crm',
    ...t,
    type: TASK_TYPES.includes(t.type) ? t.type : 'todo',
    priority: PRIORITIES.includes(t.priority) ? t.priority : 'medium',
    done: !!t.done,
  }));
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
        vvs: cleanVvs(s.vvs, base.vvs),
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
        data: { ...base.data, [HOST_TENANT]: { ...cleanErp(legacy.erp, base.data[HOST_TENANT]), tasks: cleanTasks(legacy.tasks, base.data[HOST_TENANT].tasks), events: arr(legacy.events, base.data[HOST_TENANT].events).map((e) => ({ module: 'crm', ...e })) } },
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

    // ---- shared master data ----
    case 'md/partner.add':
      return erpSet(state, { partners: [a.partner, ...erp.partners] });
    case 'md/partner.update':
      return erpSet(state, { partners: erp.partners.map((x) => (x.id === a.id ? { ...x, ...a.patch } : x)) });
    case 'md/product.add':
      return erpSet(state, { products: [...erp.products, a.product] });
    case 'md/product.update':
      return erpSet(state, { products: erp.products.map((x) => (x.id === a.id ? { ...x, ...a.patch } : x)) });
    case 'md/seq.bump':
      return erpSet(state, { sequences: { ...erp.sequences, [a.kind]: { ...erp.sequences[a.kind], next: erp.sequences[a.kind].next + 1 } } });
    case 'md/seq.update':
      return erpSet(state, { sequences: { ...erp.sequences, [a.kind]: { ...erp.sequences[a.kind], ...a.patch } } });
    case 'md/business.update':
      return erpSet(state, { business: { ...erp.business, ...a.patch } });

    // ---- shared tasks & calendar (every module's; each item says which module it belongs to) ----
    case 'task/toggle':
      return erpSet(state, { tasks: erp.tasks.map((t) => (t.id === a.id ? { ...t, done: !t.done } : t)) });
    case 'task/update': // explicit patch, e.g. an Undo that must not flip a task the user has toggled again since
      return erpSet(state, { tasks: erp.tasks.map((t) => (t.id === a.id ? { ...t, ...a.patch } : t)) });
    case 'task/add':
      return erpSet(state, { tasks: [{ id: nextId('t'), done: false, contact: null, time: null, priority: 'medium', owner: a.actor, module: a.module || 'crm', ...a.task }, ...erp.tasks] });
    case 'task/delete':
      return erpSet(state, { tasks: erp.tasks.filter((t) => t.id !== a.id) });
    case 'task/restore': {
      // callers may hold a scoped (filtered) list: only bring back tasks that are missing, never drop others
      const have = new Set(erp.tasks.map((t) => t.id));
      return erpSet(state, { tasks: [...a.tasks.filter((t) => !have.has(t.id)), ...erp.tasks] });
    }
    case 'task/insert': {
      if (erp.tasks.some((t) => t.id === a.task.id)) return state;
      const tasks = [...erp.tasks];
      tasks.splice(Math.min(Math.max(0, a.index ?? 0), tasks.length), 0, a.task);
      return erpSet(state, { tasks });
    }
    case 'event/add':
      return erpSet(state, { events: [...erp.events, { id: nextId('e'), module: a.module || 'crm', ...a.event }] });

    // ---- approvals (any module asks, people with the module's approve permission decide) ----
    case 'approval/add':
      return erpSet(state, { approvals: [a.approval, ...erp.approvals] });
    case 'approval/withdraw':
      return erpSet(state, { approvals: erp.approvals.map((x) => (x.id === a.id && x.status === 'pending' ? { ...x, status: 'withdrawn' } : x)) });
    case 'approval/decide':
      return erpSet(state, { approvals: erp.approvals.map((x) => (x.id === a.id && x.status === 'pending' ? { ...x, status: a.status, note: a.note || '', decidedBy: a.by, decidedAt: demoNow() } : x)) });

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
    case 'platform/tenant.add': {
      const v = state.vvs;
      // every new organization starts on a trial subscription of its plan
      const trialEnds = a.tenant.trialEnds || addDays(v.asOf, v.settings.trialDays);
      const sub = { id: `sub-${a.tenant.id}`, tenantId: a.tenant.id, plan: a.tenant.plan, period: 'month', status: 'trial', startedAt: v.asOf, trialEnds, periodStart: null, periodEnd: null, coupon: a.coupon || null, graceUntil: null };
      return {
        ...state,
        tenants: [...state.tenants, { ...a.tenant, trialEnds }],
        data: { ...state.data, [a.tenant.id]: a.data },
        notifications: { ...state.notifications, [a.tenant.id]: [] },
        vvs: subOf(v, a.tenant.id) ? v : { ...v, subscriptions: [...v.subscriptions, sub] },
      };
    }

    // ---- Vạn Vật Số business: staff, price book, subscriptions, invoices to tenants, payments, reminders ----
    case 'vvs/operator.set': {
      const ops = state.vvs.operators;
      const has = ops.some((o) => o.userId === a.userId);
      return vvsSet(state, { operators: has ? ops.map((o) => (o.userId === a.userId ? { ...o, role: a.role } : o)) : [...ops, { userId: a.userId, role: a.role, since: state.vvs.asOf }] });
    }
    case 'vvs/operator.remove': {
      const left = state.vvs.operators.filter((o) => o.userId !== a.userId);
      return left.some((o) => o.role === 'owner') ? vvsSet(state, { operators: left }) : state;
    }
    case 'vvs/price.set':
      return vvsSet(state, { prices: { ...state.vvs.prices, [a.plan]: { ...state.vvs.prices[a.plan], [a.module]: Math.max(0, Math.round(Number(a.amount) || 0)) } } });
    case 'vvs/plan.update':
      return vvsSet(state, { plans: state.vvs.plans.map((p) => (p.id === a.id ? { ...p, ...a.patch } : p)) });
    case 'vvs/coupon.add':
      return state.vvs.coupons.some((c) => c.code === a.coupon.code) ? state : vvsSet(state, { coupons: [...state.vvs.coupons, a.coupon] });
    case 'vvs/coupon.remove':
      return vvsSet(state, { coupons: state.vvs.coupons.filter((c) => c.code !== a.code) });
    case 'vvs/settings.update':
      return vvsSet(state, { settings: { ...state.vvs.settings, ...a.patch } });
    case 'vvs/sub.update':
      return vvsSet(state, { subscriptions: state.vvs.subscriptions.map((x) => (x.tenantId === a.tenantId ? { ...x, ...a.patch } : x)) });
    case 'vvs/invoice.add': {
      // one invoice per tenant and period (key), numbered from VVS's own counter when it is issued
      const v = state.vvs;
      if (a.invoice.key && v.invoices.some((i) => i.key === a.invoice.key)) return state;
      const draft = a.invoice.status === 'draft';
      const number = draft ? null : takeBillingNo(v, a.invoice.issueDate);
      const n = v.sequence.next;
      const invoice = { ...a.invoice, number, einvoice: draft ? null : { provider: v.settings.einvoice, code: `C26TVV${String(n).padStart(7, '0')}` } };
      const ids = new Set(a.invoice.changeIds || []);
      return vvsSet(state, { invoices: [...v.invoices, invoice], sequence: draft ? v.sequence : { ...v.sequence, next: n + 1 }, changes: v.changes.map((c) => (ids.has(c.id) ? { ...c, billed: true, invoiceId: invoice.id } : c)) });
    }
    case 'vvs/invoice.issue': {
      const v = state.vvs;
      const inv = v.invoices.find((i) => i.id === a.id);
      if (!inv || inv.status !== 'draft') return state;
      const n = v.sequence.next;
      const patch = { status: 'issued', number: takeBillingNo(v, v.asOf), issueDate: v.asOf, due: addDays(v.asOf, v.settings.netDays), einvoice: { provider: v.settings.einvoice, code: `C26TVV${String(n).padStart(7, '0')}` } };
      return vvsSet(state, { invoices: v.invoices.map((i) => (i.id === a.id ? { ...i, ...patch } : i)), sequence: { ...v.sequence, next: n + 1 } });
    }
    case 'vvs/invoice.update':
      return vvsSet(state, { invoices: state.vvs.invoices.map((i) => (i.id === a.id ? { ...i, ...a.patch } : i)) });
    case 'vvs/payment.add': {
      const v = state.vvs;
      const inv = v.invoices.find((i) => i.id === a.payment.invoiceId);
      if (!inv || !['issued'].includes(inv.status)) return state;
      const payments = [...v.payments, a.payment];
      const paid = balanceOf({ ...v, payments }, inv) <= 0;
      return vvsSet(state, { payments, invoices: v.invoices.map((i) => (i.id === inv.id ? { ...i, status: paid ? 'paid' : i.status, paidAt: paid ? a.payment.paidAt : i.paidAt, reported: paid ? null : i.reported } : i)) });
    }
    case 'vvs/dunning.add':
      return state.vvs.dunning.some((d) => d.id === a.entry.id) ? state : vvsSet(state, { dunning: [...state.vvs.dunning, a.entry] });
    case 'vvs/change.add':
      return vvsSet(state, { changes: [{ id: nextId('sc-'), billed: false, ...a.change }, ...state.vvs.changes] });
    case 'vvs/request.add':
      return vvsSet(state, { requests: [a.request, ...state.vvs.requests] });
    case 'vvs/request.decide':
      return vvsSet(state, { requests: state.vvs.requests.map((r) => (r.id === a.id && r.status === 'pending' ? { ...r, status: a.status, decidedBy: a.by, decidedAt: state.vvs.asOf, reply: a.note || '' } : r)) });
    case 'vvs/impersonation.add':
      return vvsSet(state, { impersonations: [{ id: nextId('im-'), ...a.entry }, ...state.vvs.impersonations].slice(0, 200) });
    case 'vvs/audit.add':
      return vvsSet(state, { audit: [{ id: nextId('oa-'), at: stamp(), ...a.entry }, ...state.vvs.audit].slice(0, 500) });
    case 'vvs/job.log':
      return vvsSet(state, { jobs: [{ id: nextId('job-'), at: stamp(), ...a.entry }, ...state.vvs.jobs].slice(0, 60) });
    case 'vvs/sent.add':
      return state.vvs.sent.includes(a.key) ? state : vvsSet(state, { sent: [...state.vvs.sent, a.key].slice(-600) });
    case 'vvs/asOf':
      return a.date >= TODAY_ISO ? vvsSet(state, { asOf: a.date }) : state;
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
    case 'md/partner.add': return e('partner.created', `${a.partner.code} · ${a.partner.name}`, a.module || 'admin', (a.partner.roles || []).join(', '));
    case 'md/partner.update': return e('partner.updated', erp.partners.find((x) => x.id === a.id)?.name || a.id, a.module || 'admin', Object.keys(a.patch).join(', '));
    case 'md/business.update': return e('business.updated', Object.keys(a.patch).join(', '), 'admin');
    case 'md/seq.update': return e('numbering.updated', a.kind, 'admin', Object.entries(a.patch).map(([k, v]) => `${k}: ${v}`).join(', '));
    case 'approval/add': return e('approval.requested', a.approval.title, a.approval.module);
    case 'approval/decide': {
      const ap = erp.approvals.find((x) => x.id === a.id);
      return ap ? e(a.status === 'approved' ? 'approval.approved' : 'approval.rejected', ap.title, ap.module, a.note || '') : null;
    }
    default: return null;
  }
}

/** What a tenant's request changes once approved */
export function applyRequest(r, st) {
  const m = st.data[r.tenantId]?.modules.find((x) => x.id === r.module);
  if (r.type === 'module' && m) return { type: 'platform/license.update', tenantId: r.tenantId, module: r.module, patch: { licensed: true, seats: Math.max(1, Number(r.seats) || 1) }, system: true };
  if (r.type === 'seats' && m) return { type: 'platform/license.update', tenantId: r.tenantId, module: r.module, patch: { seats: (m.seats || 0) + Math.max(1, Number(r.seats) || 1) }, system: true };
  if (r.type === 'plan') return [{ type: 'vvs/sub.update', tenantId: r.tenantId, patch: { plan: r.plan }, system: true }, { type: 'platform/tenant.update', id: r.tenantId, patch: { plan: r.plan }, system: true }];
  if (r.type === 'period') return { type: 'vvs/sub.update', tenantId: r.tenantId, patch: { period: r.period }, system: true };
  return null;
}
export const requestLabel = (r) => (r.type === 'module' ? `add ${r.module} with ${r.seats} seats` : r.type === 'seats' ? `${r.seats} more ${r.module} seats` : r.type === 'plan' ? `move to ${r.plan}` : `pay ${r.period === 'year' ? 'yearly' : 'monthly'}`);

// Which actions leave a line in Vạn Vật Số's operations audit (portal staff, billing jobs, tenants paying)
function opsEntry(a, st) {
  if (!a?.type || a.system) return null;
  const v = st.vvs;
  const name = (id) => st.tenants.find((t) => t.id === id)?.name || id;
  const invNo = (id) => v.invoices.find((i) => i.id === id)?.number || id;
  switch (a.type) {
    case 'platform/tenant.add': return ['tenant.created', a.tenant.id, `${a.tenant.name} · ${a.tenant.plan} · trial`];
    case 'platform/tenant.update': return ['tenant.updated', a.id, Object.entries(a.patch).map(([k, x]) => `${k}: ${x}`).join(', ')];
    case 'platform/license.update': return ['licence.updated', a.tenantId, `${a.module} · ${Object.entries(a.patch).map(([k, x]) => `${k}: ${x}`).join(', ')}`];
    case 'session/operate': return ['tenant.operate', a.tenantId, [a.reason, a.minutes ? `${a.minutes} min` : ''].filter(Boolean).join(' · ') || 'Opened from the console'];
    case 'vvs/operator.set': return ['staff.role', a.userId, a.role];
    case 'vvs/operator.remove': return ['staff.removed', a.userId, ''];
    case 'vvs/price.set': return ['price.updated', `${a.plan}.${a.module}`, String(a.amount)];
    case 'vvs/plan.update': return ['plan.updated', a.id, Object.keys(a.patch).join(', ')];
    case 'vvs/coupon.add': return ['coupon.created', a.coupon.code, `${a.coupon.pct}%`];
    case 'vvs/coupon.remove': return ['coupon.deleted', a.code, ''];
    case 'vvs/settings.update': return ['billing.settings', Object.keys(a.patch).join(', '), ''];
    case 'vvs/sub.update': return ['subscription.updated', a.tenantId, Object.entries(a.patch).map(([k, x]) => `${k}: ${x}`).join(', ')];
    case 'vvs/invoice.add': return ['invoice.created', a.invoice.tenantId, `${name(a.invoice.tenantId)} · ${a.invoice.status}`];
    case 'vvs/invoice.issue': return ['invoice.issued', invNo(a.id), ''];
    case 'vvs/invoice.update': return [a.patch.status === 'void' ? 'invoice.voided' : a.patch.reported ? 'payment.reported' : 'invoice.updated', invNo(a.id), Object.keys(a.patch).join(', ')];
    case 'vvs/payment.add': return ['payment.recorded', invNo(a.payment.invoiceId), `${a.payment.amount} · ${a.payment.method}${a.payment.ref ? ` · ${a.payment.ref}` : ''}`];
    case 'vvs/dunning.add': return ['invoice.reminded', invNo(a.entry.invoiceId), a.entry.manual ? 'Sent by hand' : `${a.entry.step} days`];
    case 'vvs/request.add': return ['request.created', a.request.tenantId, `${a.request.type}${a.request.module ? ` · ${a.request.module}` : ''}${a.request.seats ? ` · ${a.request.seats}` : ''}`];
    case 'vvs/request.decide': return [`request.${a.status}`, v.requests.find((r) => r.id === a.id)?.tenantId || a.id, a.note || ''];
    case 'vvs/asOf': return ['billing.date', a.date, ''];
    default: return null;
  }
}

const StoreCtx = createContext(null);
const UiCtx = createContext(null);

export function PlatformProvider({ children }) {
  const [state, rawDispatch] = useReducer(reducer, undefined, load);
  const stRef = useRef(state);
  stRef.current = state;
  const selfRef = useRef(null);
  const dispatch = useCallback((a) => {
    if (a?.type === 'reset') {
      resetDemoClock();
      publish('platform.reset', {}); // module stores go back to their seed too
    }
    const st = stRef.current;
    const entry = auditEntry(a, st);
    rawDispatch(a);
    if (entry) rawDispatch({ type: 'erp/audit.add', entry });
    // console actions land in the customer's own audit log, so their admins can see what support did
    if (a?.type === 'platform/license.update') rawDispatch({ type: 'erp/audit.add', tenantId: a.tenantId, entry: { at: demoNow(), actor: st.session.userId, action: 'module.updated', target: a.module, module: 'admin', meta: `${Object.entries(a.patch).map(([k, v]) => `${k}: ${v}`).join(', ')} (Vạn Vật Số console)`, ip: '203.0.113.24' } });
    if (a?.type === 'approval/decide') {
      const ap = tenantErp(st).approvals.find((x) => x.id === a.id);
      if (ap && ap.status === 'pending') {
        const decided = { ...ap, status: a.status, note: a.note || '', decidedBy: a.by };
        publish('platform.approval.decided', { tenantId: st.session.tenantId, approval: decided });
        rawDispatch({ type: 'notif/add', n: { module: ap.module, kind: 'approval', title: `${a.status === 'approved' ? 'Approved' : 'Rejected'}: ${ap.title}${a.note ? ` · “${a.note}”` : ''}`, page: ap.ref?.page, params: ap.ref?.params, to: ap.requester } });
      }
    }
    if (a?.type === 'session/operate') rawDispatch({ type: 'erp/audit.add', tenantId: a.tenantId, entry: { at: demoNow(), actor: st.session.userId, action: 'user.impersonated', target: 'org-admin', module: 'admin', meta: `Vạn Vật Số operator opened this organization${a.reason ? `: ${a.reason}` : ''}`, ip: '203.0.113.24' } });

    // ---- Vạn Vật Số billing ----
    const actor = st.session.operator ? st.session.operator.userId : st.session.userId;
    const ops = opsEntry(a, st);
    if (ops) rawDispatch({ type: 'vvs/audit.add', entry: { actor, tenant: st.session.operator ? HOST : st.session.tenantId, action: ops[0], target: ops[1], meta: ops[2] } });
    // seats or licences changing: one line in the subscription history, extra seats prorated to the next invoice
    if ((a?.type === 'platform/license.update' || a?.type === 'erp/module.update') && a.patch && ('seats' in a.patch || 'licensed' in a.patch)) {
      const tid = a.type === 'platform/license.update' ? a.tenantId : st.session.tenantId;
      const m = st.data[tid]?.modules.find((x) => x.id === (a.module || a.id));
      const sub = subOf(st.vvs, tid);
      if (m && sub && tid !== HOST) {
        const before = m.licensed ? m.seats || 0 : 0;
        const after = (a.patch.licensed ?? m.licensed) ? a.patch.seats ?? m.seats ?? 0 : 0;
        if (after !== before) {
          const p = prorate(st.vvs, sub, m.id, after - before, st.vvs.asOf);
          rawDispatch({ type: 'vvs/change.add', change: { tenantId: tid, module: m.id, from: before, to: after, amount: p.amount, at: st.vvs.asOf, by: actor, note: p.amount ? `${after - before} seats × ${p.left}/${p.of} days` : after > before ? (sub.status === 'trial' ? 'During the trial' : '') : 'Fewer seats from the next period' } });
        }
      }
    }
    // staff lifting a billing suspension by hand (console or portal): 7 days' grace, or the jobs would suspend again
    if (a?.type === 'platform/tenant.update' && !a.system && a.patch.status && a.patch.status !== 'suspended') {
      const t0 = st.tenants.find((x) => x.id === a.id);
      if (t0?.status === 'suspended' && t0.suspendedBy === 'billing') {
        rawDispatch({ type: 'platform/tenant.update', id: a.id, patch: { suspendedBy: null, suspendedReason: null }, system: true });
        rawDispatch({ type: 'vvs/sub.update', tenantId: a.id, patch: { graceUntil: addDays(st.vvs.asOf, 7), status: 'past_due', suspendedAt: null }, system: true });
      }
    }
    // an approved request changes the subscription (through the same actions an operator would use)
    if (a?.type === 'vvs/request.decide' && a.status === 'approved') {
      const r = st.vvs.requests.find((x) => x.id === a.id && x.status === 'pending');
      if (r) selfRef.current(applyRequest(r, st));
    }
    if (a?.type === 'vvs/request.decide') {
      const r = st.vvs.requests.find((x) => x.id === a.id && x.status === 'pending');
      if (r) rawDispatch({ type: 'notif/add', tenantId: r.tenantId, n: { module: 'admin', kind: 'billing', title: `Vạn Vật Số ${a.status === 'approved' ? 'approved' : 'declined'} your request: ${requestLabel(r)}${a.note ? ` · “${a.note}”` : ''}`, page: 'admin-billing', to: r.by } });
    }
  }, []);
  selfRef.current = (list) => (Array.isArray(list) ? list : [list]).filter(Boolean).forEach((x) => dispatch(x));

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
  const tenant = state.tenants.find((t) => t.id === tenantId) || state.tenants[0];
  setDirectory(erp.users);
  setMoneyCurrency(erp.business?.currency);

  // Who is acting, what their roles allow, and whose records each module's data scope lets them see.
  const access = useMemo(() => {
    const { users, roles, departments } = erp;
    const real = users.find((u) => u.id === state.session.userId) || users[0];
    const me = (state.session.viewAs && users.find((u) => u.id === state.session.viewAs)) || real;
    const licensed = (id) => erp.modules.find((m) => m.id === id)?.enabled;
    // Vạn Vật Số staff: their portal role (owner, billing, support) comes from the operator list, in their own organization
    const opRef = state.session.operator || { tenantId, userId: real.id };
    const operator = opRef.tenantId === HOST_TENANT ? state.vvs.operators.find((o) => o.userId === opRef.userId)?.role || null : null;
    const portalRole = operator && !state.session.operator && me.id === real.id ? OPERATOR_ROLES[operator] : null;
    const role = (module) => (module === 'portal' ? portalRole : licensed(module) ? roleFor(me, module, roles) : null);
    // an organization suspended for an unpaid invoice is read-only: people can look and export, not create or change
    const readOnly = tenant.status === 'suspended';
    const can = (module, resource, action = 'view') => (readOnly && module !== 'portal' && action !== 'view' && action !== 'export' ? false : canRole(role(module), resource, action));
    const scopeFor = (module) => {
      const r = role(module);
      const scope = r?.scope || 'own';
      return { scope, owners: r ? visibleOwners(me, scope, users, departments) : new Set([me.id]) };
    };
    const crm = scopeFor('crm');
    const modules = [...erp.modules.filter((m) => m.enabled && !!role(m.id)), ...(portalRole ? [{ id: 'portal', name: 'VVS portal', color: '#22324a', licensed: true, enabled: true }] : [])];
    return { me, real, previewing: me.id !== real.id, role, can, scopeFor, scope: crm.scope, owners: crm.owners, modules, operator, operating: !!state.session.operator, tenantId, readOnly };
  }, [erp, state.session, tenantId, tenant.status, state.vvs.operators]);

  const prefs = useMemo(() => ({ ...DEFAULT_PREFS, ...(state.prefs[prefKey(state.session.operator || state.session)] || {}) }), [state.prefs, state.session]);
  const view = useMemo(
    () => ({ erp, session: state.session, tenant, tenants: state.tenants, data: state.data, notifications: state.notifications[tenantId] || [], prefs, vvs: state.vvs }),
    [erp, state.session, tenant, state.tenants, state.data, state.notifications, tenantId, prefs, state.vvs],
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
/** Kinds of event a person can choose channels for; anything else counts as 'other' */
export const NOTIFY_KINDS = ['deal', 'won', 'lead', 'task', 'message', 'approval', 'billing', 'renewal', 'subscription', 'maintenance', 'other'];
export const notifyKind = (n) => (NOTIFY_KINDS.includes(n.kind) ? n.kind : 'other');
const DEFAULT_CHANNELS = { app: true, email: false };
/** Per-kind channels of the signed-in person: { get(kind) → {app, email}, set(kind, patch) }; stored in their preferences */
export function useNotificationPrefs() {
  const { state, dispatch } = useContext(StoreCtx);
  const map = state.prefs.notify || {};
  return useMemo(() => ({
    get: (kind) => ({ ...DEFAULT_CHANNELS, ...(map[kind] || {}) }),
    set: (kind, patch) => dispatch({ type: 'prefs/set', patch: { notify: { ...map, [kind]: { ...DEFAULT_CHANNELS, ...(map[kind] || {}), ...patch } } } }),
  }), [map, dispatch]);
}
/** Shared notification center: optionally only one module's notifications. Kinds the person switched off in-app are left out. */
export function useNotifications(module) {
  const { state, dispatch } = useContext(StoreCtx);
  const muted = state.prefs.notify || {};
  const shown = state.notifications.filter((n) => muted[notifyKind(n)]?.app !== false);
  const list = module ? shown.filter((n) => n.module === module) : shown;
  return { list, unread: list.filter((n) => !n.read).length, add: (n) => dispatch({ type: 'notif/add', n: { module, ...n } }), readAll: () => dispatch({ type: 'notif/readAll', module }), read: (id) => dispatch({ type: 'notif/read', id }) };
}
/** Shared tasks and calendar events, optionally only one module's */
export function useWork(module) {
  const { state, dispatch, access } = useContext(StoreCtx);
  const { tasks, events } = state.erp;
  return useMemo(
    () => ({
      tasks: module ? tasks.filter((t) => t.module === module) : tasks,
      events: module ? events.filter((e) => e.module === module) : events,
      mine: tasks.filter((t) => t.owner === access.me.id),
      dispatch: (a) => dispatch({ module, actor: access.me.id, ...a }),
    }),
    [tasks, events, module, dispatch, access.me.id],
  );
}

/** Write an audit line from a module (deal created, channel connected, …). */
export function useAudit() {
  const { dispatch, state } = useContext(StoreCtx);
  return useCallback(
    (action, target, module, meta = '') => dispatch({ type: 'erp/audit.add', entry: { at: demoNow(), actor: state.session.userId, action, target, module, meta: meta + (state.session.viewAs ? ` (previewing as ${personById(state.session.viewAs)?.name || state.session.viewAs})` : ''), ip: '203.0.113.24' } }),
    [dispatch, state.session],
  );
}

/**
 * Shared master data of the current organization: partners (customers & suppliers, one directory), products,
 * business settings (currency, VAT, approval threshold) and document numbering.
 */
export function useMasterData() {
  const { state, dispatch } = useContext(StoreCtx);
  const erp = state.erp;
  return useMemo(() => {
    const seqs = erp.sequences;
    const take = (kind) => {
      const code = formatNumber(seqs[kind], seqs[kind].next);
      dispatch({ type: 'md/seq.bump', kind });
      return code;
    };
    const norm = (x) => String(x || '').trim().toLowerCase();
    return {
      partners: erp.partners,
      products: erp.products,
      business: erp.business,
      sequences: seqs,
      partnerById: (id) => erp.partners.find((x) => x.id === id),
      partnerByName: (name) => erp.partners.find((x) => norm(x.name) === norm(name)),
      peekCode: (kind) => formatNumber(seqs[kind], seqs[kind].next),
      takeCode: take,
      /** Adds a partner with the next code; module = who created it (for the audit log) */
      addPartner(fields, module = 'admin') {
        const supplierOnly = fields.roles?.length === 1 && fields.roles[0] === 'supplier';
        const partner = { id: nextId('pt-'), code: take(supplierOnly ? 'supplier' : 'partner'), roles: ['customer'], address: { street: '', ward: '', province: '' }, createdAt: TODAY_ISO, ...fields };
        dispatch({ type: 'md/partner.add', partner, module });
        return partner;
      },
      updatePartner: (id, patch, module = 'admin') => dispatch({ type: 'md/partner.update', id, patch, module }),
      addProduct(fields) {
        const product = { id: nextId('pr-'), code: take('product'), active: true, currency: erp.business.currency, ...fields };
        dispatch({ type: 'md/product.add', product });
        return product;
      },
      updateProduct: (id, patch) => dispatch({ type: 'md/product.update', id, patch }),
    };
  }, [erp, dispatch]);
}

/** Approvals: modules request, people with `approve` on the resource decide (Home shows what waits for you). */
export function useApprovals() {
  const { state, dispatch, access } = useContext(StoreCtx);
  const list = state.erp.approvals;
  return useMemo(() => {
    const canDecide = (ap) => ap.status === 'pending' && ap.requester !== access.me.id && (!ap.approvers || ap.approvers.includes(access.me.id)) && access.can(ap.module, ap.resource, 'approve');
    return {
      list,
      waiting: list.filter(canDecide),
      canDecide,
      request(fields) {
        const approval = { id: nextId('ap-'), status: 'pending', at: demoNow(), requester: access.me.id, ...fields };
        dispatch({ type: 'approval/add', approval });
        return approval;
      },
      decide: (id, status, note) => dispatch({ type: 'approval/decide', id, status, note, by: access.me.id }),
    };
  }, [list, access, dispatch]);
}

/** Vạn Vật Số staff view: the whole VVS slice, every tenant and their directories (portal pages, console) */
export function useVvs() {
  const { state, dispatch, access } = useContext(StoreCtx);
  return useMemo(() => ({ vvs: state.vvs, tenants: state.tenants, data: state.data, dispatch, access }), [state.vvs, state.tenants, state.data, dispatch, access]);
}

/**
 * The signed-in organization's own subscription with Vạn Vật Số: plan, seats and what they cost, VVS's invoices,
 * payments and reminders, requests. Actions: ask for a module/seats/plan/period change, report a bank transfer,
 * pay online through the payment gateway adapter (mock in the demo).
 */
export function useBilling() {
  const { state, dispatch, access } = useContext(StoreCtx);
  const v = state.vvs;
  const tid = state.tenant.id;
  return useMemo(() => {
    const sub = subOf(v, tid);
    const invoices = v.invoices.filter((i) => i.tenantId === tid && i.status !== 'draft').sort((x, y) => y.issueDate.localeCompare(x.issueDate) || String(y.number).localeCompare(String(x.number)));
    const ids = new Set(invoices.map((i) => i.id));
    const tellOps = (title, page = 'portal-invoices') => v.operators.filter((o) => o.role !== 'support').forEach((o) => dispatch({ type: 'notif/add', tenantId: HOST, n: { module: 'portal', kind: 'billing', title, page, to: o.userId } }));
    return {
      sub,
      asOf: v.asOf,
      settings: v.settings,
      plans: v.plans,
      prices: v.prices,
      coupons: v.coupons,
      vvs: v,
      months: sub ? MONTHS_OF[sub.period] : 1,
      invoices,
      payments: v.payments.filter((p) => ids.has(p.invoiceId)),
      dunning: v.dunning.filter((d) => ids.has(d.invoiceId)),
      requests: v.requests.filter((r) => r.tenantId === tid),
      changes: v.changes.filter((c) => c.tenantId === tid),
      request(fields) {
        const auto = (fields.type === 'seats' && v.settings.autoSeats) || (fields.type === 'module' && v.settings.autoModules);
        const request = { id: nextId('br-'), tenantId: tid, status: 'pending', at: v.asOf, by: access.me.id, ...fields, ...(auto ? { status: 'approved', decidedBy: 'system', decidedAt: v.asOf, reply: 'Approved automatically at the price book price' } : {}) };
        dispatch({ type: 'vvs/request.add', request });
        if (auto) [applyRequest(request, state)].flat().filter(Boolean).forEach((x) => dispatch(x));
        else tellOps(`${state.tenant.name} asks: ${requestLabel(request)}`, 'portal-subscriptions');
        return request;
      },
      reportTransfer(inv, ref) {
        dispatch({ type: 'vvs/invoice.update', id: inv.id, patch: { reported: { at: v.asOf, by: access.me.id, ref: ref || '' } } });
        tellOps(`${state.tenant.name} reports a bank transfer for ${inv.number}${ref ? ` (${ref})` : ''}`);
      },
      payOnline(inv, amount) {
        const ref = `MOCK-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
        dispatch({ type: 'vvs/payment.add', payment: { id: nextId('bp-'), invoiceId: inv.id, amount, method: 'gateway', provider: 'mock', ref, paidAt: v.asOf, by: access.me.id } });
        tellOps(`${state.tenant.name} paid ${inv.number} online (${ref})`);
        return ref;
      },
    };
  }, [v, tid, dispatch, access.me.id, state.tenant.name]);
}

export { personById };
