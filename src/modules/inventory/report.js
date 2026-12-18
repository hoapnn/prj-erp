// Inventory analysis (pure): valuation, ABC classes, days of cover, slow stock, reorder suggestions, movement by month.
import { bucketMonths, groupSum, monthKeys, share } from '../../platform/report/aggregate';
import { dayDiffISO, plusDays } from '../../platform/report/dates';
import { isLow, qtyOf, stockMap } from './logic';

/** Reorder rule: bring the item back up to twice its reorder level */
export const reorderTarget = (item) => item.reorder * 2;

/** A = the items that make up the first 80% of stock value, B = the next 15%, C = the rest (value-less items are C) */
export function abcClasses(rows) {
  const total = rows.reduce((s, r) => s + r.value, 0);
  let run = 0;
  const out = {};
  for (const r of [...rows].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))) {
    if (r.value <= 0 || total <= 0) out[r.id] = 'C';
    else {
      const before = run / total;
      out[r.id] = before < 0.8 ? 'A' : before < 0.95 ? 'B' : 'C';
      run += r.value;
    }
  }
  return out;
}

/**
 * items, moves (posted only count), warehouses; windowDays = how far back "recent" issues go.
 * Quantities come from posted moves; value = quantity on hand × the item's current (moving average) cost.
 */
export function inventoryReport({ items, moves, warehouses, today, windowDays = 90 }) {
  const posted = moves.filter((m) => m.status === 'posted');
  const map = stockMap(posted);
  const from = plusDays(today, -windowDays);
  const issues = posted.filter((m) => m.type === 'issue');
  const recent = issues.filter((m) => m.date > from && m.date <= today);
  const active = items.filter((i) => i.active);

  const issuedQty = {};
  const lastIssue = {};
  for (const m of issues) for (const l of m.lines) lastIssue[l.item] = !lastIssue[l.item] || m.date > lastIssue[l.item] ? m.date : lastIssue[l.item];
  for (const m of recent) for (const l of m.lines) issuedQty[l.item] = (issuedQty[l.item] || 0) + l.qty;

  const rows = active.map((i) => {
    const qty = qtyOf(map, i.id);
    const daily = (issuedQty[i.id] || 0) / windowDays;
    return { ...i, qty, value: Math.max(0, qty) * i.cost, issued: issuedQty[i.id] || 0, last: lastIssue[i.id] || null, cover: daily > 0 ? Math.round(qty / daily) : null, low: isLow(i, qty) };
  });
  const classes = abcClasses(rows);
  const total = rows.reduce((s, r) => s + r.value, 0);

  const whValue = warehouses.map((w) => ({ key: w.name, value: rows.reduce((s, r) => s + Math.max(0, qtyOf(map, r.id, w.id)) * r.cost, 0), count: rows.filter((r) => qtyOf(map, r.id, w.id) > 0).length })).filter((g) => g.value > 0 || g.count > 0).sort((a, b) => b.value - a.value);
  const slow = rows.filter((r) => r.qty > 0 && (r.last === null || dayDiffISO(r.last, today) > windowDays)).sort((a, b) => b.value - a.value);
  const issueCost = recent.reduce((s, m) => s + m.lines.reduce((x, l) => x + l.qty * (l.cost || items.find((i) => i.id === l.item)?.cost || 0), 0), 0);

  const months = monthKeys(12, today);
  const lineValue = (l) => l.qty * (l.cost || 0);
  const flow = (type) => posted.filter((m) => m.type === type).flatMap((m) => m.lines.map((l) => ({ date: m.date, v: lineValue(l) })));

  return {
    total,
    itemCount: rows.length,
    out: rows.filter((r) => r.qty <= 0).length,
    lowCount: rows.filter((r) => r.low && r.qty > 0).length,
    turnover: total > 0 ? Math.round(((issueCost / windowDays) * 365 / total) * 10) / 10 : null,
    issueCost,
    byCategory: groupSum(rows, (r) => r.category || '—', (r) => r.value),
    byWarehouse: whValue,
    abc: { A: rows.filter((r) => classes[r.id] === 'A').length, B: rows.filter((r) => classes[r.id] === 'B').length, C: rows.filter((r) => classes[r.id] === 'C').length, valueShareA: share(rows.filter((r) => classes[r.id] === 'A').reduce((s, r) => s + r.value, 0), total), classes },
    rows,
    slow,
    slowValue: slow.reduce((s, r) => s + r.value, 0),
    reorder: rows.filter((r) => r.reorder > 0 && r.qty <= r.reorder).map((r) => ({ ...r, suggest: Math.max(0, reorderTarget(r) - r.qty) })).sort((a, b) => a.qty - b.qty || a.name.localeCompare(b.name)),
    topIssued: groupSum(recent.flatMap((m) => m.lines), (l) => items.find((i) => i.id === l.item)?.name, (l) => l.qty),
    months,
    receiptsByMonth: bucketMonths(flow('receipt'), (x) => x.date, (x) => x.v, months),
    issuesByMonth: bucketMonths(flow('issue'), (x) => x.date, (x) => x.v, months),
  };
}
