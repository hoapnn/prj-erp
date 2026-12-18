// Assets store: one zustand store per organization, persisted as vvs-assets-v1:<tenant>.
// Fixed assets (depreciated straight line), tools (cost spread over months) and subscriptions (monthly or yearly,
// with seats) are kept here, with who holds what (handover records), maintenance, stock counts, employee requests,
// disposals and the period closes. Approvals go through the platform inbox; other modules talk through events:
// Purchasing (vendor bills to register), HR (contracts that end), Documents (records documents link to), Finance
// (period closes and disposals). Nothing here imports another module.
import { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { canRole, deptPath, deptSubtree, roleFor, topDept } from '../../platform/access';
import { demoNow } from '../../platform/clock';
import { formatNumber } from '../../platform/data/masterdata';
import { publish, useEvent } from '../../platform/events';
import { TODAY_ISO, dayDiff } from '../../platform/format';
import { useAccess, useAudit, useMasterData, useNotifications, useStore as usePlatform, useUi } from '../../platform/store';
import { seedAssets } from './data/seed';
import {
  CONDITIONS, CURRENT_PERIOD, DISPOSAL_METHODS, MAINT_TYPES, addMonths, disposalEntries, disposalResult, isLive, nextRenewal, cycleCost, periodLines, periodOf, renewsSoon, rollSubscription,
  round, seatsFree, warrantyLeft,
} from './logic';

const EMPTY = { categories: [], settings: { locations: [], sellingDepts: [], notice: {}, postedThrough: null }, assets: [], subs: [], handovers: [], maintenance: [], counts: [], requests: [], runs: [], ext: { bills: [], contracts: [], docs: [], at: 0 }, handled: [], capitalized: [], last: {} };
const stores = {};
const upsert = (list, x) => (list.some((y) => y.id === x.id) ? list.map((y) => (y.id === x.id ? { ...y, ...x } : y)) : [x, ...list]);
const patchIn = (list, id, p) => list.map((x) => (x.id === id ? { ...x, ...(typeof p === 'function' ? p(x) : p) } : x));
const uid = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const KEYS = ['categories', 'settings', 'assets', 'subs', 'handovers', 'maintenance', 'counts', 'requests', 'runs', 'ext', 'handled', 'capitalized', 'last'];

/** The store of one organization (created on first use) */
export function assetsStore(tenantId) {
  stores[tenantId] ||= create(
    persist(
      (set) => ({
        ...seedAssets(tenantId),
        put: (key, x) => set((s) => ({ [key]: upsert(s[key], x) })),
        patch: (key, id, p) => set((s) => ({ [key]: patchIn(s[key], id, p) })),
        drop: (key, id) => set((s) => ({ [key]: s[key].filter((x) => x.id !== id) })),
        setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
        setExt: (p) => set((s) => ({ ext: { ...s.ext, ...p, at: Date.now() } })),
        addRun: (r) => set((s) => ({ runs: [r, ...s.runs], settings: { ...s.settings, postedThrough: r.period } })),
        dropRun: (id) => set((s) => {
          const runs = s.runs.filter((x) => x.id !== id);
          return { runs, settings: { ...s.settings, postedThrough: runs[0]?.period || null } };
        }),
        markHandled: (id) => set((s) => ({ handled: [...s.handled, id].slice(-400) })),
        capitalize: (key) => set((s) => ({ capitalized: [...new Set([...s.capitalized, key])] })),
        setLast: (k, id) => set((s) => ({ last: { ...s.last, [k]: id } })),
        reset: () => set(seedAssets(tenantId)),
      }),
      { name: `vvs-assets-v1:${tenantId}`, partialize: (s) => Object.fromEntries(KEYS.map((k) => [k, s[k]])) },
    ),
  );
  stores[tenantId].setState({}); // write the sample data out now, so it survives a reload before any change
  return stores[tenantId];
}

// status → [label key, tone]
export const ASSET_STATUS = {
  in_stock: ['assets.status.in_stock', 'blue'],
  in_use: ['assets.status.in_use', 'green'],
  assigned: ['assets.status.assigned', 'green'],
  repair: ['assets.status.repair', 'amber'],
  lost: ['assets.status.lost', 'red'],
  pending_disposal: ['assets.status.pending_disposal', 'amber'],
  disposed: ['assets.status.disposed', 'grey'],
};
export const SUB_STATUS = { active: ['assets.subStatus.active', 'green'], cancel_pending: ['assets.subStatus.cancel_pending', 'amber'], cancelled: ['assets.subStatus.cancelled', 'grey'], expired: ['assets.subStatus.expired', 'red'] };
export const REQ_STATUS = { pending: ['assets.reqStatus.pending', 'amber'], approved: ['assets.reqStatus.approved', 'blue'], rejected: ['assets.reqStatus.rejected', 'red'], fulfilled: ['assets.reqStatus.fulfilled', 'green'], cancelled: ['assets.reqStatus.cancelled', 'grey'] };
export const MAINT_STATUS = { scheduled: ['assets.maintStatus.scheduled', 'blue'], in_progress: ['assets.maintStatus.in_progress', 'amber'], done: ['assets.maintStatus.done', 'green'], cancelled: ['assets.maintStatus.cancelled', 'grey'] };
export const AVAILABLE = ['in_stock', 'in_use'];
export const HELD = (a) => a.status === 'assigned' || (a.status === 'repair' && !!a.holder);
export const reqApprovalId = (r) => `ap-asset-req-${r.id}`;
export const dispApprovalId = (a) => `ap-asset-disp-${a.id}`;

/** Does a department sell (expenses go to 641x) or not (642x)? */
export const sellingWith = (settings, departments) => (dept) => !!dept && deptPath(dept, departments).some((d) => (settings.sellingDepts || []).includes(d.id));

/** What other modules may keep of an asset (Documents links, events) */
export const assetFact = (a) => ({ id: a.id, code: a.code, name: a.name, kind: a.kind, status: a.status, holder: a.holder || null, serial: a.serial || '' });

/** People who approve an employee request: the nearest department head who can, otherwise the asset managers */
export function requestApprovers(state, requester) {
  const { users, roles, departments } = state.erp;
  const user = users.find((u) => u.id === requester);
  const can = (u) => u && u.status === 'active' && u.id !== requester && canRole(roleFor(u, 'assets', roles), 'requests', 'approve');
  for (const d of deptPath(user?.dept, departments).reverse()) {
    const head = users.find((u) => u.id === d.head);
    if (can(head)) return [head.id];
  }
  return users.filter((u) => can(u) && canRole(roleFor(u, 'assets', roles), 'assets', 'assign')).map((u) => u.id);
}
/** People who approve a disposal (disposals.approve), the requester excluded */
export const disposalApprovers = (state, requester) => state.erp.users.filter((u) => u.status === 'active' && u.id !== requester && canRole(roleFor(u, 'assets', state.erp.roles), 'disposals', 'approve')).map((u) => u.id);

/** People leaving: suspended in the directory, or whose employment contract ends within the window (from HR) */
export function leaversOf(users, contracts, days) {
  const out = {};
  for (const u of users) if (u.status === 'suspended') out[u.id] = { user: u.id, reason: 'suspended', date: null };
  for (const c of contracts || []) {
    if (!c.contractEnd || out[c.user]) continue;
    const n = dayDiff(c.contractEnd);
    if (n <= days) out[c.user] = { user: c.user, reason: 'contract', date: c.contractEnd, days: n };
  }
  return out;
}

const METHOD_LABEL = { sale: 'Sale', scrap: 'Scrap', donation: 'Donation', write_off: 'Write-off' };
function requestApproval(r, state) {
  const who = state.erp.users.find((u) => u.id === r.requester)?.name || r.requester;
  return {
    id: reqApprovalId(r), status: 'pending', at: demoNow(), requester: r.requester, approvers: r.approvers, module: 'assets', resource: 'requests', kind: 'assets.request',
    title: `${r.number}: ${r.item}`, detail: `from ${who}${r.neededBy ? ` · needed by ${r.neededBy}` : ''}`, ref: { page: 'assets-requests', params: { request: r.id } }, payload: { requestId: r.id },
  };
}
function disposalApproval(a, state, cur) {
  const d = a.disposal;
  const who = state.erp.users.find((u) => u.id === d.requester)?.name || d.requester;
  return {
    id: dispApprovalId(a), status: 'pending', at: demoNow(), requester: d.requester, approvers: d.approvers || disposalApprovers(state, d.requester), module: 'assets', resource: 'disposals', kind: 'assets.disposal',
    title: `${d.number}: dispose of ${a.code} ${a.name}`, detail: `${METHOD_LABEL[d.method] || d.method}${d.proceeds ? ` · ${cur} ${Number(d.proceeds).toLocaleString('en-US')}` : ''} · from ${who}`, ref: { page: 'assets-asset', params: { asset: a.id } }, payload: { assetId: a.id, disposal: d.id },
  };
}

/** Background service (runs while Assets is switched on for the organization, whoever is signed in) */
export function AssetsService() {
  const { state, dispatch } = usePlatform();
  const tenantId = state.tenant.id;
  const useS = assetsStore(tenantId);
  const notes = useNotifications('assets');
  const md = useMasterData();
  const cur = md.business.currency;
  const approvals = state.erp.approvals;
  const users = state.erp.users;
  const assets = useS((s) => s.assets);
  const subs = useS((s) => s.subs);
  const requests = useS((s) => s.requests);
  const maintenance = useS((s) => s.maintenance);
  const settings = useS((s) => s.settings);
  const contracts = useS((s) => s.ext.contracts);
  const S = () => useS.getState();
  const mine = (e) => e.payload?.tenantId === tenantId;
  const keeper = settings.keeper || users.find((u) => canRole(roleFor(u, 'assets', state.erp.roles), 'assets', 'assign') && u.status === 'active')?.id;

  // requests and disposals waiting for a decision have their request on the approvals inbox (once)
  useEffect(() => {
    for (const r of requests.filter((x) => x.status === 'pending')) if (!approvals.some((a) => a.id === reqApprovalId(r))) dispatch({ type: 'approval/add', approval: requestApproval(r, state) });
    for (const a of assets.filter((x) => x.status === 'pending_disposal' && x.disposal?.status === 'pending')) if (!approvals.some((y) => y.id === dispApprovalId(a))) dispatch({ type: 'approval/add', approval: disposalApproval(a, state, cur) });
  }, [requests, assets, approvals]); // eslint-disable-line react-hooks/exhaustive-deps

  // subscriptions: renewals that fell due are recorded (auto-renew), the others expire; cancelled ones end
  useEffect(() => {
    for (const s of subs) {
      if (!isLive(s) || s.renewal > TODAY_ISO) continue;
      const { sub, renewed, ended } = rollSubscription(s, TODAY_ISO, cur);
      S().patch('subs', s.id, { ...sub, history: [...renewed.map((r) => ({ at: r.date, by: null, action: 'renewed', meta: `${r.from} → ${r.to}` })), ...(ended ? [{ at: s.renewal, by: null, action: ended, meta: '' }] : []), ...(s.history || [])] });
      for (const r of renewed) publish('assets.subscription.renewed', { tenantId, subscription: { id: s.id, code: s.code, name: s.name, cycle: s.cycle }, renewal: r });
      if (ended) {
        publish(`assets.subscription.${ended}`, { tenantId, subscription: { id: s.id, code: s.code, name: s.name } });
      }
    }
  }, [subs]); // eslint-disable-line react-hooks/exhaustive-deps

  // reminders, each sent once (marked handled once the notice is really in the inbox, as the platform may still
  // be loading saved data on the first render)
  const sent = useRef(new Set()); // sent in this session, while the inbox may not show it yet
  const remind = (key, n) => {
    if (S().handled.includes(key)) return;
    if (notes.list.some((x) => x.key === key)) S().markHandled(key);
    else if (n.to && !sent.current.has(key)) {
      sent.current.add(key);
      notes.add({ key, ...n });
    }
  };
  useEffect(() => {
    // subscriptions that ended in the last 30 days (not renewed, or cancelled): the owner is told once
    for (const s of subs.filter((x) => ['expired', 'cancelled'].includes(x.status) && x.endedOn && dayDiff(x.endedOn) >= -30)) {
      remind(`sub-end-${s.id}-${s.endedOn}`, { kind: 'subscription', title: s.status === 'expired' ? `${s.name} expired on ${s.endedOn} (not renewed)` : `${s.name} ended on ${s.endedOn}`, page: 'assets-subscription', params: { sub: s.id }, to: s.owner });
    }
    for (const s of subs.filter((x) => renewsSoon(x) && x.renewal >= TODAY_ISO)) {
      const days = dayDiff(s.renewal);
      const title = s.status === 'cancel_pending' ? `${s.name} ends in ${days} days (cancelled)` : s.autoRenew ? `${s.name} renews in ${days} days · ${cur} ${round(cycleCost(s), cur).toLocaleString('en-US')}` : `${s.name} must be renewed within ${days} days`;
      remind(`renew-${s.id}-${s.renewal}`, { kind: 'renewal', title, page: 'assets-subscription', params: { sub: s.id }, to: s.owner });
    }
    for (const a of assets.filter((x) => x.warranty?.until && !['disposed', 'lost'].includes(x.status))) {
      const left = warrantyLeft(a);
      if (left >= 0 && left <= (settings.warrantyDays || 30)) remind(`warranty-${a.id}-${a.warranty.until}`, { kind: 'warranty', title: `${a.code} ${a.name}: warranty ends in ${left} days`, page: 'assets-asset', params: { asset: a.id }, to: keeper });
    }
    for (const m of maintenance.filter((x) => x.status === 'scheduled')) {
      const left = dayDiff(m.date);
      const a = assets.find((x) => x.id === m.asset);
      if (a && left <= (settings.maintDays || 7)) remind(`maint-${m.id}-${m.date}`, { kind: 'maintenance', title: left < 0 ? `${a.code} ${a.name}: ${m.type} was due ${-left} days ago` : `${a.code} ${a.name}: ${m.type} due in ${left} days`, page: 'assets-maintenance', params: { maint: m.id }, to: keeper });
    }
    // people leaving who still hold assets or seats: the asset keeper is told once, and the event goes out
    const leaving = leaversOf(users, contracts, settings.leaverDays || 30);
    for (const l of Object.values(leaving)) {
      const held = assets.filter((a) => a.holder === l.user && HELD(a));
      const seats = subs.filter((s) => isLive(s) && (s.assigned || []).some((x) => x.user === l.user));
      if (!held.length && !seats.length) continue;
      const name = users.find((u) => u.id === l.user)?.name || l.user;
      const key = `leaver-${l.user}-${l.reason}-${l.date || ''}`;
      if (!S().handled.includes(key) && !notes.list.some((x) => x.key === key) && !sent.current.has(key)) publish('assets.return.due', { tenantId, user: l.user, reason: l.reason, date: l.date, assets: held.map(assetFact), seats: seats.map((s) => s.id) });
      remind(key, { kind: 'leaver', title: `${name} ${l.reason === 'suspended' ? 'has left' : `leaves on ${l.date}`}: ${held.length} asset${held.length === 1 ? '' : 's'} and ${seats.length} seat${seats.length === 1 ? '' : 's'} to take back`, page: 'assets-people', params: { person: l.user }, to: keeper });
    }
  }, [subs, assets, maintenance, contracts, users, notes.list]); // eslint-disable-line react-hooks/exhaustive-deps

  // decisions on the approvals inbox
  useEvent('platform.approval.decided', (e) => {
    const ap = e.payload.approval;
    if (!mine(e) || ap.module !== 'assets') return;
    const ok = ap.status === 'approved';
    if (ap.payload?.requestId) {
      const r = S().requests.find((x) => x.id === ap.payload.requestId);
      if (!r || r.status !== 'pending') return;
      S().patch('requests', r.id, { status: ok ? 'approved' : 'rejected', decidedBy: ap.decidedBy || null, decidedAt: TODAY_ISO, note: ap.note || '' });
      notes.add({ kind: 'request', title: `${r.number} ${ok ? 'approved' : 'declined'}: ${r.item}${ap.note ? ` · “${ap.note}”` : ''}`, page: 'assets-requests', params: { request: r.id }, to: r.requester });
      if (ok && keeper && keeper !== r.requester) notes.add({ kind: 'request', title: `${r.number} approved: ${r.item} for ${users.find((u) => u.id === r.requester)?.name || r.requester}`, page: 'assets-requests', params: { request: r.id }, to: keeper });
      publish(ok ? 'assets.request.approved' : 'assets.request.rejected', { tenantId, request: { id: r.id, number: r.number, requester: r.requester, item: r.item } });
    }
    if (ap.payload?.assetId) {
      const a = S().assets.find((x) => x.id === ap.payload.assetId);
      if (!a || a.status !== 'pending_disposal' || a.disposal?.status !== 'pending') return;
      if (!ok) {
        S().patch('assets', a.id, { status: a.disposal.prevStatus || 'in_stock', disposal: { ...a.disposal, status: 'rejected', decidedBy: ap.decidedBy, note: ap.note || '' }, history: [{ at: TODAY_ISO, by: ap.decidedBy, action: 'disposalRejected', meta: `${a.disposal.number}${ap.note ? ` · “${ap.note}”` : ''}` }, ...a.history] });
        notes.add({ kind: 'disposal', title: `${a.disposal.number} declined: ${a.code} ${a.name}`, page: 'assets-asset', params: { asset: a.id }, to: a.disposal.requester });
        return;
      }
      const posted = S().settings.postedThrough || addMonths(periodOf(a.disposal.date), -1);
      const res = disposalResult(a, a.disposal, posted, cur);
      const account = S().categories.find((c) => c.id === a.category)?.account || '2118';
      const entries = disposalEntries(a, res, account);
      S().patch('assets', a.id, {
        status: 'disposed', holder: null, disposal: { ...a.disposal, status: 'posted', approvedBy: ap.decidedBy, ...res, entries },
        history: [{ at: TODAY_ISO, by: ap.decidedBy, action: 'disposed', meta: `${a.disposal.number} · ${a.disposal.method}` }, ...a.history],
      });
      notes.add({ kind: 'disposal', title: `${a.disposal.number} approved: ${a.code} ${a.name} written off`, page: 'assets-asset', params: { asset: a.id }, to: a.disposal.requester });
      publish('assets.disposal.posted', { tenantId, disposal: { number: a.disposal.number, date: a.disposal.date, asset: assetFact(a), method: a.disposal.method, ...res, entries } });
    }
  });

  // records of other modules
  useEvent('procurement.bills.snapshot', (e) => mine(e) && S().setExt({ bills: (e.payload.bills || []).map(billFact) }));
  useEvent('procurement.bill.recorded', (e) => mine(e) && e.payload.bill && S().setExt({ bills: upsert(S().ext.bills, billFact(e.payload.bill)) }));
  useEvent('hr.contracts.snapshot', (e) => mine(e) && S().setExt({ contracts: e.payload.contracts || [] }));
  const putDoc = (d) => {
    const links = (d.links || []).filter((l) => l.type === 'asset');
    const rest = S().ext.docs.filter((x) => x.id !== d.id);
    S().setExt({ docs: links.length ? [{ id: d.id, number: d.number, name: d.name, status: d.status, assets: links.map((l) => l.id) }, ...rest] : rest });
  };
  useEvent('docs.document.linked', (e) => mine(e) && putDoc(e.payload.document));
  useEvent('docs.document.created', (e) => mine(e) && putDoc(e.payload.document));
  useEvent('docs.document.unlinked', (e) => mine(e) && putDoc(e.payload.document));
  useEvent('docs.document.deleted', (e) => mine(e) && S().setExt({ docs: S().ext.docs.filter((x) => x.id !== e.payload.document.id) }));
  useEvent('docs.assets.snapshot', (e) => mine(e) && S().setExt({ docs: e.payload.documents || [] }));
  // what other modules ask of Assets
  const snapshot = () => publish('assets.assets.snapshot', { tenantId, assets: S().assets.filter((a) => a.status !== 'disposed').map(assetFact) });
  useEvent('assets.assets.request', (e) => mine(e) && snapshot());
  const journal = () => publish('assets.journal.snapshot', { tenantId, runs: S().runs.map(runFact), disposals: S().assets.filter((a) => a.disposal?.status === 'posted').map((a) => ({ number: a.disposal.number, date: a.disposal.date, asset: assetFact(a), gain: a.disposal.gain, nbv: a.disposal.nbv, proceeds: a.disposal.proceeds })) });
  useEvent('assets.journal.request', (e) => mine(e) && journal());
  useEvent('platform.reset', () => {
    S().reset();
    snapshot();
    journal();
  });
  useEffect(() => {
    publish('procurement.bills.request', { tenantId });
    publish('hr.contracts.request', { tenantId });
    publish('docs.assets.request', { tenantId });
    snapshot();
    journal();
  }, [tenantId]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
const billFact = (b) => ({ id: b.id, number: b.number, vendorInvoice: b.vendorInvoice, po: b.po, poNumber: b.poNumber, vendor: b.vendor, vendorName: b.vendorName, currency: b.currency, date: b.date, net: b.net, lines: b.lines || [] });
/** What Finance keeps of a period close */
export const runFact = (r) => ({ id: r.id, number: r.number, period: r.period, total: r.total, entries: r.entries, at: r.at, by: r.by });

const Ctx = createContext(null);
/** Mounted by the shell while the person can use Assets */
export function AssetsProvider({ children }) {
  const { state } = usePlatform();
  return <Ctx.Provider value={assetsStore(state.tenant.id)}>{children}</Ctx.Provider>;
}
export const useAssetsStore = (selector = (s) => s) => {
  const useS = useContext(Ctx);
  return useS ? useS(selector) : selector(EMPTY); // eslint-disable-line react-hooks/rules-of-hooks -- the provider is there or not for the whole life of a component
};

/** Who the person is and what part of the register they see: everything, their department, or what they hold */
export function useAssetsAccess() {
  const access = useAccess();
  const { state } = usePlatform();
  const { scope, owners } = access.scopeFor('assets');
  const { departments } = state.erp;
  return useMemo(() => {
    const depts = scope === 'all' ? null : scope === 'own' ? new Set() : scope === 'team' ? new Set([access.me.dept]) : deptSubtree(topDept(access.me.dept, departments), departments);
    const seesAsset = (a) => !owners || a.holder === access.me.id || (a.holder && owners.has(a.holder)) || (!a.holder && depts?.has(a.dept));
    const seesSub = (s) => !owners || s.owner === access.me.id || (s.assigned || []).some((x) => x.user === access.me.id || owners.has(x.user)) || depts?.has(s.dept);
    return { me: access.me, can: access.can, scope, owners, seesAsset, seesSub, manage: access.can('assets', 'assets', 'assign') };
  }, [access, scope, owners, departments]);
}
/** Assets and tools the person may see */
export function useAssets() {
  const ctx = useAssetsAccess();
  const list = useAssetsStore((s) => s.assets);
  return useMemo(() => list.filter(ctx.seesAsset), [list, ctx]);
}
export function useSubs() {
  const ctx = useAssetsAccess();
  const list = useAssetsStore((s) => s.subs);
  return useMemo(() => list.filter(ctx.seesSub), [list, ctx]);
}
/** Requests the person may see: their own, the ones they decide, or all of them for asset managers */
export function useRequests() {
  const ctx = useAssetsAccess();
  const list = useAssetsStore((s) => s.requests);
  return useMemo(() => list.filter((r) => ctx.manage || r.requester === ctx.me.id || (r.approvers || []).includes(ctx.me.id) || (ctx.owners && ctx.owners.has(r.requester) && ctx.scope !== 'own')), [list, ctx]);
}

/** Everything that changes assets: numbering, approvals, audit log, events, notifications */
export function useAssetActions() {
  const useCtx = useContext(Ctx);
  const { state, dispatch } = usePlatform();
  const tenantId = state.tenant.id;
  const useS = useCtx || assetsStore(tenantId);
  const md = useMasterData();
  const access = useAccess();
  const audit = useAudit();
  const notes = useNotifications('assets');
  const { toast } = useUi();
  const me = access.me;
  const cur = md.business.currency;
  return useMemo(() => {
    const S = () => useS.getState();
    const asset = (id) => S().assets.find((x) => x.id === id);
    const sub = (id) => S().subs.find((x) => x.id === id);
    const cat = (id) => S().categories.find((x) => x.id === id);
    const hist = (a, action, meta = '') => [{ at: TODAY_ISO, by: me.id, action, meta }, ...(a?.history || [])].slice(0, 80);
    const userName = (id) => state.erp.users.find((u) => u.id === id)?.name || id;
    const userDept = (id) => state.erp.users.find((u) => u.id === id)?.dept || null;
    const posted = () => S().settings.postedThrough;
    /** a plan with periods already posted cannot change: its cost is in the books */
    const locked = (a) => !!a?.plan && !!posted() && a.plan.start <= posted();
    const num = (v) => Math.max(0, Number(v) || 0);
    const tell = (to, n) => to && to !== me.id && notes.add({ ...n, to });
    return {
      locked,
      /** Register an asset or a tool (quantity > 1 registers that many units) */
      saveAsset(f, id) {
        const name = String(f.name || '').trim();
        const c = cat(f.category);
        if (!name || !c || c.kind === 'subscription' || !f.inServiceDate) return { error: 'incomplete' };
        const old = id && asset(id);
        const money = { cost: round(num(f.cost), cur), plan: { start: f.planStart || periodOf(f.inServiceDate), months: Math.max(1, Math.round(Number(f.months) || c.months || 1)), residual: c.kind === 'fixed' ? round(num(f.residual), cur) : 0 } };
        if (money.plan.residual >= money.cost && money.cost > 0) return { error: 'residual' };
        const fields = {
          name, category: c.id, kind: c.kind, brand: String(f.brand || '').trim(), model: String(f.model || '').trim(), serial: String(f.serial || '').trim(), vendor: f.vendor || null,
          vendorName: String(f.vendorName || md.partnerById(f.vendor)?.name || '').trim(), po: String(f.po || '').trim(), bill: String(f.bill || '').trim(), purchaseDate: f.purchaseDate || f.inServiceDate,
          inServiceDate: f.inServiceDate, location: f.location || '', dept: f.dept || null, notes: String(f.notes || '').trim(),
          warranty: f.warrantyUntil ? { until: f.warrantyUntil, provider: String(f.warrantyProvider || '').trim(), terms: String(f.warrantyTerms || '').trim() } : null,
        };
        const below = c.kind === 'fixed' && money.cost < (S().settings.threshold || 0);
        if (old) {
          if (S().assets.some((x) => x.id !== id && fields.serial && x.serial === fields.serial)) return { error: 'serial' };
          const keep = locked(old) ? { cost: old.cost, plan: old.plan, inServiceDate: old.inServiceDate, category: old.category, kind: old.kind } : money;
          S().patch('assets', id, { ...fields, ...keep, history: hist(old, 'edited') });
          audit('asset.updated', `${old.code} · ${name}`, 'assets');
          toast(`${old.code} saved`);
          return { asset: asset(id), below };
        }
        const qty = c.kind === 'tool' ? Math.min(50, Math.max(1, Math.round(Number(f.qty) || 1))) : 1;
        if (fields.serial && S().assets.some((x) => x.serial === fields.serial)) return { error: 'serial' };
        const made = [];
        for (let i = 0; i < qty; i++) {
          // several codes in one action: the platform counter moves once per dispatch, so number them here
          const code = i === 0 ? md.takeCode('asset') : formatNumber(md.sequences.asset, md.sequences.asset.next + i);
          if (i > 0) dispatch({ type: 'md/seq.bump', kind: 'asset' });
          const a = { id: uid('as'), code, ...fields, ...money, serial: qty > 1 && fields.serial ? `${fields.serial}-${i + 1}` : fields.serial, status: f.location && f.inUse ? 'in_use' : 'in_stock', condition: CONDITIONS.includes(f.condition) ? f.condition : 'new', holder: null, since: null, disposal: null, createdAt: TODAY_ISO, history: [{ at: TODAY_ISO, by: me.id, action: 'registered', meta: [code, fields.po, fields.bill].filter(Boolean).join(' · ') }] };
          S().put('assets', a);
          made.push(a);
        }
        if (f.capitalize) S().capitalize(f.capitalize);
        audit('asset.registered', `${made.map((a) => a.code).join(', ')} · ${name}${fields.bill ? ` · bill ${fields.bill}` : ''}`, 'assets');
        publish('assets.asset.registered', { tenantId, assets: made.map(assetFact), cost: money.cost, po: fields.po, bill: fields.bill });
        toast(qty > 1 ? `${qty} units registered (${made[0].code} – ${made[made.length - 1].code})` : `${made[0].code} registered`);
        return { asset: made[0], assets: made, below };
      },
      /** Delete a mistaken record: only one never posted, never handed over */
      removeAsset(id) {
        const a = asset(id);
        if (!a || locked(a) || S().handovers.some((h) => h.assets.includes(id)) || !AVAILABLE.includes(a.status)) return { error: 'inUse' };
        S().drop('assets', id);
        audit('asset.deleted', `${a.code} · ${a.name}`, 'assets');
        toast(`${a.code} deleted`);
        return {};
      },
      /**
       * Hand assets to a person (biên bản bàn giao). Assets someone else holds move to the new person (transfer,
       * one previous holder per record). The cost centre follows the person's department.
       */
      assign(ids, { user, date, note, condition }) {
        const list = ids.map(asset).filter(Boolean);
        if (!user || !list.length) return { error: 'incomplete' };
        if (list.some((a) => !(AVAILABLE.includes(a.status) || HELD(a)) || a.status === 'repair')) return { error: 'notAvailable' };
        const from = [...new Set(list.filter(HELD).map((a) => a.holder))];
        if (from.length > 1 || from[0] === user) return { error: 'mixed' };
        const type = from.length ? 'transfer' : 'issue';
        const d = date || TODAY_ISO;
        const h = { id: uid('ho'), number: md.takeCode('asset-handover'), type, date: d, user, from: from[0] || null, assets: list.map((a) => a.id), by: me.id, note: String(note || '').trim(), confirmed: user === me.id ? { at: TODAY_ISO } : null, conditions: Object.fromEntries(list.map((a) => [a.id, condition || a.condition])) };
        S().put('handovers', h);
        for (const a of list) S().patch('assets', a.id, { status: 'assigned', holder: user, since: d, dept: userDept(user) || a.dept, condition: condition || a.condition, history: hist(a, type === 'transfer' ? 'transferred' : 'assigned', `${h.number} · ${userName(user)}`) });
        audit(type === 'transfer' ? 'asset.transferred' : 'asset.assigned', `${h.number} · ${list.map((a) => a.code).join(', ')} → ${userName(user)}`, 'assets');
        tell(user, { kind: 'handover', title: `${me.name} handed you ${list.length === 1 ? `${list[0].code} ${list[0].name}` : `${list.length} assets`} · please confirm`, page: 'assets-people', params: { person: user } });
        publish('assets.asset.assigned', { tenantId, handover: { number: h.number, type, user, from: h.from, date: d }, assets: list.map((a) => assetFact(asset(a.id))) });
        toast(`${h.number}: ${list.length} asset${list.length === 1 ? '' : 's'} handed to ${userName(user)}`);
        return { handover: h };
      },
      /** Take assets back from their holder (biên bản thu hồi) into the store, with the condition they come back in */
      takeBack(ids, { date, note, condition, location }) {
        const list = ids.map(asset).filter((a) => a && HELD(a));
        if (!list.length) return { error: 'incomplete' };
        const from = [...new Set(list.map((a) => a.holder))];
        if (from.length > 1) return { error: 'mixed' };
        const d = date || TODAY_ISO;
        const h = { id: uid('ho'), number: md.takeCode('asset-return'), type: 'return', date: d, user: from[0], from: null, assets: list.map((a) => a.id), by: me.id, note: String(note || '').trim(), confirmed: { at: TODAY_ISO }, conditions: Object.fromEntries(list.map((a) => [a.id, condition || a.condition])) };
        S().put('handovers', h);
        for (const a of list) S().patch('assets', a.id, { status: a.status === 'repair' ? 'repair' : 'in_stock', holder: null, since: null, location: location || a.location, condition: condition || a.condition, history: hist(a, 'returned', `${h.number} · ${userName(a.holder)}`) });
        audit('asset.returned', `${h.number} · ${list.map((a) => a.code).join(', ')} ← ${userName(from[0])}`, 'assets');
        publish('assets.asset.returned', { tenantId, handover: { number: h.number, user: from[0], date: d }, assets: list.map((a) => assetFact(asset(a.id))) });
        toast(`${h.number}: ${list.length} asset${list.length === 1 ? '' : 's'} back from ${userName(from[0])}`);
        return { handover: h };
      },
      /** The receiver confirms the handover record */
      confirm(hid) {
        const h = S().handovers.find((x) => x.id === hid);
        if (!h || h.user !== me.id || h.confirmed) return;
        S().patch('handovers', hid, { confirmed: { at: TODAY_ISO } });
        audit('handover.confirmed', h.number, 'assets');
        tell(h.by, { kind: 'handover', title: `${me.name} confirmed ${h.number}`, page: 'assets-people', params: { person: me.id } });
        toast(`${h.number} confirmed`);
      },
      /** Shared equipment in a place (no holder) */
      placeInUse(id, { location, dept }) {
        const a = asset(id);
        if (!a || a.status !== 'in_stock') return { error: 'notAvailable' };
        S().patch('assets', id, { status: 'in_use', location: location || a.location, dept: dept || a.dept, history: hist(a, 'placed', location || a.location) });
        audit('asset.placed', `${a.code} · ${location || a.location}`, 'assets');
        toast(`${a.code} in use at ${location || a.location}`);
        return {};
      },
      toStock(id) {
        const a = asset(id);
        if (!a || a.status !== 'in_use') return;
        S().patch('assets', id, { status: 'in_stock', history: hist(a, 'stored') });
        toast(`${a.code} back in stock`);
      },
      markLost(id, note) {
        const a = asset(id);
        if (!a || ['disposed', 'pending_disposal', 'lost'].includes(a.status)) return;
        S().patch('assets', id, { status: 'lost', holder: null, history: hist(a, 'lost', String(note || '').trim()) });
        audit('asset.lost', `${a.code} · ${a.name}${a.holder ? ` · held by ${userName(a.holder)}` : ''}`, 'assets');
        publish('assets.asset.lost', { tenantId, asset: assetFact(a) });
        toast(`${a.code} marked lost`);
      },
      markFound(id) {
        const a = asset(id);
        if (!a || a.status !== 'lost') return;
        S().patch('assets', id, { status: 'in_stock', history: hist(a, 'found') });
        toast(`${a.code} found, back in stock`);
      },
      /** Ask to dispose of an asset: sale, scrap, donation or write-off; decided on the approvals inbox */
      requestDisposal(id, f) {
        const a = asset(id);
        if (!a || !AVAILABLE.concat(['lost', 'repair']).includes(a.status) || HELD(a)) return { error: 'held' };
        if (!DISPOSAL_METHODS.includes(f.method) || !f.date) return { error: 'incomplete' };
        if (!String(f.reason || '').trim()) return { error: 'reason' };
        const need = addMonths(periodOf(f.date), -1);
        if (a.plan && a.plan.start <= need && (posted() || '') < need) return { error: 'postFirst', need };
        if (periodOf(f.date) <= (posted() || '')) return { error: 'closed' };
        const approvers = disposalApprovers(state, me.id);
        if (!approvers.length) return { error: 'noApprover' };
        const d = { id: uid('dp'), number: md.takeCode('asset-disposal'), status: 'pending', method: f.method, date: f.date, proceeds: round(num(f.proceeds), cur), costs: round(num(f.costs), cur), buyer: String(f.buyer || '').trim(), reason: String(f.reason).trim(), requester: me.id, approvers, prevStatus: a.status };
        S().patch('assets', id, { status: 'pending_disposal', disposal: d, history: hist(a, 'disposalAsked', `${d.number} · ${f.method}`) });
        dispatch({ type: 'approval/add', approval: disposalApproval(asset(id), state, cur) });
        approvers.forEach((to) => tell(to, { kind: 'disposal', title: `Approve disposal ${d.number}: ${a.code} ${a.name}`, page: 'assets-asset', params: { asset: id } }));
        audit('asset.disposal.requested', `${d.number} · ${a.code} · ${f.method}`, 'assets');
        toast(`${d.number} sent for approval`);
        return { disposal: d };
      },
      withdrawDisposal(id) {
        const a = asset(id);
        if (!a || a.status !== 'pending_disposal') return;
        dispatch({ type: 'approval/withdraw', id: dispApprovalId(a) });
        S().patch('assets', id, { status: a.disposal.prevStatus || 'in_stock', disposal: { ...a.disposal, status: 'withdrawn' }, history: hist(a, 'disposalWithdrawn', a.disposal.number) });
        toast(`${a.disposal.number} withdrawn`);
      },

      // ---- maintenance ----
      saveMaint(f, id) {
        const a = asset(f.asset);
        if (!a || !MAINT_TYPES.includes(f.type) || !f.date) return { error: 'incomplete' };
        const old = id && S().maintenance.find((x) => x.id === id);
        const m = { id: id || uid('mt'), number: old?.number || md.takeCode('asset-maint'), asset: a.id, type: f.type, status: old?.status || 'scheduled', date: f.date, vendor: f.vendor || null, vendorName: String(f.vendorName || md.partnerById(f.vendor)?.name || '').trim(), cost: round(num(f.cost), cur), note: String(f.note || '').trim(), next: f.next || null, by: old?.by || me.id, done: old?.done || null };
        S().put('maintenance', m);
        if (!old) S().patch('assets', a.id, { history: hist(a, 'maintScheduled', `${m.number} · ${m.type} ${m.date}`) });
        audit(old ? 'maintenance.updated' : 'maintenance.scheduled', `${m.number} · ${a.code}`, 'assets');
        toast(old ? `${m.number} saved` : `${m.number} scheduled`);
        if (f.start && !old) this.startMaint(m.id);
        return { maint: m };
      },
      /** Work begins: the asset is out of use until it is done */
      startMaint(id) {
        const m = S().maintenance.find((x) => x.id === id);
        const a = m && asset(m.asset);
        if (!m || m.status !== 'scheduled' || !a) return;
        S().patch('maintenance', id, { status: 'in_progress', date: m.date > TODAY_ISO ? TODAY_ISO : m.date, prevStatus: a.status });
        if (!['disposed', 'lost', 'pending_disposal'].includes(a.status)) S().patch('assets', a.id, { status: 'repair', history: hist(a, 'maintStarted', m.number) });
        audit('maintenance.started', `${m.number} · ${a.code}`, 'assets');
        toast(`${m.number}: ${a.code} is in maintenance`);
      },
      /** Work done: cost and condition recorded, the asset goes back to how it was; the next visit is planned */
      completeMaint(id, { cost, note, condition, next }) {
        const m = S().maintenance.find((x) => x.id === id);
        const a = m && asset(m.asset);
        if (!m || !['scheduled', 'in_progress'].includes(m.status)) return {};
        S().patch('maintenance', id, { status: 'done', done: TODAY_ISO, cost: round(num(cost ?? m.cost), cur), note: [m.note, String(note || '').trim()].filter(Boolean).join(' · '), next: next || null });
        if (a && a.status === 'repair') S().patch('assets', a.id, { status: m.prevStatus && m.prevStatus !== 'repair' ? m.prevStatus : a.holder ? 'assigned' : 'in_stock', condition: CONDITIONS.includes(condition) ? condition : a.condition, history: hist(a, 'maintDone', `${m.number}${cost ? ` · ${cur} ${num(cost)}` : ''}`) });
        else if (a && CONDITIONS.includes(condition)) S().patch('assets', a.id, { condition, history: hist(a, 'maintDone', m.number) });
        let follow = null;
        if (next) follow = this.saveMaint({ asset: m.asset, type: m.type === 'repair' || m.type === 'warranty' ? 'inspection' : m.type, date: next, vendor: m.vendor, vendorName: m.vendorName, note: m.type === 'preventive' ? m.note : '' }).maint;
        audit('maintenance.done', `${m.number} · ${a?.code || ''}`, 'assets');
        publish('assets.maintenance.done', { tenantId, maintenance: { number: m.number, asset: a ? assetFact(a) : null, cost: round(num(cost ?? m.cost), cur), type: m.type } });
        toast(`${m.number} done`);
        return { next: follow };
      },
      cancelMaint(id) {
        const m = S().maintenance.find((x) => x.id === id);
        if (!m || m.status !== 'scheduled') return;
        S().patch('maintenance', id, { status: 'cancelled' });
        toast(`${m.number} cancelled`);
      },

      // ---- stock counts (kiểm kê) ----
      startCount({ title, location, date }) {
        if (!location) return { error: 'incomplete' };
        const c = { id: uid('ct'), number: md.takeCode('asset-count'), title: String(title || '').trim() || `Count · ${location}`, location, date: date || TODAY_ISO, status: 'open', by: me.id, closedBy: null, closedAt: null, lines: [] };
        S().put('counts', c);
        audit('count.started', `${c.number} · ${location}`, 'assets');
        toast(`${c.number} started`);
        return { count: c };
      },
      /** Tick an asset as found (with its condition) or missing */
      mark(countId, assetId, found, condition, note = '') {
        const c = S().counts.find((x) => x.id === countId);
        if (!c || c.status !== 'open') return;
        const line = { asset: assetId, found, condition: found ? condition || asset(assetId)?.condition || 'good' : null, note };
        S().patch('counts', countId, { lines: [...c.lines.filter((l) => l.asset !== assetId), line] });
      },
      /** Close the count: conditions are updated, assets not found are marked lost (when asked) */
      closeCount(countId, { lostMissing }) {
        const c = S().counts.find((x) => x.id === countId);
        if (!c || c.status !== 'open') return {};
        const expected = countScope(S().assets, c);
        const missing = expected.filter((a) => !c.lines.some((l) => l.asset === a.id && l.found));
        for (const l of c.lines.filter((x) => x.found)) {
          const a = asset(l.asset);
          if (a && l.condition && l.condition !== a.condition) S().patch('assets', a.id, { condition: l.condition, history: hist(a, 'counted', `${c.number} · ${l.condition}`) });
        }
        if (lostMissing) for (const a of missing) if (!['lost', 'disposed'].includes(a.status)) S().patch('assets', a.id, { status: 'lost', holder: null, history: hist(a, 'lost', `Not found in count ${c.number}`) });
        const lines = [...c.lines, ...missing.filter((a) => !c.lines.some((l) => l.asset === a.id)).map((a) => ({ asset: a.id, found: false, condition: null, note: '' }))];
        S().patch('counts', countId, { status: 'closed', closedBy: me.id, closedAt: TODAY_ISO, lines });
        audit('count.closed', `${c.number} · ${missing.length} missing`, 'assets');
        publish('assets.count.closed', { tenantId, count: { number: c.number, location: c.location, missing: missing.map(assetFact) } });
        toast(`${c.number} closed · ${missing.length} missing`);
        return { missing };
      },

      // ---- employee requests ----
      saveRequest(f) {
        const item = String(f.item || '').trim();
        if (!item || !['fixed', 'tool', 'subscription'].includes(f.kind)) return { error: 'incomplete' };
        const approvers = requestApprovers(state, me.id);
        if (!approvers.length) return { error: 'noApprover' };
        const r = { id: uid('rq'), number: md.takeCode('asset-request'), requester: me.id, kind: f.kind, category: f.category || null, item, reason: String(f.reason || '').trim(), neededBy: f.neededBy || null, status: 'pending', approvers, subscription: f.kind === 'subscription' ? f.subscription || null : null, fulfilled: null, createdAt: TODAY_ISO };
        S().put('requests', r);
        dispatch({ type: 'approval/add', approval: requestApproval(r, state) });
        approvers.forEach((to) => tell(to, { kind: 'request', title: `${me.name} asks for ${item}`, page: 'assets-requests', params: { request: r.id } }));
        audit('request.submitted', `${r.number} · ${item}`, 'assets');
        publish('assets.request.submitted', { tenantId, request: { id: r.id, number: r.number, requester: me.id, item } });
        toast(`${r.number} sent to ${approvers.map(userName).join(', ')}`);
        return { request: r };
      },
      cancelRequest(id) {
        const r = S().requests.find((x) => x.id === id);
        if (!r || !['pending', 'approved'].includes(r.status) || r.requester !== me.id) return;
        if (r.status === 'pending') dispatch({ type: 'approval/withdraw', id: reqApprovalId(r) });
        S().patch('requests', id, { status: 'cancelled' });
        toast(`${r.number} cancelled`);
      },
      /** An approved request is met with an asset from stock (handover) or a seat */
      fulfil(id, { assetId, subId }) {
        const r = S().requests.find((x) => x.id === id);
        if (!r || r.status !== 'approved') return { error: 'state' };
        let res;
        if (subId) res = this.assignSeat(subId, r.requester);
        else res = this.assign([assetId], { user: r.requester, note: `${r.number} · ${r.item}` });
        if (res?.error) return res;
        S().patch('requests', id, { status: 'fulfilled', fulfilled: { at: TODAY_ISO, by: me.id, asset: assetId || null, sub: subId || null, handover: res.handover?.number || null } });
        audit('request.fulfilled', `${r.number}`, 'assets');
        return res;
      },

      // ---- subscriptions ----
      saveSub(f, id) {
        const name = String(f.name || '').trim();
        const c = cat(f.category);
        if (!name || !c || c.kind !== 'subscription' || !f.renewal || !['monthly', 'yearly'].includes(f.cycle)) return { error: 'incomplete' };
        const old = id && sub(id);
        const seats = f.billing === 'per_seat' ? Math.max(1, Math.round(Number(f.seats) || 1)) : f.seats ? Math.max(1, Math.round(Number(f.seats))) : null;
        if (old && seats && seats < (old.assigned || []).length) return { error: 'seats' };
        const fields = {
          name, category: c.id, vendor: f.vendor || null, vendorName: String(f.vendorName || md.partnerById(f.vendor)?.name || '').trim(), plan: String(f.plan || '').trim(), cycle: f.cycle, billing: f.billing === 'per_seat' ? 'per_seat' : 'flat',
          price: round(num(f.price), cur), seats, autoRenew: !!f.autoRenew, notice: Math.max(0, Math.round(Number(f.notice) || (f.cycle === 'yearly' ? 30 : 7))), owner: f.owner || me.id, dept: f.dept || userDept(f.owner || me.id), url: String(f.url || '').trim(), notes: String(f.notes || '').trim(), po: String(f.po || '').trim(), bill: String(f.bill || '').trim(),
        };
        if (old) {
          S().patch('subs', id, { ...fields, renewal: f.renewal, history: [{ at: TODAY_ISO, by: me.id, action: 'edited', meta: '' }, ...(old.history || [])] });
          audit('subscription.updated', `${old.code} · ${name}`, 'assets');
          toast(`${old.code} saved`);
          return { sub: sub(id) };
        }
        const start = f.start || TODAY_ISO;
        const s = { id: uid('sb'), code: md.takeCode('asset-sub'), kind: 'subscription', ...fields, start, renewal: f.renewal, status: 'active', assigned: [], renewals: [], history: [{ at: TODAY_ISO, by: me.id, action: 'registered', meta: fields.bill || '' }] };
        // the first period is paid when it starts (today or earlier)
        if (f.paid !== false && start <= TODAY_ISO) s.renewals = [{ id: `${s.id}-r${start}`, date: start, from: start, to: f.renewal, amount: round(cycleCost(s), cur), seats: s.seats, auto: false, by: me.id }];
        S().put('subs', s);
        if (f.capitalize) S().capitalize(f.capitalize);
        audit('subscription.registered', `${s.code} · ${name}`, 'assets');
        publish('assets.subscription.registered', { tenantId, subscription: { id: s.id, code: s.code, name, cycle: s.cycle, cost: cycleCost(s) } });
        toast(`${s.code} registered`);
        return { sub: s };
      },
      assignSeat(id, user) {
        const s = sub(id);
        if (!s || !isLive(s) || !user) return { error: 'state' };
        if ((s.assigned || []).some((x) => x.user === user)) return { error: 'dup' };
        if (!seatsFree(s)) return { error: 'full' };
        S().patch('subs', id, { assigned: [...(s.assigned || []), { user, from: TODAY_ISO }], history: [{ at: TODAY_ISO, by: me.id, action: 'seatAssigned', meta: userName(user) }, ...(s.history || [])] });
        audit('subscription.seat.assigned', `${s.code} · ${userName(user)}`, 'assets');
        tell(user, { kind: 'seat', title: `You have a ${s.name} seat`, page: 'assets-subscription', params: { sub: id } });
        publish('assets.seat.assigned', { tenantId, subscription: { id, code: s.code, name: s.name }, user });
        toast(`${s.name}: seat for ${userName(user)}`);
        return {};
      },
      revokeSeat(id, user) {
        const s = sub(id);
        if (!s) return;
        S().patch('subs', id, { assigned: (s.assigned || []).filter((x) => x.user !== user), history: [{ at: TODAY_ISO, by: me.id, action: 'seatRevoked', meta: userName(user) }, ...(s.history || [])] });
        audit('subscription.seat.revoked', `${s.code} · ${userName(user)}`, 'assets');
        publish('assets.seat.revoked', { tenantId, subscription: { id, code: s.code, name: s.name }, user });
        toast(`${s.name}: seat taken back from ${userName(user)}`);
      },
      /** Renew now: one cycle from the renewal date (or from today when it already ended), at the price given */
      renew(id, { price, seats } = {}) {
        const s = sub(id);
        if (!s || s.status === 'cancelled') return { error: 'state' };
        const ended = s.status === 'expired';
        const from = ended ? TODAY_ISO : s.renewal;
        const p = price != null && price !== '' ? round(num(price), cur) : s.price;
        const st = seats != null && seats !== '' && s.billing === 'per_seat' ? Math.max((s.assigned || []).length, Math.round(Number(seats))) : s.seats;
        const next = { ...s, price: p, seats: st };
        const to = nextRenewal(next, from);
        const r = { id: `${s.id}-r${from}`, date: TODAY_ISO, from, to: to, amount: round(cycleCost(next), cur), seats: st, auto: false, by: me.id };
        if ((s.renewals || []).some((x) => x.id === r.id)) return { error: 'dup' };
        S().patch('subs', id, { price: p, seats: st, status: 'active', renewal: to, endedOn: null, renewals: [r, ...(s.renewals || [])], history: [{ at: TODAY_ISO, by: me.id, action: 'renewed', meta: `${from} → ${to}` }, ...(s.history || [])] });
        audit('subscription.renewed', `${s.code} · ${s.name} · ${cur} ${r.amount}`, 'assets');
        publish('assets.subscription.renewed', { tenantId, subscription: { id, code: s.code, name: s.name, cycle: s.cycle }, renewal: r });
        toast(`${s.name} renewed until ${to}`);
        return { renewal: r };
      },
      /** Cancel at the end of the paid period (seats stay until then), or take the cancellation back */
      cancelSub(id, on = true) {
        const s = sub(id);
        if (!s || !isLive(s)) return;
        S().patch('subs', id, { status: on ? 'cancel_pending' : 'active', history: [{ at: TODAY_ISO, by: me.id, action: on ? 'cancelled' : 'resumed', meta: on ? `ends ${s.renewal}` : '' }, ...(s.history || [])] });
        audit(on ? 'subscription.cancelled' : 'subscription.resumed', `${s.code} · ${s.name}`, 'assets');
        toast(on ? `${s.name} ends on ${s.renewal}` : `${s.name} will renew again`);
      },
      removeSub(id) {
        const s = sub(id);
        if (!s || (s.renewals || []).length) return { error: 'paid' };
        S().drop('subs', id);
        audit('subscription.deleted', `${s.code} · ${s.name}`, 'assets');
        toast(`${s.code} deleted`);
        return {};
      },

      // ---- period close ----
      /** Depreciation, tool allocation and subscription costs of one month, posted once, in order */
      postPeriod(period) {
        const last = posted();
        const want = last ? addMonths(last, 1) : period;
        if (period !== want || period > CURRENT_PERIOD) return { error: 'order', want };
        // a disposal dated in this month must be decided first (it stops depreciation in its month)
        const waiting = S().assets.find((a) => a.status === 'pending_disposal' && a.disposal?.status === 'pending' && periodOf(a.disposal.date) <= period);
        if (waiting) return { error: 'disposalPending', number: waiting.disposal.number };
        const selling = sellingWith(S().settings, state.erp.departments);
        const r = periodLines({ assets: S().assets, subs: S().subs, categories: S().categories, period, cur, selling });
        const run = { id: uid('run'), number: md.takeCode('asset-dep'), period, at: TODAY_ISO, by: me.id, ...r };
        S().addRun(run);
        audit('period.posted', `${run.number} · ${period} · ${cur} ${r.total}`, 'assets');
        publish('assets.period.posted', { tenantId, run: runFact(run) });
        toast(`${run.number}: ${period} posted`);
        return { run };
      },
      /** Take the latest close back (before Finance closes its books) */
      reopenPeriod() {
        const run = S().runs[0];
        if (!run) return { error: 'state' };
        // a disposal posted after this month used its book value: the month stays closed
        const after = S().assets.find((a) => a.disposal?.status === 'posted' && periodOf(a.disposal.date) > run.period);
        if (after) return { error: 'disposedAfter', number: after.disposal.number };
        S().dropRun(run.id);
        audit('period.reopened', `${run.number} · ${run.period}`, 'assets');
        publish('assets.period.reopened', { tenantId, run: runFact(run) });
        toast(`${run.period} reopened`);
        return {};
      },

      // ---- settings ----
      saveSettings(p) {
        const clean = { ...p };
        if ('threshold' in clean) clean.threshold = round(num(clean.threshold), cur);
        if ('locations' in clean) clean.locations = [...new Set(clean.locations.map((x) => String(x).trim()).filter(Boolean))];
        for (const k of ['warrantyDays', 'leaverDays', 'maintDays']) if (k in clean) clean[k] = Math.max(0, Math.round(Number(clean[k]) || 0));
        S().setSettings(clean);
        audit('assets.settings', Object.keys(clean).join(', '), 'assets');
        toast('Settings saved');
      },
      saveCategory(f, id) {
        const name = String(f.name || '').trim();
        const code = String(f.code || '').trim().toUpperCase();
        if (!name || !code || !['fixed', 'tool', 'subscription'].includes(f.kind)) return { error: 'incomplete' };
        if (S().categories.some((c) => c.id !== id && c.code === code)) return { error: 'dup' };
        const used = id && (S().assets.some((a) => a.category === id) || S().subs.some((s) => s.category === id));
        const old = id && cat(id);
        const c = { id: id || uid('cat'), name, code, kind: used ? old.kind : f.kind, account: String(f.account || '').trim() || (f.kind === 'fixed' ? '2118' : f.kind === 'tool' ? '242' : '242'), months: Math.max(1, Math.round(Number(f.months) || 1)) };
        S().put('categories', c);
        audit(old ? 'category.updated' : 'category.created', `${code} · ${name}`, 'assets');
        toast(old ? 'Category saved' : `Category ${code} added`);
        return { category: c };
      },
      removeCategory(id) {
        if (S().assets.some((a) => a.category === id) || S().subs.some((s) => s.category === id)) return { error: 'used' };
        S().drop('categories', id);
        toast('Category deleted');
        return {};
      },
    };
  }, [useS, md, audit, me, toast, tenantId, notes, dispatch, state, cur]);
}

/** Assets a count at a location expects to find */
export const countScope = (assets, c) => assets.filter((a) => a.location === c.location && !['disposed'].includes(a.status) && (c.status === 'open' ? a.status !== 'lost' : true));

/** People leaving (suspended, or contract ending soon) who still hold assets or seats the person can see */
export function useLeavers() {
  const { state } = usePlatform();
  const assets = useAssets();
  const subs = useSubs();
  const contracts = useAssetsStore((s) => s.ext.contracts);
  const days = useAssetsStore((s) => s.settings.leaverDays || 30);
  return useMemo(() => {
    const leaving = leaversOf(state.erp.users, contracts, days);
    return Object.values(leaving)
      .map((l) => ({ ...l, assets: assets.filter((a) => a.holder === l.user && HELD(a)), seats: subs.filter((s) => isLive(s) && (s.assigned || []).some((x) => x.user === l.user)) }))
      .filter((l) => l.assets.length || l.seats.length)
      .sort((a, b) => (a.reason === b.reason ? String(a.date).localeCompare(String(b.date)) : a.reason === 'suspended' ? -1 : 1));
  }, [state.erp.users, contracts, days, assets, subs]);
}
