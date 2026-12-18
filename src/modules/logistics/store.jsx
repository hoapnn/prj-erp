// Logistics store (vvs-logistics-v1:<tenant>): WMS (items with ABC class, bins, lots with expiry, moves, cycle counts) and
// TMS (shipments, vehicles, trips with proof of delivery).
import { useMemo } from 'react';
import { demoNow } from '../../platform/clock';
import { publish, useEvent } from '../../platform/events';
import { TODAY_ISO } from '../../platform/format';
import { useStore as usePlatform } from '../../platform/store';
import { createModStore } from '../../ui/modkit';
import { nextNumber, uid } from '../../ui/kitlib.js';
import { allocate, countVariance, loadPlan, route } from './logic';
import { seedLogistics } from './data/seed';

export const lg = createModStore('logistics', seedLogistics);
export const LogisticsProvider = lg.Provider;
export const useLg = lg.useMod;

export const SH_STATUS = { planned: ['logistics.sh.planned', 'amber'], loaded: ['logistics.sh.loaded', 'blue'], on_route: ['logistics.sh.on_route', 'violet'], delivered: ['logistics.sh.delivered', 'green'], failed: ['logistics.sh.failed', 'red'] };
export const STOCK_STATUS = { ok: ['logistics.stock.ok', 'green'], quarantine: ['logistics.stock.quarantine', 'amber'], blocked: ['logistics.stock.blocked', 'red'] };
export const nowIso = () => `${TODAY_ISO}T${new Date(demoNow()).toTimeString().slice(0, 5)}`;

export function useLgActions() {
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  const store = lg.useStoreApi();
  return useMemo(() => {
    const st = () => store.getState();
    const move = (m) => st().put({ moves: [...st().moves, { id: uid('m'), at: TODAY_ISO, ...m }] });
    return {
      setRule: (rule) => st().put({ settings: { ...st().settings, rule } }),
      saveItem: (i) => st().upsert('items', i),
      /** goods in: a new lot in a bin (the putaway suggestion fills `loc`) */
      receive: ({ sku, lot, qty, expiry, loc, status = 'ok', party = 'Supplier' }) => {
        st().upsert('stock', { id: uid('s'), sku, lot, loc, qty: Number(qty), expiry: expiry || null, receivedOn: TODAY_ISO, status });
        move({ type: 'receipt', lot, sku, qty: Number(qty), ref: `GRN-${lot}`, party });
      },
      setStatus: (id, status) => st().patch('stock', id, { status }),
      /** pick a sales order by the allocation rule; a shortage keeps the order on backorder and moves nothing */
      pick: (orderId) => {
        const s = st();
        const o = s.orders.find((x) => x.id === orderId);
        const plans = o.lines.map((l) => ({ l, ...allocate({ stock: s.stock, sku: l.sku, qty: l.qty, rule: s.settings.rule, today: TODAY_ISO }) }));
        const short = plans.filter((p) => p.short > 0);
        if (short.length) { s.patch('orders', orderId, { status: 'backorder', short: short.map((p) => ({ sku: p.l.sku, qty: p.short })) }); return { short }; }
        const taken = new Map();
        for (const p of plans) for (const k of p.picks) taken.set(k.stockId, (taken.get(k.stockId) || 0) + k.qty);
        const number = nextNumber(s.shipments, 'SH-');
        s.put({ stock: s.stock.map((x) => (taken.has(x.id) ? { ...x, qty: x.qty - taken.get(x.id) } : x)) });
        for (const p of plans) for (const k of p.picks) move({ type: 'ship', lot: k.lot, sku: p.l.sku, qty: k.qty, ref: number, party: o.customer });
        const kg = plans.reduce((n, p) => n + p.l.qty * (s.items.find((i) => i.sku === p.l.sku)?.kg || 1), 0);
        const m3 = plans.reduce((n, p) => n + p.l.qty * (s.items.find((i) => i.sku === p.l.sku)?.m3 || 0.005), 0);
        s.upsert('shipments', { id: uid('sh'), number, customer: o.customer, geo: o.geo, kg: Math.round(kg), m3: Math.round(m3 * 100) / 100, status: 'planned', trip: null, complete: true, pod: null, deliveredAt: null, promised: `${TODAY_ISO}T17:00`, order: o.number });
        s.patch('orders', orderId, { status: 'picked', shipment: number, short: [] });
        publish('logistics.goods.issued', { tenantId, order: o.number, shipment: number });
        return { shipment: number };
      },
      /** cycle count of one bin line: small gaps post at once, big ones wait for a manager */
      count: (stockId, counted) => {
        const s = st();
        const row = s.stock.find((x) => x.id === stockId);
        const item = s.items.find((i) => i.sku === row.sku);
        const v = countVariance({ system: row.qty, counted: Number(counted), cost: item.cost, limit: s.settings.countLimit });
        const rec = { id: uid('cn'), stockId, sku: row.sku, lot: row.lot, loc: row.loc, system: row.qty, counted: Number(counted), ...v, at: TODAY_ISO, status: v.diff === 0 ? 'posted' : v.needsApproval ? 'review' : 'posted' };
        s.put({ counts: [rec, ...s.counts], lastCounted: { ...s.lastCounted, [row.sku]: TODAY_ISO } });
        if (rec.status === 'posted' && v.diff !== 0) { s.patch('stock', stockId, { qty: rec.counted }); move({ type: 'adjust', lot: row.lot, sku: row.sku, qty: v.diff, ref: 'COUNT' }); }
        return rec;
      },
      approveCount: (id) => {
        const s = st();
        const c = s.counts.find((x) => x.id === id);
        s.patch('stock', c.stockId, { qty: c.counted });
        s.patch('counts', id, { status: 'posted' });
        move({ type: 'adjust', lot: c.lot, sku: c.sku, qty: c.diff, ref: 'COUNT' });
      },
      /** load the planned shipments onto the vehicles (heaviest first) and order each trip's stops */
      planTrips: () => {
        const s = st();
        const planned = s.shipments.filter((x) => x.status === 'planned');
        const { loads, left } = loadPlan(planned, s.vehicles.filter((v) => !s.trips.some((t) => t.vehicle === v.id && t.status !== 'done')));
        for (const l of loads) {
          const r = route(s.depot, l.shipments);
          const id = uid('tr');
          s.upsert('trips', { id, number: nextNumber(st().trips, 'TR-'), vehicle: l.vehicle.id, shipments: r.stops.map((x) => x.id), km: r.km, kg: l.kg, status: 'planned' });
          st().put({ shipments: st().shipments.map((x) => (r.stops.some((y) => y.id === x.id) ? { ...x, status: 'loaded', trip: id } : x)) });
        }
        return { trips: loads.length, left: left.length };
      },
      dispatch: (tripId) => {
        const s = st();
        const t = s.trips.find((x) => x.id === tripId);
        s.put({ trips: s.trips.map((x) => (x.id === tripId ? { ...x, status: 'on_route' } : x)), shipments: s.shipments.map((x) => (t.shipments.includes(x.id) ? { ...x, status: 'on_route' } : x)) });
      },
      /** e-POD: who received it, when, whether complete; a trip ends when all its stops are closed */
      deliver: (shipmentId, { receivedBy, complete = true, failed = false }) => {
        const s = st();
        const sh = s.shipments.find((x) => x.id === shipmentId);
        const at = nowIso();
        s.put({ shipments: s.shipments.map((x) => (x.id === shipmentId ? { ...x, status: failed ? 'failed' : 'delivered', deliveredAt: at, complete, pod: failed ? null : { by: receivedBy, at } } : x)) });
        const left = st().shipments.filter((x) => x.trip === sh.trip && !['delivered', 'failed'].includes(x.status));
        if (!left.length) st().patch('trips', sh.trip, { status: 'done' });
        if (!failed) publish('logistics.shipment.delivered', { tenantId, shipment: sh.number, order: sh.order, customer: sh.customer, complete });
      },
    };
  }, [store, tenantId]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Background: what Quality decides about a lot number holds the same lot here (quarantine on arrival, blocked when rejected) */
export function LogisticsService() {
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  const useS = lg.storeFor(tenantId);
  const setLot = (lot, status) => { const s = useS.getState(); if (s.stock.some((x) => x.lot === lot)) s.put({ stock: s.stock.map((x) => (x.lot === lot ? { ...x, status } : x)) }); };
  useEvent('quality.lot.quarantined', (e) => e.payload?.tenantId === tenantId && setLot(e.payload.lot, 'quarantine'));
  useEvent('quality.inspection.done', (e) => e.payload?.tenantId === tenantId && setLot(e.payload.lot, e.payload.result === 'accepted' ? 'ok' : 'blocked'));
  useEvent('platform.reset', () => useS.getState().reset());
  return null;
}
