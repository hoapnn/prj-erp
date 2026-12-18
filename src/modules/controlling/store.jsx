// Controlling store (vvs-controlling-v1:<tenant>): cost centres, annual budgets by category, postings (actual and
// commitment), allocation pools, profitability rows and product costing inputs. A posting that breaks its budget needs
// an explicit override with a reason, and billable service visits flow into CO-PA as revenue.
import { useMemo } from 'react';
import { publish, useEvent } from '../../platform/events';
import { TODAY_ISO } from '../../platform/format';
import { useStore as usePlatform } from '../../platform/store';
import { createModStore } from '../../ui/modkit';
import { nextNumber, uid } from '../../ui/kitlib.js';
import { allocate, budgetCheck } from './logic';
import { seedControlling } from './data/seed';

export const co = createModStore('controlling', seedControlling);
export const ControllingProvider = co.Provider;
export const useCo = co.useMod;
export const CATEGORIES = ['materials', 'payroll', 'travel', 'marketing', 'utilities'];

/** actual and committed so far, and the annual budget, for one centre and category */
export function position(s, centre, category) {
  const mine = s.postings.filter((p) => p.centre === centre && p.category === category && p.date.startsWith(s.settings.year));
  return { budget: s.budgets.filter((b) => b.centre === centre && b.category === category && b.year === s.settings.year).reduce((n, b) => n + b.amount, 0), actual: mine.filter((p) => p.kind === 'actual').reduce((n, p) => n + p.amount, 0), committed: mine.filter((p) => p.kind === 'commitment').reduce((n, p) => n + p.amount, 0) };
}

export function useCoActions() {
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  const store = co.useStoreApi();
  return useMemo(() => {
    const st = () => store.getState();
    const self = {
      check: (centre, category, request) => { const s = st(); const p = position(s, centre, category); return budgetCheck({ ...p, request: Number(request) || 0, warnAt: s.settings.warnAt, tolerance: s.settings.tolerance }); },
      /** post a cost; a blocked posting needs `override` (a reason), which is kept on the line */
      post: ({ centre, category, amount, kind = 'actual', text, override }) => {
        const c = self.check(centre, category, amount);
        if (c.status === 'block' && !override) return { ok: false, check: c };
        const row = { id: uid('p'), date: TODAY_ISO, centre, category, amount: Number(amount), kind, ref: nextNumber(st().postings, 'JE-', 'ref'), text: text || '', override: c.status === 'block' ? override : undefined };
        st().upsert('postings', row);
        if (c.status === 'block') publish('controlling.budget.overridden', { tenantId, centre, category, amount: Number(amount), reason: override });
        return { ok: true, check: c, row };
      },
      saveBudget: (b) => st().upsert('budgets', { ...b, id: b.id || uid('b'), year: st().settings.year, amount: Number(b.amount) || 0 }),
      /** allocate a pool to its receivers by driver, as one posting each (idempotent per pool and year) */
      runAllocation: (poolId) => {
        const s = st();
        const pool = s.pools.find((x) => x.id === poolId);
        if (s.allocations.some((a) => a.pool === poolId && a.year === s.settings.year)) return null;
        const drivers = Object.fromEntries(pool.receivers.map((id) => [id, s.centres.find((c) => c.id === id)?.[pool.driver] || 0]));
        const shares = allocate(pool.amount, drivers);
        for (const [centre, amount] of Object.entries(shares)) st().upsert('postings', { id: uid('p'), date: TODAY_ISO, centre, category: 'utilities', amount, kind: 'actual', ref: nextNumber(st().postings, 'JE-', 'ref'), text: `Allocation: ${pool.name}` });
        st().upsert('allocations', { id: uid('al'), pool: poolId, year: s.settings.year, shares });
        return shares;
      },
      saveRates: (rates) => st().put({ rates: { labour: Number(rates.labour), machine: Number(rates.machine), overheadPct: Number(rates.overheadPct) } }),
      saveProduct: (p) => st().upsert('products', { ...p, id: p.id || uid('pr') }),
    };
    return self;
  }, [store, tenantId]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Background: a billable service visit is revenue in profitability analysis (Service product, region South) */
export function ControllingService() {
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  const useS = co.storeFor(tenantId);
  useEvent('service.visit.billable', (e) => {
    if (e.payload?.tenantId !== tenantId) return;
    const s = useS.getState();
    if (s.profit.some((x) => x.ref === e.payload.ticket)) return;
    s.upsert('profit', { id: uid('pf'), ref: e.payload.ticket, product: 'Service', region: 'South', revenue: e.payload.net, cogs: Math.round(e.payload.net * 0.55) });
  });
  // Purchasing submitted a purchase order: check it against the Production / materials budget, book it as a commitment
  // when it fits, and answer with the position (controlling.budget.checked)
  useEvent('procurement.budget.request', (e) => {
    const x = e.payload;
    if (x.tenantId !== tenantId) return;
    const s = useS.getState();
    const centre = s.centres.find((c) => c.id === 'cc-prod') || s.centres[0];
    if (!centre || s.postings.some((p) => p.ref === x.po)) return;
    const vnd = x.currency === 'VND' ? x.amount : Math.round(x.amount * ((x.fx || {})[x.currency] || 1));
    const p = position(s, centre.id, 'materials');
    const c = budgetCheck({ ...p, request: vnd, warnAt: s.settings.warnAt, tolerance: s.settings.tolerance });
    if (c.status !== 'block') s.upsert('postings', { id: uid('p'), date: TODAY_ISO, centre: centre.id, category: 'materials', amount: vnd, kind: 'commitment', ref: x.po, text: `Purchase order ${x.po} · ${x.vendor}` });
    publish('controlling.budget.checked', { tenantId, po: x.po, centre: centre.name, status: c.status, use: c.use });
  });
  useEvent('platform.reset', () => useS.getState().reset());
  return null;
}
