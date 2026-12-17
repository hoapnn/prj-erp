// Warehouse and transport rules (pure, unit tested): ABC classes, putaway, FEFO / FIFO allocation, wave picking, cycle
// counts, lot traceability, load planning and route order.
import { addDays } from '../../platform/format';

/** great-circle distance in km */
export function km(a, b) {
  const r = (x) => (x * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(h)) * 10) / 10;
}

/** A = the items that make 80% of annual value, B = next 15%, C = the rest */
export function abcClasses(items) {
  const rows = items.map((i) => ({ sku: i.sku, v: i.annualValue || 0 })).sort((a, b) => b.v - a.v);
  const total = rows.reduce((s, r) => s + r.v, 0) || 1;
  let run = 0;
  const out = {};
  for (const r of rows) {
    out[r.sku] = run / total < 0.8 ? 'A' : run / total < 0.95 ? 'B' : 'C';
    run += r.v;
  }
  return out;
}

/** Bins in the item's own zone with room, the bin that already holds the same lot first, then the emptiest */
export function putaway({ item, lot, qty, locations, stock }) {
  const used = (loc) => stock.filter((s) => s.loc === loc).reduce((n, s) => n + s.qty, 0);
  return locations
    .filter((l) => l.zone === item.abc && l.capacity - used(l.id) >= qty)
    .map((l) => ({ loc: l, free: l.capacity - used(l.id), same: stock.some((s) => s.loc === l.id && s.sku === item.sku && s.lot === lot) }))
    .sort((a, b) => Number(b.same) - Number(a.same) || b.free - a.free || a.loc.code.localeCompare(b.loc.code));
}

/**
 * Take `qty` from lots in FEFO (earliest expiry) or FIFO (earliest receipt) order. Expired lots and lots in quarantine are
 * never picked. Returns the allocations and what could not be covered.
 */
export function allocate({ stock, sku, qty, rule = 'fefo', today }) {
  const ok = stock.filter((s) => s.sku === sku && s.qty > 0 && s.status === 'ok' && (!s.expiry || s.expiry >= today));
  ok.sort((a, b) => (rule === 'fifo' ? a.receivedOn.localeCompare(b.receivedOn) : (a.expiry || '9999').localeCompare(b.expiry || '9999') || a.receivedOn.localeCompare(b.receivedOn)));
  let need = qty;
  const picks = [];
  for (const s of ok) {
    if (need <= 0) break;
    const take = Math.min(s.qty, need);
    picks.push({ stockId: s.id, lot: s.lot, loc: s.loc, qty: take });
    need -= take;
  }
  return { picks, short: Math.max(0, need) };
}

/** Wave: one pick list for several orders, summed by item and ordered by bin so the walk is short */
export function wave(orders, locOf) {
  const by = {};
  for (const o of orders) for (const l of o.lines) by[l.sku] = (by[l.sku] || 0) + l.qty;
  return Object.entries(by).map(([sku, qty]) => ({ sku, qty, loc: locOf(sku) || '' })).sort((a, b) => a.loc.localeCompare(b.loc));
}

/** Cycle count schedule: A every 30 days, B 90, C 180 unless set otherwise */
export const FREQ = { A: 30, B: 90, C: 180 };
export function countDue({ items, lastCounted, today, freq = FREQ }) {
  return items.filter((i) => addDays(lastCounted[i.sku] || '2000-01-01', freq[i.abc] || 180) <= today).sort((a, b) => a.abc.localeCompare(b.abc));
}

/** difference counted − system; a gap worth more than `limit` needs a manager before it is posted */
export function countVariance({ system, counted, cost, limit }) {
  const diff = counted - system;
  const value = Math.abs(diff) * cost;
  return { diff, value, pct: system ? Math.round((diff / system) * 1000) / 10 : 0, needsApproval: value > limit };
}

/** Where a lot came from (receipts) and where it went (issues, shipments) */
export function trace(lot, moves) {
  const mine = moves.filter((m) => m.lot === lot);
  return { backward: mine.filter((m) => m.type === 'receipt'), forward: mine.filter((m) => m.type === 'ship' || m.type === 'issue'), qtyIn: mine.filter((m) => m.type === 'receipt').reduce((s, m) => s + m.qty, 0), qtyOut: mine.filter((m) => m.type !== 'receipt').reduce((s, m) => s + m.qty, 0) };
}

/** First-fit decreasing by weight (then volume). Returns one load per vehicle and the shipments that fit nowhere. */
export function loadPlan(shipments, vehicles) {
  const loads = vehicles.map((v) => ({ vehicle: v, shipments: [], kg: 0, m3: 0 }));
  const left = [];
  for (const s of [...shipments].sort((a, b) => b.kg - a.kg)) {
    const l = loads.find((x) => x.kg + s.kg <= x.vehicle.maxKg && x.m3 + s.m3 <= x.vehicle.maxM3);
    if (l) { l.shipments.push(s); l.kg += s.kg; l.m3 = Math.round((l.m3 + s.m3) * 100) / 100; } else left.push(s);
  }
  return { loads: loads.filter((l) => l.shipments.length), left };
}

/** Nearest-neighbour stop order from the depot, with the total distance */
export function route(depot, stops) {
  const todo = [...stops];
  const out = [];
  let at = depot;
  let dist = 0;
  while (todo.length) {
    todo.sort((a, b) => km(at, a.geo) - km(at, b.geo));
    const n = todo.shift();
    dist += km(at, n.geo);
    out.push(n);
    at = n.geo;
  }
  return { stops: out, km: Math.round((dist + km(at, depot)) * 10) / 10 };
}

/** share of delivered shipments that arrived on time and complete */
export function otif(shipments) {
  const d = shipments.filter((s) => s.status === 'delivered');
  return d.length ? Math.round((d.filter((s) => s.deliveredAt <= s.promised && s.complete !== false).length / d.length) * 100) : null;
}
