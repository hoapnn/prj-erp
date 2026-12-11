// Pure aggregation helpers for report pages (no React, no storage): months, grouping, ranking, sorting.

/** The last n calendar months up to the month of `today` (YYYY-MM-DD), oldest first, as 'YYYY-MM' */
export function monthKeys(n, today) {
  let y = Number(today.slice(0, 4));
  let m = Number(today.slice(5, 7));
  const out = [];
  for (let i = 0; i < n; i += 1) {
    out.unshift(`${y}-${String(m).padStart(2, '0')}`);
    m -= 1;
    if (m === 0) (m = 12, (y -= 1));
  }
  return out;
}

/** First day (ISO) of a report range: 'month' | 'quarter' | 'year' | '6m' | '12m' | 'all' */
export function rangeStart(range, today) {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  if (range === 'month') return `${today.slice(0, 7)}-01`;
  if (range === 'quarter') return `${y}-${String(Math.floor((m - 1) / 3) * 3 + 1).padStart(2, '0')}-01`;
  if (range === 'year') return `${y}-01-01`;
  if (range === '6m' || range === '12m') return `${monthKeys(range === '6m' ? 6 : 12, today)[0]}-01`;
  return '0000-01-01';
}

/** Sums per month key: rows → values aligned with `keys` (rows outside the keys are ignored) */
export function bucketMonths(rows, date, value, keys) {
  const sums = Object.fromEntries(keys.map((k) => [k, 0]));
  for (const r of rows) {
    const k = String(date(r) || '').slice(0, 7);
    if (k in sums) sums[k] += Number(value(r)) || 0;
  }
  return keys.map((k) => sums[k]);
}

/** Group rows by key: [{ key, value, count }] largest value first, ties by key. `value` defaults to 1 per row. */
export function groupSum(rows, key, value = () => 1) {
  const map = new Map();
  for (const r of rows) {
    const k = key(r);
    if (k === null || k === undefined || k === '') continue;
    const cur = map.get(k) || { key: k, value: 0, count: 0 };
    cur.value += Number(value(r)) || 0;
    cur.count += 1;
    map.set(k, cur);
  }
  return [...map.values()].sort((a, b) => b.value - a.value || String(a.key).localeCompare(String(b.key)));
}

/** Largest n groups; the rest are folded into one { key: otherKey, other: true } row when there are any */
export function topWithOther(groups, n, otherKey = '…') {
  if (groups.length <= n) return groups;
  const rest = groups.slice(n);
  return [...groups.slice(0, n), { key: otherKey, other: true, value: rest.reduce((s, g) => s + g.value, 0), count: rest.reduce((s, g) => s + g.count, 0) }];
}

/** Whole-number percentage, 0 when the whole is 0 */
export const share = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);

/**
 * Stable sort by a column: dir 'asc' | 'desc'. Numbers numerically, text with Vietnamese-aware collation,
 * empty values always last. get(row) gives the sort value.
 */
export function sortRows(rows, get, dir = 'asc') {
  const sign = dir === 'desc' ? -1 : 1;
  const isEmpty = (v) => v === null || v === undefined || v === '';
  return rows
    .map((r, i) => ({ r, i, v: get(r) }))
    .sort((a, b) => {
      if (isEmpty(a.v) !== isEmpty(b.v)) return isEmpty(a.v) ? 1 : -1;
      if (isEmpty(a.v)) return a.i - b.i;
      const c = typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : String(a.v).localeCompare(String(b.v), 'vi', { numeric: true, sensitivity: 'base' });
      return c * sign || a.i - b.i;
    })
    .map((x) => x.r);
}
