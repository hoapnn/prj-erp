// Controlling rules (pure, unit tested): budget availability check, variance, cost allocation, profitability (CO-PA),
// product cost sheet.

const sum = (a) => a.reduce((s, x) => s + x, 0);
const r = Math.round;

/**
 * Can `request` be spent on this centre and category? available = budget - actual - committed.
 * 'ok' under the warn level, 'warn' at or over `warnAt` of the budget, 'block' when it would go over budget (+ tolerance).
 */
export function budgetCheck({ budget, actual, committed, request, warnAt = 0.9, tolerance = 0 }) {
  const available = budget - actual - committed;
  const after = actual + committed + request;
  const use = budget ? after / budget : 1;
  const status = after > budget * (1 + tolerance) ? 'block' : use >= warnAt ? 'warn' : 'ok';
  return { available, after, use: Math.round(use * 1000) / 10, status };
}

/** variance of actual against budget: favourable when a cost is under, or a revenue is over */
export function variance(actual, budget, kind = 'cost') {
  const abs = actual - budget;
  return { abs, pct: budget ? Math.round((abs / budget) * 1000) / 10 : null, favourable: kind === 'cost' ? abs <= 0 : abs >= 0 };
}

/** share `pool` over receivers by driver, in whole đồng, the rounding left over goes to the largest share so the total matches */
export function allocate(pool, drivers) {
  const total = sum(Object.values(drivers));
  if (!total) return {};
  const out = Object.fromEntries(Object.entries(drivers).map(([k, d]) => [k, r((pool * d) / total)]));
  const diff = pool - sum(Object.values(out));
  if (diff) { const big = Object.entries(drivers).sort((a, b) => b[1] - a[1])[0][0]; out[big] += diff; }
  return out;
}

/** CO-PA: revenue - cost of sales = gross margin, less allocated overhead = net margin, grouped by a dimension */
export function copa(rows, dim, overheadRate = 0) {
  const by = {};
  for (const x of rows) { const k = x[dim]; by[k] ||= { key: k, revenue: 0, cogs: 0 }; by[k].revenue += x.revenue; by[k].cogs += x.cogs; }
  return Object.values(by).map((x) => { const gross = x.revenue - x.cogs; const overhead = r(x.revenue * overheadRate); return { ...x, gross, grossPct: x.revenue ? Math.round((gross / x.revenue) * 1000) / 10 : 0, overhead, net: gross - overhead, netPct: x.revenue ? Math.round(((gross - overhead) / x.revenue) * 1000) / 10 : 0 }; }).sort((a, b) => b.revenue - a.revenue);
}

/** cost sheet of one unit: material + labour + machine + overhead on direct cost + scrap allowance */
export function costSheet({ material, labourHours, machineHours, scrapPct = 0, rates }) {
  const mat = r(material * (1 + scrapPct / 100));
  const labour = r(labourHours * rates.labour);
  const machine = r(machineHours * rates.machine);
  const direct = mat + labour + machine;
  const overhead = r(direct * (rates.overheadPct / 100));
  return { material: mat, labour, machine, overhead, total: direct + overhead };
}

export const monthlySpread = (annual) => Array.from({ length: 12 }, (_, i) => r((annual * (i + 1)) / 12) - r((annual * i) / 12));
