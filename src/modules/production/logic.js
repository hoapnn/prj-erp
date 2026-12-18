// Production rules, pure (no React, no storage): BOM explosion, MRP, capacity (CRP), OEE, cost roll-up and variances.
import { addDays } from '../../platform/format';
import { round, sum } from '../../ui/kitlib.js';

/** Active BOM of an item (the highest active version) */
export const activeBom = (boms, item) => boms.filter((b) => b.item === item && b.status === 'active').sort((a, b) => (b.version || 0) - (a.version || 0))[0] || null;

/**
 * Multi-level explosion: what must be issued to make `qty` of `item`.
 * Each line needs qty × per × (1 + scrap%). Semi-finished lines are expanded when `deep`; their own BOM is used.
 * Returns [{ item, qty, level, parent }] in plan order; throws on a loop.
 */
export function explodeBom(boms, item, qty, { deep = true } = {}) {
  const out = [];
  const walk = (it, q, level, trail) => {
    const bom = activeBom(boms, it);
    if (!bom) return;
    for (const l of bom.lines) {
      if (trail.includes(l.item)) throw new Error(`BOM loop at ${l.item}`);
      const need = round(q * l.qty * (1 + (Number(l.scrap) || 0) / 100), 4);
      out.push({ item: l.item, qty: need, level, parent: it });
      if (deep) walk(l.item, need, level + 1, [...trail, it]);
    }
  };
  walk(item, qty, 1, [item]);
  return out;
}

/** Low-level code: 0 for finished goods, deeper for components. Needed so MRP nets parents before children. */
export function lowLevelCodes(items, boms) {
  const code = Object.fromEntries(items.map((i) => [i.id, 0]));
  const relax = (id, lvl, seen) => {
    if (seen.includes(id)) throw new Error(`BOM loop at ${id}`);
    code[id] = Math.max(code[id] ?? 0, lvl);
    const b = activeBom(boms, id);
    for (const l of b?.lines || []) relax(l.item, lvl + 1, [...seen, id]);
  };
  for (const i of items) relax(i.id, code[i.id] || 0, []);
  return code;
}

/** Round an order quantity up to the lot size / minimum (lot-for-lot when none) */
export const lotSize = (net, item) => {
  if (net <= 0) return 0;
  const lot = Number(item.lot) || 0;
  const min = Number(item.minQty) || 0;
  let q = Math.max(net, min);
  if (lot > 0) q = Math.ceil(q / lot) * lot;
  return item.decimal ? round(q, 3) : Math.ceil(q - 1e-9);
};

/**
 * MRP. demands: [{ item, qty, due, source }] (sales orders and forecast). Net requirement per item
 *   net = gross − (on hand + on order − safety stock)
 * Components receive the gross demand of their parents' planned orders. Make items get a planned MO, buy items a PR;
 * the start date is the due date minus the lead time. Items are netted in low-level order.
 */
export function runMrp({ items, boms, demands, today }) {
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  const llc = lowLevelCodes(items, boms);
  const gross = {}; // item → [{ qty, due, source }]
  for (const d of demands) (gross[d.item] ||= []).push({ qty: Number(d.qty) || 0, due: d.due, source: d.source || 'SO' });
  const planned = [];
  const lines = [];
  for (const it of [...items].sort((a, b) => llc[a.id] - llc[b.id])) {
    const g = gross[it.id] || [];
    const total = sum(g, (x) => x.qty);
    if (!total) continue;
    const avail = (Number(it.onHand) || 0) + (Number(it.onOrder) || 0) - (Number(it.safety) || 0);
    const net = Math.max(0, total - avail);
    const qty = lotSize(net, it);
    const due = g.map((x) => x.due).sort()[0] || today;
    const start = addDays(due, -(Number(it.lead) || 0));
    lines.push({ item: it.id, gross: total, onHand: it.onHand || 0, onOrder: it.onOrder || 0, safety: it.safety || 0, net, planned: qty, due, start, late: start < today });
    if (qty <= 0) continue;
    const make = it.kind !== 'rm';
    planned.push({ item: it.id, qty, due, start, type: make ? 'MO' : 'PR', late: start < today });
    if (make) for (const c of explodeBom(boms, it.id, qty, { deep: false })) (gross[c.item] ||= []).push({ qty: c.qty, due: start, source: `MRP ${it.sku}` });
  }
  return { lines, planned };
}

/** Capacity requirements: minutes per work centre against its capacity over `days` (CRP). */
export function capacityLoad({ routings, workCenters, orders, days = 7 }) {
  const load = Object.fromEntries(workCenters.map((w) => [w.id, 0]));
  for (const o of orders) {
    const r = routings.find((x) => x.item === o.item);
    for (const op of r?.ops || []) if (op.wc in load) load[op.wc] += (Number(op.setup) || 0) + (Number(op.run) || 0) * (Number(o.qty) || 0);
  }
  return workCenters.map((w) => {
    const cap = (Number(w.minPerDay) || 0) * days;
    const mins = round(load[w.id], 1);
    return { wc: w.id, load: mins, capacity: cap, util: cap ? round((mins / cap) * 100, 1) : 0, over: mins > cap };
  });
}

/** OEE = availability × performance × quality (all 0..1) */
export function oee({ plannedMin, downMin = 0, idealCycleMin, produced, good }) {
  const run = Math.max(0, (Number(plannedMin) || 0) - (Number(downMin) || 0));
  const a = plannedMin > 0 ? run / plannedMin : 0;
  const p = run > 0 ? Math.min(1, ((Number(idealCycleMin) || 0) * (Number(produced) || 0)) / run) : 0;
  const q = produced > 0 ? Math.min(1, (Number(good) || 0) / produced) : 0;
  return { availability: round(a, 4), performance: round(p, 4), quality: round(q, 4), oee: round(a * p * q, 4) };
}

/** Standard cost of one unit: materials (with scrap) + routing time × work-centre rate, rolled up through sub-assemblies */
export function standardCost({ items, boms, routings, workCenters }, itemId, seen = []) {
  const it = items.find((x) => x.id === itemId);
  if (!it) return { material: 0, labour: 0, total: 0 };
  if (seen.includes(itemId)) throw new Error(`BOM loop at ${itemId}`);
  const bom = activeBom(boms, itemId);
  let material = 0;
  let labour = 0;
  if (bom) {
    for (const l of bom.lines) {
      const c = items.find((x) => x.id === l.item);
      const sub = c && c.kind !== 'rm' && activeBom(boms, c.id) ? standardCost({ items, boms, routings, workCenters }, c.id, [...seen, itemId]).total : Number(c?.stdCost) || 0;
      material += sub * l.qty * (1 + (Number(l.scrap) || 0) / 100);
    }
    const r = routings.find((x) => x.item === itemId);
    for (const op of r?.ops || []) {
      const wc = workCenters.find((w) => w.id === op.wc);
      labour += (Number(op.run) || 0) * (Number(wc?.rate) || 0);
    }
  } else material = Number(it.stdCost) || 0;
  return { material: round(material, 0), labour: round(labour, 0), total: round(material + labour, 0) };
}

/**
 * Actual cost of a finished order against standard: price variance (paid vs standard price of the material issued),
 * usage variance (more or less material than the standard quantity), efficiency variance (minutes spent vs standard).
 */
export function orderVariance({ order, items, boms, routings, workCenters }) {
  const std = explodeBom(boms, order.item, order.good ?? order.qty, { deep: false });
  const stdQty = Object.fromEntries(std.map((s) => [s.item, s.qty]));
  let price = 0;
  let usage = 0;
  let actualMaterial = 0;
  for (const i of order.issued || []) {
    const it = items.find((x) => x.id === i.item);
    const stdPrice = Number(it?.stdCost) || 0;
    const paid = i.cost ?? stdPrice;
    actualMaterial += i.qty * paid;
    price += (paid - stdPrice) * i.qty;
    usage += (i.qty - (stdQty[i.item] || 0)) * stdPrice;
  }
  const r = routings.find((x) => x.item === order.item);
  let efficiency = 0;
  let actualLabour = 0;
  for (const op of order.ops || []) {
    const wc = workCenters.find((w) => w.id === op.wc);
    const std = (op.stdMin ?? 0) || (r?.ops.find((x) => x.seq === op.seq) ? r.ops.find((x) => x.seq === op.seq).run * (order.good ?? order.qty) : 0);
    const rate = Number(wc?.rate) || 0;
    actualLabour += (Number(op.actualMin) || 0) * rate;
    efficiency += ((Number(op.actualMin) || 0) - std) * rate;
  }
  const actual = actualMaterial + actualLabour;
  const unit = (order.good ?? order.qty) ? actual / (order.good ?? order.qty) : 0;
  return { actualMaterial: round(actualMaterial, 0), actualLabour: round(actualLabour, 0), actual: round(actual, 0), unit: round(unit, 0), price: round(price, 0), usage: round(usage, 0), efficiency: round(efficiency, 0) };
}

/** Material availability of an order: what is short against stock on hand */
export function shortages(boms, items, item, qty) {
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  const need = {};
  for (const l of explodeBom(boms, item, qty, { deep: false })) need[l.item] = (need[l.item] || 0) + l.qty;
  return Object.entries(need).map(([id, n]) => ({ item: id, need: round(n, 4), onHand: byId[id]?.onHand || 0, short: Math.max(0, round(n - (byId[id]?.onHand || 0), 4)) })).filter((x) => x.short > 0);
}

export const MO_FLOW = { planned: ['released'], released: ['in_progress', 'cancelled'], in_progress: ['done', 'cancelled'], done: [], cancelled: [] };

/**
 * Demand lines from confirmed sales orders: an order line counts when its name is an item's name or contains its SKU.
 * Returns demands with a stable id per order and item, so a re-run replaces instead of doubling.
 */
export function demandsFromOrders(orders, items, today) {
  const fg = items.filter((i) => i.kind === 'fg');
  const out = [];
  for (const o of orders.filter((x) => x.status === 'confirmed')) {
    const per = {};
    for (const l of o.lines || []) {
      const name = String(l.name || '').toLowerCase();
      const it = fg.find((i) => name === i.name.toLowerCase() || name.includes(i.sku.toLowerCase()));
      if (it) per[it.id] = (per[it.id] || 0) + Number(l.qty || 0);
    }
    for (const [item, qty] of Object.entries(per)) if (qty > 0) out.push({ id: `so-${o.id}-${item}`, item, qty, due: o.deliveryDate || o.orderDate || today, source: 'SO', ref: `${o.number} · ${o.company}` });
  }
  return out;
}
