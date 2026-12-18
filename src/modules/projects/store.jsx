// Projects store: one zustand store per organization, persisted as vvs-projects-v1:<tenant>.
// Projects have tasks (board and list), milestones, a team from the organization's directory, time logged by
// the team (submitted weekly, approved by the project manager on the platform approvals) and costs: hours at
// each person's rate, other expenses and vendor bills from Purchasing. Clients come from the shared partner
// directory; deals (CRM), sales orders (Sales) and vendor bills (Purchasing) arrive as events. Nothing here
// imports another module.
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { demoNow } from '../../platform/clock';
import { publish, useEvent } from '../../platform/events';
import { TODAY_ISO, addDays, dayDiff, fmtDay, parseISO, toISO } from '../../platform/format';
import { canRole, roleFor } from '../../platform/access';
import { useServerSync } from '../../platform/sync/useServerSync';
import { errText } from '../../platform/master/kit';
import { useAccess, useAudit, useMasterData, useNotifications, useStore as usePlatform, useUi } from '../../platform/store';
import { seedProjects } from './data/seed';

const EMPTY = { projects: [], tasks: [], milestones: [], time: [], sheets: [], expenses: [], settings: { defaultRate: 0 }, links: { deals: [], orders: [], bills: [], at: 0 }, handled: [], last: null };
const stores = {};
const upsert = (list, x) => (list.some((y) => y.id === x.id) ? list.map((y) => (y.id === x.id ? { ...y, ...x } : y)) : [x, ...list]);
const patchIn = (list, id, p) => list.map((x) => (x.id === id ? { ...x, ...p } : x));
const uid = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** The store of one organization (created on first use) */
export function projectsStore(tenantId) {
  stores[tenantId] ||= create(
    persist(
      (set) => ({
        ...seedProjects(tenantId),
        upsertProject: (p) => set((s) => ({ projects: upsert(s.projects, p) })),
        patchProject: (id, p) => set((s) => ({ projects: patchIn(s.projects, id, p) })),
        removeProject: (id) => set((s) => ({ projects: s.projects.filter((x) => x.id !== id), tasks: s.tasks.filter((x) => x.project !== id), milestones: s.milestones.filter((x) => x.project !== id), time: s.time.filter((x) => x.project !== id), sheets: s.sheets.filter((x) => x.project !== id), expenses: s.expenses.filter((x) => x.project !== id) })),
        upsertTask: (t) => set((s) => ({ tasks: upsert(s.tasks, t) })),
        patchTask: (id, p) => set((s) => ({ tasks: patchIn(s.tasks, id, p) })),
        removeTask: (id) => set((s) => ({ tasks: s.tasks.filter((x) => x.id !== id), time: s.time.map((e) => (e.task === id ? { ...e, task: null } : e)) })),
        upsertMilestone: (m) => set((s) => ({ milestones: upsert(s.milestones, m) })),
        removeMilestone: (id) => set((s) => ({ milestones: s.milestones.filter((x) => x.id !== id), tasks: s.tasks.map((t) => (t.milestone === id ? { ...t, milestone: null } : t)) })),
        addTime: (e) => set((s) => ({ time: [e, ...s.time] })),
        patchTime: (ids, p) => set((s) => ({ time: s.time.map((e) => (ids.includes(e.id) ? { ...e, ...p } : e)) })),
        removeTime: (id) => set((s) => ({ time: s.time.filter((x) => x.id !== id) })),
        upsertSheet: (x) => set((s) => ({ sheets: upsert(s.sheets, x) })),
        addExpense: (x) => set((s) => ({ expenses: [x, ...s.expenses] })),
        removeExpense: (id) => set((s) => ({ expenses: s.expenses.filter((x) => x.id !== id) })),
        setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
        setLinks: (p) => set((s) => ({ links: { ...s.links, ...p, at: Date.now() } })),
        markHandled: (id) => set((s) => ({ handled: [...s.handled, id].slice(-200) })),
        setLast: (id) => set({ last: id }),
        reset: () => set(seedProjects(tenantId)),
      }),
      {
        name: `vvs-projects-v1:${tenantId}`,
        partialize: (s) => ({ projects: s.projects, tasks: s.tasks, milestones: s.milestones, time: s.time, sheets: s.sheets, expenses: s.expenses, settings: s.settings, links: s.links, handled: s.handled, last: s.last }),
      },
    ),
  );
  stores[tenantId].setState({}); // write the sample data out now, so it survives a reload before any change
  return stores[tenantId];
}

// status → [label key, pill tone]
export const PROJECT_STATUS = {
  planning: ['projects.status.planning', 'grey'],
  active: ['projects.status.active', 'blue'],
  on_hold: ['projects.status.on_hold', 'amber'],
  done: ['projects.status.done', 'green'],
  cancelled: ['projects.status.cancelled', 'grey'],
};
export const TASK_STATUS = {
  todo: ['projects.task.status.todo', 'grey'],
  doing: ['projects.task.status.doing', 'blue'],
  review: ['projects.task.status.review', 'violet'],
  done: ['projects.task.status.done', 'green'],
};
export const TASK_ORDER = ['todo', 'doing', 'review', 'done'];
export const PRIORITY = { high: ['projects.priority.high', 'high'], medium: ['projects.priority.medium', 'medium'], low: ['projects.priority.low', 'low'] };
export const SHEET_STATUS = {
  draft: ['projects.time.status.draft', 'grey'],
  submitted: ['projects.time.status.submitted', 'amber'],
  approved: ['projects.time.status.approved', 'green'],
  rejected: ['projects.time.status.rejected', 'red'],
};
export const HEALTH = { ok: ['projects.health.ok', 'green'], risk: ['projects.health.risk', 'amber'], off: ['projects.health.off', 'red'], closed: ['projects.health.closed', 'grey'] };

/** Monday of the week a date falls in */
export function weekOf(iso) {
  const d = parseISO(iso);
  const back = (d.getDay() + 6) % 7;
  return addDays(toISO(d), -back);
}
export const weekDays = (week) => Array.from({ length: 7 }, (_, i) => addDays(week, i));
export const THIS_WEEK = weekOf(TODAY_ISO);
const round = (n, cur) => (cur === 'VND' ? Math.round(n) : Math.round(n * 100) / 100);
export const isOverdue = (t) => t.status !== 'done' && t.due && dayDiff(t.due) < 0;
/** Hourly cost of a person on a project: the rate on the project team, else the organization's default */
export const rateOf = (p, user, settings) => {
  const m = p?.members?.find((x) => x.user === user);
  return m && m.rate != null && m.rate !== '' ? Number(m.rate) : Number(settings.defaultRate) || 0;
};
/** Amount in another currency → the organization's currency, at the rate in business settings */
export function toBaseWith(business) {
  const { currency: base, fx = {} } = business;
  return (amount, cur) => (!cur || cur === base ? amount : base === 'VND' ? amount * (fx[cur] || 1) : cur === 'VND' ? amount / (fx[base] || 1) : amount);
}

/** Progress, time, money and health of one project */
export function projectStats(p, { tasks, milestones, time, expenses, links, settings }, toBase, currency) {
  const ts = tasks.filter((t) => t.project === p.id);
  const ms = milestones.filter((m) => m.project === p.id).sort((a, b) => a.due.localeCompare(b.due));
  const es = time.filter((e) => e.project === p.id && e.status !== 'rejected');
  const done = ts.filter((t) => t.status === 'done').length;
  const progress = ts.length ? done / ts.length : p.status === 'done' ? 1 : 0;
  const hours = es.reduce((s, e) => s + Number(e.hours), 0);
  const labor = round(es.reduce((s, e) => s + Number(e.hours) * rateOf(p, e.user, settings), 0), currency);
  const other = round(expenses.filter((x) => x.project === p.id).reduce((s, x) => s + Number(x.amount), 0), currency);
  const bills = (p.bills || []).map((id) => links.bills.find((b) => b.id === id)).filter(Boolean);
  const billCost = round(bills.reduce((s, b) => s + toBase(b.net, b.currency), 0), currency);
  const orders = (p.orders || []).map((id) => links.orders.find((o) => o.id === id)).filter(Boolean);
  const revenue = round(orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + toBase(o.net, o.currency), 0), currency);
  const cost = round(labor + other + billCost, currency);
  const used = p.budget > 0 ? cost / p.budget : 0;
  const overdue = ts.filter(isOverdue).length;
  const lateMilestone = ms.some((m) => !m.done && dayDiff(m.due) < 0);
  const closed = ['done', 'cancelled'].includes(p.status);
  const late = !closed && ((p.end && dayDiff(p.end) < 0) || lateMilestone);
  const over = p.budget > 0 && cost > p.budget;
  const health = closed ? 'closed' : over || late ? 'off' : overdue > 0 || (p.budget > 0 && used > progress + 0.25) ? 'risk' : 'ok';
  return { tasks: ts.length, done, progress, overdue, hours, labor, other, billCost, cost, revenue, margin: revenue ? round(revenue - cost, currency) : null, used, health, late, over, next: ms.find((m) => !m.done) || null, milestones: ms, bills, orders };
}
/** What other modules may keep of a project (events) */
export const projectFact = (p) => ({ id: p.id, number: p.number, code: p.code, name: p.name, status: p.status, client: p.client, clientName: p.clientName, deal: p.deal, orders: p.orders, manager: p.manager, start: p.start, end: p.end, budget: p.budget });

/** Can this person approve timesheets in Projects? (decides who goes on the approval request) */
function canApprove(state, userId) {
  const u = state.erp.users.find((x) => x.id === userId);
  return canRole(roleFor(u, 'projects', state.erp.roles), 'timesheets', 'approve');
}

/** Background service (runs while Projects is switched on for the organization, whoever is signed in) */
export function ProjectsService() {
  const { state, dispatch } = usePlatform();
  const tenantId = state.tenant.id;
  const useS = projectsStore(tenantId);
  const notes = useNotifications('projects');
  const approvals = state.erp.approvals;
  const sheets = useS((s) => s.sheets);
  const mine = (e) => e.payload?.tenantId === tenantId;
  // adapter http: projects, tasks, hours and timesheets live on the server when the build and organization say so
  const lists = { projects: useS((s) => s.projects), milestones: useS((s) => s.milestones), tasks: useS((s) => s.tasks), time: useS((s) => s.time), expenses: useS((s) => s.expenses) };
  const ui = useUi();
  const collections = useMemo(
    () => [
      { name: 'projects', path: '/projects/projects', items: lists.projects, set: (projects) => useS.setState({ projects }) },
      { name: 'milestones', path: '/projects/milestones', items: lists.milestones, set: (milestones) => useS.setState({ milestones }) },
      { name: 'tasks', path: '/projects/tasks', items: lists.tasks, set: (tasks) => useS.setState({ tasks }) },
      {
        name: 'time',
        path: '/projects/time',
        items: lists.time,
        set: (time) => useS.setState({ time }),
        // the pages read sheet / task as null when empty; the server leaves empty fields out
        fromServer: ({ version: _v, archivedAt: _a, updatedAt: _u, ...r }) => ({ ...r, sheet: r.sheet ?? null, task: r.task ?? null }),
      },
      { name: 'sheets', path: '/projects/sheets', items: sheets, set: (v) => useS.setState({ sheets: v }) },
      { name: 'expenses', path: '/projects/expenses', can: ['projects', 'budget'], items: lists.expenses, set: (expenses) => useS.setState({ expenses }) },
    ],
    [lists.projects, lists.milestones, lists.tasks, lists.time, lists.expenses, sheets], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useServerSync({ tenantId, gate: ['projects', 'projects'], who: state.session.viewAs || state.session.userId, collections, onError: (e) => ui.toast(errText(e), { tone: 'error' }) });
  // a timesheet waiting for its project manager gets a request on the approvals inbox (once)
  useEffect(() => {
    const S = useS.getState();
    for (const sh of sheets.filter((x) => x.status === 'submitted')) {
      const id = `ap-proj-${sh.id}`;
      if (approvals.some((a) => a.id === id)) continue;
      const p = S.projects.find((x) => x.id === sh.project);
      if (!p) continue;
      const hours = S.time.filter((e) => e.sheet === sh.id).reduce((s, e) => s + Number(e.hours), 0);
      const who = state.erp.users.find((u) => u.id === sh.user)?.name || sh.user;
      const approvers = p.manager && p.manager !== sh.user && canApprove(state, p.manager) ? [p.manager] : undefined;
      dispatch({ type: 'approval/add', approval: { id, status: 'pending', at: demoNow(), requester: sh.user, approvers, module: 'projects', resource: 'timesheets', kind: 'projects.timesheet', title: `${p.code} timesheet: ${who}`, detail: `${hours} h · week of ${fmtDay(sh.week)}`, ref: { page: 'projects-time', params: { sheet: sh.id } }, payload: { sheetId: sh.id } } });
    }
  }, [sheets, approvals]); // eslint-disable-line react-hooks/exhaustive-deps
  useEvent('platform.approval.decided', (e) => {
    const ap = e.payload.approval;
    if (!mine(e) || ap.module !== 'projects' || !ap.payload?.sheetId) return;
    const s = useS.getState();
    const sh = s.sheets.find((x) => x.id === ap.payload.sheetId);
    if (!sh || sh.status !== 'submitted') return;
    const ok = ap.status === 'approved';
    s.upsertSheet({ ...sh, status: ok ? 'approved' : 'rejected', decidedBy: ap.decidedBy || null, note: ap.note || '' });
    s.patchTime(s.time.filter((x) => x.sheet === sh.id).map((x) => x.id), ok ? { status: 'approved' } : { status: 'draft', sheet: null });
    if (ok) publish('projects.timesheet.approved', { tenantId, sheet: { ...sh, status: 'approved' }, hours: s.time.filter((x) => x.sheet === sh.id).reduce((n, x) => n + Number(x.hours), 0) });
  });
  // CRM deals: what projects can be linked to; a won deal is a project to start
  const putDeal = (d) => d && useS.getState().setLinks({ deals: upsert(useS.getState().links.deals, dealFact(d)) });
  useEvent('crm.deals.snapshot', (e) => mine(e) && useS.getState().setLinks({ deals: (e.payload.deals || []).map(dealFact) }));
  useEvent('crm.deal.created', (e) => mine(e) && putDeal(e.payload.deal));
  useEvent('crm.deal.moved', (e) => mine(e) && putDeal(e.payload.deal));
  useEvent('crm.deal.won', (e) => {
    if (!mine(e)) return;
    const d = e.payload.deal;
    putDeal(d);
    const s = useS.getState();
    if (s.projects.some((p) => p.deal === d.id) || s.handled.includes(`won-${d.id}`)) return;
    s.markHandled(`won-${d.id}`);
    notes.add({ kind: 'won', title: `${d.company} won — start the project`, page: 'projects-list', params: { fromDeal: d.id } });
  });
  // Sales orders: linked to the project of their deal as soon as they exist
  const putOrder = (o) => {
    const s = useS.getState();
    s.setLinks({ orders: upsert(s.links.orders, orderFact(o)) });
    const p = o.deal && s.projects.find((x) => x.deal === o.deal && !(x.orders || []).includes(o.id));
    if (p) {
      s.patchProject(p.id, { orders: [...(p.orders || []), o.id] });
      notes.add({ kind: 'order', title: `${o.number} linked to ${p.code} · ${p.name}`, page: 'projects-project', params: { project: p.id, tab: 'overview' }, to: p.manager });
    }
  };
  useEvent('sales.orders.snapshot', (e) => mine(e) && useS.getState().setLinks({ orders: (e.payload.orders || []).map(orderFact) }));
  useEvent('sales.order.created', (e) => mine(e) && putOrder(e.payload.order));
  useEvent('sales.order.confirmed', (e) => mine(e) && putOrder(e.payload.order));
  useEvent('sales.order.delivered', (e) => mine(e) && putOrder(e.payload.order));
  // vendor bills from Purchasing: costs a project can carry
  useEvent('procurement.bills.snapshot', (e) => mine(e) && useS.getState().setLinks({ bills: (e.payload.bills || []).map(billFact) }));
  useEvent('procurement.bill.recorded', (e) => mine(e) && useS.getState().setLinks({ bills: upsert(useS.getState().links.bills, billFact(e.payload.bill)) }));
  useEvent('platform.reset', () => useS.getState().reset());
  // what other modules link to (Documents): the project list, sent on start, on request and on change
  const projects = useS((s) => s.projects);
  const [ask, setAsk] = useState(0);
  useEffect(() => {
    publish('projects.projects.snapshot', { tenantId, projects: projects.map(projectFact) });
  }, [projects, ask]); // eslint-disable-line react-hooks/exhaustive-deps
  useEvent('projects.projects.request', (e) => mine(e) && setAsk((n) => n + 1));
  useEffect(() => {
    publish('crm.deals.request', { tenantId });
    publish('sales.orders.request', { tenantId });
    publish('procurement.bills.request', { tenantId });
  }, [tenantId]);
  return null;
}
const dealFact = (d) => ({ id: d.id, name: d.name, company: d.company, stage: d.stage, owner: d.owner, close: d.close });
const orderFact = (o) => ({ id: o.id, number: o.number, company: o.company, partner: o.partner || null, deal: o.deal || null, status: o.status, currency: o.currency, net: o.net ?? 0, total: o.total ?? 0, orderDate: o.orderDate, owner: o.owner, ...(o.lines ? linesMoney(o.lines) : {}) });
const billFact = (b) => ({ id: b.id, number: b.number, vendorInvoice: b.vendorInvoice, vendorName: b.vendorName, poNumber: b.poNumber, currency: b.currency, date: b.date, net: b.net, total: b.total });
function linesMoney(lines) {
  let net = 0;
  let total = 0;
  for (const l of lines) {
    const n = Number(l.qty) * Number(l.price) * (1 - (Number(l.discount) || 0) / 100);
    net += n;
    total += n * (1 + (l.vat === 'exempt' ? 0 : Number(l.vat) || 0) / 100);
  }
  return { net, total };
}

const Ctx = createContext(null);
/** Mounted by the shell while the person can use Projects */
export function ProjectsProvider({ children }) {
  const { state } = usePlatform();
  return <Ctx.Provider value={projectsStore(state.tenant.id)}>{children}</Ctx.Provider>;
}
export const useProj = (selector = (s) => s) => {
  const useS = useContext(Ctx);
  return useS ? useS(selector) : selector(EMPTY); // eslint-disable-line react-hooks/rules-of-hooks -- the provider is there or not for the whole life of a component
};
export function useToBase() {
  const md = useMasterData();
  return useMemo(() => toBaseWith(md.business), [md.business]);
}

/** Projects the person may see: members (scope own) see the projects they manage or are on */
export function useProjects() {
  const access = useAccess();
  const projects = useProj((s) => s.projects);
  const { scope } = access.scopeFor('projects');
  const me = access.me.id;
  return useMemo(() => (scope === 'all' ? projects : projects.filter((p) => p.manager === me || p.members.some((m) => m.user === me))), [projects, scope, me]);
}
/** Every visible project with its stats */
export function useProjectStats() {
  const projects = useProjects();
  const all = useProj((s) => s);
  const toBase = useToBase();
  const md = useMasterData();
  const { tasks, milestones, time, expenses, links, settings } = all;
  return useMemo(() => projects.map((p) => ({ ...p, stats: projectStats(p, { tasks, milestones, time, expenses, links, settings }, toBase, md.business.currency) })), [projects, tasks, milestones, time, expenses, links, settings, toBase, md.business.currency]);
}
/** Can the person change this project (manager role, or the project's own manager)? */
export function useCanManage() {
  const access = useAccess();
  return (p, action = 'edit') => access.can('projects', 'projects', action) && (access.scopeFor('projects').scope === 'all' || p?.manager === access.me.id);
}

/** Everything that changes projects: numbering, approvals, audit log, events, notifications */
export function useProjectActions() {
  const useCtx = useContext(Ctx);
  const { state, dispatch } = usePlatform();
  const tenantId = state.tenant.id;
  const useS = useCtx || projectsStore(tenantId);
  const md = useMasterData();
  const access = useAccess();
  const audit = useAudit();
  const notes = useNotifications('projects');
  const { toast } = useUi();
  const by = access.me.id;
  return useMemo(() => {
    const S = () => useS.getState();
    const pj = (id) => S().projects.find((x) => x.id === id);
    const tk = (id) => S().tasks.find((x) => x.id === id);
    const actions = {
      /** Create or update a project. Members always include the manager. */
      saveProject(f, id) {
        const name = String(f.name || '').trim();
        const code = String(f.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
        if (!name || !code) return { error: 'incomplete' };
        if (S().projects.some((p) => p.code === code && p.id !== id)) return { error: 'code' };
        if (f.start && f.end && f.end < f.start) return { error: 'dates' };
        const client = f.client ? md.partnerById(f.client) : null;
        const deal = f.deal ? S().links.deals.find((d) => d.id === f.deal) : null;
        const manager = f.manager || by;
        const members = [...new Map([{ user: manager, rate: null }, ...(f.members || [])].map((m) => [m.user, { user: m.user, rate: m.rate === '' || m.rate == null ? null : Number(m.rate) }])).values()];
        const fields = { name, code, client: client?.id || null, clientName: client?.name || '', deal: deal?.id || null, dealName: deal?.name || '', manager, members, start: f.start || TODAY_ISO, end: f.end || addDays(f.start || TODAY_ISO, 30), budget: Math.max(0, Number(f.budget) || 0), description: String(f.description || '').trim(), orders: f.orders || [] };
        if (id) {
          const old = pj(id);
          S().patchProject(id, fields);
          audit('project.updated', `${old.number} · ${name}`, 'projects');
          toast(`${old.number} saved`);
          return { project: pj(id) };
        }
        // orders of the deal that already exist are linked straight away
        const orders = [...new Set([...fields.orders, ...(deal ? S().links.orders.filter((o) => o.deal === deal.id).map((o) => o.id) : [])])];
        const p = { id: uid('pj'), number: md.takeCode('project'), status: f.status || 'active', bills: [], taskSeq: 0, createdAt: TODAY_ISO, ...fields, orders };
        S().upsertProject(p);
        audit('project.created', `${p.number} · ${p.name}${deal ? ` · deal ${deal.name}` : ''}`, 'projects');
        publish('projects.project.created', { tenantId, project: projectFact(p) });
        for (const m of members.filter((x) => x.user !== by)) notes.add({ kind: 'member', title: `You were added to ${p.code} · ${p.name}`, page: 'projects-project', params: { project: p.id }, to: m.user });
        toast(`${p.number} created`);
        return { project: p };
      },
      setStatus(id, status) {
        const p = pj(id);
        if (!p || p.status === status) return;
        S().patchProject(id, { status, doneAt: status === 'done' ? TODAY_ISO : null });
        audit('project.status', `${p.number} · ${p.status} → ${status}`, 'projects');
        publish('projects.project.status', { tenantId, project: projectFact({ ...p, status }), from: p.status });
        toast(`${p.code}: ${status.replace('_', ' ')}`);
      },
      removeProject(id) {
        const p = pj(id);
        S().removeProject(id);
        for (const sh of S().sheets.filter((x) => x.project === id && x.status === 'submitted')) dispatch({ type: 'approval/withdraw', id: `ap-proj-${sh.id}` });
        audit('project.deleted', `${p.number} · ${p.name}`, 'projects');
        toast(`${p.number} deleted`);
      },
      linkOrder(id, orderId, on = true) {
        const p = pj(id);
        const orders = on ? [...new Set([...(p.orders || []), orderId])] : (p.orders || []).filter((x) => x !== orderId);
        S().patchProject(id, { orders });
        const o = S().links.orders.find((x) => x.id === orderId);
        audit(on ? 'project.order.linked' : 'project.order.unlinked', `${p.number} · ${o?.number || orderId}`, 'projects');
      },
      linkBill(id, billId, on = true) {
        const p = pj(id);
        if (on && S().projects.some((x) => x.id !== id && (x.bills || []).includes(billId))) return { error: 'taken' };
        S().patchProject(id, { bills: on ? [...new Set([...(p.bills || []), billId])] : (p.bills || []).filter((x) => x !== billId) });
        const b = S().links.bills.find((x) => x.id === billId);
        audit(on ? 'project.bill.linked' : 'project.bill.unlinked', `${p.number} · ${b?.number || billId}`, 'projects');
        if (on) toast(`${b?.number || 'Bill'} booked on ${p.code}`);
        return {};
      },
      /** Create or update a task; a new task gets the next key of its project (WEB-7) */
      saveTask(f, id) {
        const title = String(f.title || '').trim();
        if (!title || !f.project) return { error: 'incomplete' };
        const fields = { title, project: f.project, assignee: f.assignee || null, status: f.status || 'todo', priority: f.priority || 'medium', due: f.due || null, estimate: Math.max(0, Number(f.estimate) || 0), milestone: f.milestone || null, description: String(f.description || '').trim() };
        const p = pj(f.project);
        if (id) {
          const old = tk(id);
          S().patchTask(id, { ...fields, doneAt: fields.status === 'done' ? old.doneAt || TODAY_ISO : null });
          if (fields.assignee && fields.assignee !== old.assignee && fields.assignee !== by) notes.add({ kind: 'task', title: `${old.key} assigned to you: ${title}`, page: 'projects-tasks', params: { task: id }, to: fields.assignee });
          if (fields.status === 'done' && old.status !== 'done') publish('projects.task.completed', { tenantId, task: { ...old, ...fields }, project: projectFact(p) });
          audit('task.updated', `${old.key} · ${title}`, 'projects');
          return { task: tk(id) };
        }
        const seq = (p.taskSeq || 0) + 1;
        const t = { id: uid('tk'), key: `${p.code}-${seq}`, createdAt: TODAY_ISO, doneAt: fields.status === 'done' ? TODAY_ISO : null, ...fields };
        S().patchProject(p.id, { taskSeq: seq });
        S().upsertTask(t);
        if (t.assignee && t.assignee !== by) notes.add({ kind: 'task', title: `${t.key} assigned to you: ${title}`, page: 'projects-tasks', params: { task: t.id }, to: t.assignee });
        audit('task.created', `${t.key} · ${title}`, 'projects');
        toast(`${t.key} created`);
        return { task: t };
      },
      /** Board moves and the list checkbox */
      moveTask(id, status) {
        const t = tk(id);
        if (!t || t.status === status) return;
        S().patchTask(id, { status, doneAt: status === 'done' ? TODAY_ISO : null });
        audit('task.moved', `${t.key} · ${t.status} → ${status}`, 'projects');
        if (status === 'done') publish('projects.task.completed', { tenantId, task: { ...t, status }, project: projectFact(pj(t.project)) });
      },
      removeTask(id) {
        const t = tk(id);
        S().removeTask(id);
        audit('task.deleted', `${t.key} · ${t.title}`, 'projects');
        toast(`${t.key} deleted`);
      },
      saveMilestone(f) {
        const name = String(f.name || '').trim();
        if (!name || !f.due) return { error: 'incomplete' };
        const old = f.id && S().milestones.find((m) => m.id === f.id);
        const m = { id: f.id || uid('ms'), project: f.project, name, due: f.due, done: old?.done || false, doneAt: old?.doneAt || null };
        S().upsertMilestone(m);
        audit(old ? 'milestone.updated' : 'milestone.created', `${pj(f.project).code} · ${name}`, 'projects');
        return { milestone: m };
      },
      toggleMilestone(id) {
        const m = S().milestones.find((x) => x.id === id);
        const done = !m.done;
        S().upsertMilestone({ ...m, done, doneAt: done ? TODAY_ISO : null });
        const p = pj(m.project);
        audit(done ? 'milestone.reached' : 'milestone.reopened', `${p.code} · ${m.name}`, 'projects');
        if (done) {
          publish('projects.milestone.reached', { tenantId, milestone: { ...m, done }, project: projectFact(p) });
          toast(`${m.name} reached`);
        }
      },
      removeMilestone(id) {
        const m = S().milestones.find((x) => x.id === id);
        S().removeMilestone(id);
        audit('milestone.deleted', `${pj(m.project).code} · ${m.name}`, 'projects');
      },
      /** Log hours (0.25 h steps, at most 24 h a day for one person) */
      logTime(f) {
        const hours = Math.round(Number(f.hours) * 4) / 4;
        const user = f.user || by;
        if (!f.project || !(hours > 0)) return { error: 'incomplete' };
        const date = f.date || TODAY_ISO;
        const day = S().time.filter((e) => e.user === user && e.date === date).reduce((s, e) => s + Number(e.hours), 0);
        if (day + hours > 24) return { error: 'day' };
        const wk = weekOf(date);
        if (S().sheets.some((x) => x.user === user && x.project === f.project && x.week === wk && ['submitted', 'approved'].includes(x.status))) return { error: 'locked' };
        const e = { id: uid('te'), project: f.project, task: f.task || null, user, date, hours, note: String(f.note || '').trim(), status: 'draft', sheet: null };
        S().addTime(e);
        audit('time.logged', `${pj(f.project).code} · ${hours} h · ${date}`, 'projects');
        toast(`${hours} h logged on ${pj(f.project).code}`);
        return { entry: e };
      },
      removeTime(id) {
        const e = S().time.find((x) => x.id === id);
        if (!e || e.status !== 'draft') return;
        S().removeTime(id);
      },
      /** Submit the person's draft hours of a week: one timesheet per project, approved by its manager */
      submitWeek(week, user = by) {
        const drafts = S().time.filter((e) => e.user === user && e.status === 'draft' && weekOf(e.date) === week);
        if (!drafts.length) return { error: 'empty' };
        const out = [];
        for (const pid of [...new Set(drafts.map((e) => e.project))]) {
          const p = pj(pid);
          const ids = drafts.filter((e) => e.project === pid).map((e) => e.id);
          const prev = S().sheets.find((x) => x.user === user && x.project === pid && x.week === week && x.status === 'rejected');
          const self = p.manager === user; // a manager's own hours are approved when submitted
          const sh = { id: prev?.id || uid('ts'), project: pid, user, week, status: self ? 'approved' : 'submitted', submittedAt: TODAY_ISO, decidedBy: self ? 'auto' : null, note: '' };
          if (prev) dispatch({ type: 'approval/withdraw', id: `ap-proj-${prev.id}` });
          S().upsertSheet(sh);
          S().patchTime(ids, { status: self ? 'approved' : 'submitted', sheet: sh.id });
          const hours = drafts.filter((e) => e.project === pid).reduce((s, e) => s + Number(e.hours), 0);
          publish('projects.timesheet.submitted', { tenantId, sheet: sh, hours });
          out.push(sh);
        }
        audit('timesheet.submitted', `${weekLabel(week)} · ${drafts.reduce((s, e) => s + Number(e.hours), 0)} h`, 'projects');
        toast(out.every((x) => x.status === 'approved') ? 'Week submitted and approved' : 'Week submitted for approval');
        return { sheets: out };
      },
      addExpense(f) {
        const amount = Number(f.amount);
        const description = String(f.description || '').trim();
        if (!f.project || !(amount > 0) || !description) return { error: 'incomplete' };
        const x = { id: uid('px'), project: f.project, date: f.date || TODAY_ISO, description, amount: round(amount, md.business.currency), by };
        S().addExpense(x);
        const p = pj(f.project);
        audit('expense.recorded', `${p.code} · ${description} · ${x.amount} ${md.business.currency}`, 'projects');
        publish('projects.expense.recorded', { tenantId, expense: { ...x, currency: md.business.currency }, project: projectFact(p) });
        toast('Expense recorded');
        return { expense: x };
      },
      removeExpense(id) {
        const x = S().expenses.find((e) => e.id === id);
        S().removeExpense(id);
        audit('expense.deleted', `${pj(x.project)?.code} · ${x.description}`, 'projects');
      },
      setRate(v) {
        S().setSettings({ defaultRate: Math.max(0, Number(v) || 0) });
        audit('settings.updated', `Default hourly cost ${v} ${md.business.currency}`, 'projects');
        toast('Default hourly cost saved');
      },
      open: (id) => S().setLast(id),
    };
    return actions;
  }, [useS, md, audit, by, toast, tenantId, notes, dispatch]);
}
export const weekLabel = (week) => `week of ${fmtDay(week)}`;
