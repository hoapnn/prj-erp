// Pure stock rules of the Inventory module: stock on hand from posted documents, reorder levels, item codes and
// the moving average cost. No React or storage here, so unit tests and the backend can share them.

/** Stock on hand per "item|warehouse", summed from posted documents only */
export function stockMap(moves) {
  const m = {};
  const add = (k, q) => (m[k] = (m[k] || 0) + q);
  for (const mv of moves) {
    if (mv.status !== 'posted') continue;
    for (const l of mv.lines) {
      if (mv.type === 'receipt') add(`${l.item}|${mv.warehouse}`, l.qty);
      else if (mv.type === 'issue') add(`${l.item}|${mv.warehouse}`, -l.qty);
      else if (mv.type === 'transfer') {
        add(`${l.item}|${mv.from}`, -l.qty);
        add(`${l.item}|${mv.to}`, l.qty);
      } else if (mv.type === 'adjust') add(`${l.item}|${mv.warehouse}`, l.qty);
    }
  }
  return m;
}
/** Quantity of one item in one warehouse (or across all of them when no warehouse is given) */
export function qtyOf(map, item, wh) {
  if (wh) return map[`${item}|${wh}`] || 0;
  return Object.keys(map).filter((k) => k.startsWith(`${item}|`)).reduce((s, k) => s + map[k], 0);
}
export const isLow = (item, total) => item.reorder > 0 && total <= item.reorder;

/** Next item code, IT-0001, IT-0002 … */
export function nextItemCode(items) {
  const n = Math.max(0, ...items.map((i) => Number(String(i.code).replace(/\D/g, '')) || 0));
  return `IT-${String(n + 1).padStart(4, '0')}`;
}

/**
 * Moving average cost after a receipt: what was on the shelf and what came in, weighted by quantity.
 * With nothing (or less than nothing) on hand the receipt's own cost is the new cost. Rounded to whole units.
 */
export function movingAverageCost(haveQty, haveCost, inQty, inCost) {
  const have = Math.max(0, Number(haveQty) || 0);
  const q = Number(inQty) || 0;
  if (have <= 0 || have + q <= 0) return Number(inCost) || 0;
  return Math.round((have * (Number(haveCost) || 0) + q * (Number(inCost) || 0)) / (have + q));
}
