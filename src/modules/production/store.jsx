// Production store: one zustand store per organization, persisted as vvs-production-v1:<tenant>.
// Items, bills of material (versions), routings and work centres, demand lines, the MRP result and production orders
// with material issues, operation confirmations and downtime. Nothing here imports another module; finished goods and
// purchase proposals leave through events (production.mo.completed, production.pr.proposed).
import { useEffect, useMemo } from 'react';
import { demoNow } from '../../platform/clock';
import { publish, useEvent } from '../../platform/events';
import { TODAY_ISO } from '../../platform/format';
import { useStore as usePlatform, useUi } from '../../platform/store';
import { createModStore } from '../../ui/modkit';
import { nextNumber, uid } from '../../ui/kitlib.js';
import { MO_FLOW, activeBom, demandsFromOrders, explodeBom, shortages, standardCost } from './logic';
import { seedProduction } from './data/seed';

export const prod = createModStore('production', seedProduction);
export const ProductionProvider = prod.Provider;
export const useProd = prod.useMod;

export const MO_STATUS = {
  planned: ['production.status.planned', 'grey'],
  released: ['production.status.released', 'blue'],
  in_progress: ['production.status.in_progress', 'amber'],
  done: ['production.status.done', 'green'],
  cancelled: ['production.status.cancelled', 'red'],
};
export const BOM_STATUS = { draft: ['production.bomStatus.draft', 'grey'], active: ['production.bomStatus.active', 'green'], obsolete: ['production.bomStatus.obsolete', 'grey'] };
export const KIND = { fg: 'production.kind.fg', sfg: 'production.kind.sfg', rm: 'production.kind.rm' };

/** Item rows with their rolled-up standard cost and active BOM */
export function useItemRows() {
  const items = useProd((s) => s.items);
  const boms = useProd((s) => s.boms);
  const routings = useProd((s) => s.routings);
  const workCenters = useProd((s) => s.workCenters);
  return useMemo(
    () =>
      items.map((i) => {
        let cost = { material: 0, labour: 0, total: Number(i.stdCost) || 0 };
        try {
          cost = standardCost({ items, boms, routings, workCenters }, i.id);
        } catch {
          /* a BOM loop is reported on the BOM screen */
        }
        return { ...i, bom: activeBom(boms, i.id), cost };
      }),
    [items, boms, routings, workCenters],
  );
}

export function useProdActions() {
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  const { toast } = useUi();
  const store = prod.useStoreApi();
  const api = useMemo(
    () => ({
      getState: () => store.getState(),
      upsert: (...a) => store.getState().upsert(...a),
      patch: (...a) => store.getState().patch(...a),
      remove: (...a) => store.getState().remove(...a),
      put: (p) => store.getState().put(p),
    }),
    [store],
  );
  return useMemo(() => {
    const self = {};
    const withState = (fn) => api.put((st) => fn(st));
    Object.assign(self, {
      saveItem: (x) => api.upsert('items', { ...x, id: x.id || uid('i-') }),
      saveBom: (b) => api.upsert('boms', { ...b, id: b.id || uid('b-') }),
      /** make `bomId` the one active version of its item */
      activateBom: (bomId) =>
        withState((st) => {
          const target = st.boms.find((b) => b.id === bomId);
          return { boms: st.boms.map((b) => (b.item === target.item ? { ...b, status: b.id === bomId ? 'active' : b.status === 'active' ? 'obsolete' : b.status } : b)) };
        }),
      saveEcn: (x) => api.upsert('ecns', { ...x, id: x.id || uid('e'), number: x.number || nextNumber(st0(api).ecns, 'ECN-') }),
      decideEcn: (id, status) => {
        const ecn = st0(api).ecns.find((e) => e.id === id);
        api.patch('ecns', id, { status });
        if (status === 'approved' && ecn) {
          const next = st0(api).boms.find((b) => b.item === ecn.item && b.version === ecn.toVersion);
          if (next) self.activateBom(next.id);
        }
      },
      saveWorkCenter: (x) => api.upsert('workCenters', { ...x, id: x.id || uid('wc-') }),
      saveRouting: (r) => api.upsert('routings', { ...r, id: r.id || uid('r-') }),
      saveDemand: (x) => api.upsert('demands', { ...x, id: x.id || uid('dm') }),
      removeDemand: (id) => api.remove('demands', id),
      /** orders from the MRP result; purchase proposals leave as events */
      commitPlan: (planned) => {
        let made = 0;
        let pr = 0;
        const orders = [...st0(api).orders];
        for (const p of planned) {
          if (p.type === 'MO') {
            const routing = st0(api).routings.find((r) => r.item === p.item);
            const number = nextNumber(orders, 'MO-');
            orders.unshift({ id: uid('mo'), number, item: p.item, qty: p.qty, due: p.due, start: p.start, status: 'planned', good: 0, scrap: 0, issued: [], note: 'MRP', ops: (routing?.ops || []).map((o) => ({ seq: o.seq, wc: o.wc, name: o.name, planMin: o.setup + o.run * p.qty, actualMin: 0, shiftMin: 0, downMin: 0, produced: 0, good: 0, status: 'todo' })) });
            made++;
          } else {
            const it = st0(api).items.find((i) => i.id === p.item);
            publish('production.pr.proposed', { tenantId, sku: it?.sku, name: it?.name, qty: p.qty, needBy: p.start });
            pr++;
          }
        }
        api.put({ orders, plans: [{ id: uid('pl'), at: demoNow(), orders: made, requests: pr }, ...(st0(api).plans || [])].slice(0, 20) });
        toast(`${made} MO · ${pr} PR`);
        return { made, pr };
      },
      saveOrder: (o) => {
        const routing = st0(api).routings.find((r) => r.item === o.item);
        const number = nextNumber(st0(api).orders, 'MO-');
        const row = { id: uid('mo'), number, status: 'planned', good: 0, scrap: 0, issued: [], note: '', start: TODAY_ISO, ...o, ops: (routing?.ops || []).map((x) => ({ seq: x.seq, wc: x.wc, name: x.name, planMin: x.setup + x.run * o.qty, actualMin: 0, shiftMin: 0, downMin: 0, produced: 0, good: 0, status: 'todo' })) };
        api.upsert('orders', row);
        return row;
      },
      move: (id, to) => {
        const o = st0(api).orders.find((x) => x.id === id);
        if (!o || (!MO_FLOW[o.status]?.includes(to) && !(to === 'cancelled' && o.status === 'planned'))) return false;
        api.patch('orders', id, { status: to });
        return true;
      },
      /** take the standard quantity of every material out of stock; the unit cost is the item's standard cost */
      issueMaterials: (id) => {
        const st = st0(api);
        const o = st.orders.find((x) => x.id === id);
        if (!o) return { ok: false };
        const short = shortages(st.boms, st.items, o.item, o.qty);
        if (short.length) return { ok: false, short };
        const lines = explodeBom(st.boms, o.item, o.qty, { deep: false });
        const issued = lines.map((l) => ({ item: l.item, qty: l.qty, cost: st.items.find((i) => i.id === l.item)?.stdCost || 0 }));
        api.put({ items: st.items.map((i) => (lines.some((l) => l.item === i.id) ? { ...i, onHand: Math.round((i.onHand - lines.find((l) => l.item === i.id).qty) * 1e4) / 1e4 } : i)), orders: st.orders.map((x) => (x.id === id ? { ...x, issued: [...(x.issued || []), ...issued] } : x)) });
        return { ok: true };
      },
      reportOp: (orderId, seq, r) => {
        const st = st0(api);
        api.put({
          orders: st.orders.map((o) => {
            if (o.id !== orderId) return o;
            const ops = o.ops.map((x) => (x.seq === seq ? { ...x, actualMin: x.actualMin + (Number(r.runMin) || 0), shiftMin: x.shiftMin + (Number(r.shiftMin) || 0), downMin: x.downMin + (Number(r.downMin) || 0), produced: x.produced + (Number(r.produced) || 0), good: x.good + (Number(r.good) || 0), status: r.finish === true || r.finish === 'true' ? 'done' : 'running' } : x));
            return { ...o, ops, status: o.status === 'released' ? 'in_progress' : o.status };
          }),
          downtime: r.downMin > 0 ? [{ id: uid('dt'), wc: r.wc, date: TODAY_ISO, min: Number(r.downMin), reason: r.reason || '—' }, ...st.downtime] : st.downtime,
        });
      },
      logDowntime: (d) => api.upsert('downtime', { ...d, id: d.id || uid('dt'), date: d.date || TODAY_ISO }),
      complete: (id, good, scrap) => {
        const st = st0(api);
        const o = st.orders.find((x) => x.id === id);
        if (!o) return;
        api.put({
          orders: st.orders.map((x) => (x.id === id ? { ...x, status: 'done', good: Number(good), scrap: Number(scrap) || 0 } : x)),
          items: st.items.map((i) => (i.id === o.item ? { ...i, onHand: i.onHand + Number(good) } : i)),
        });
        const it = st.items.find((i) => i.id === o.item);
        publish('production.mo.completed', { tenantId, sku: it?.sku, name: it?.name, qty: Number(good), number: o.number });
      },
    });
    return self;
  }, [api, tenantId, toast]); // eslint-disable-line react-hooks/exhaustive-deps
}
const st0 = (api) => api.getState();

/** Background: confirmed sales orders become demand lines for the MRP (and leave again when the order does) */
export function ProductionService() {
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  const useS = prod.storeFor(tenantId);
  useEvent('sales.orders.snapshot', (e) => {
    if (e.payload?.tenantId !== tenantId) return;
    const s = useS.getState();
    if (!s.items.length) return;
    const fresh = demandsFromOrders(e.payload.orders || [], s.items, TODAY_ISO);
    const keep = s.demands.filter((d) => !String(d.id).startsWith('so-'));
    const same = JSON.stringify(s.demands.filter((d) => String(d.id).startsWith('so-'))) === JSON.stringify(fresh);
    if (!same) s.put({ demands: [...keep, ...fresh] });
  });
  useEvent('platform.reset', () => useS.getState().reset());
  useEffect(() => {
    publish('sales.orders.request', { tenantId });
  }, [tenantId]);
  return null;
}
