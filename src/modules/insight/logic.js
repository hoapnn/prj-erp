// BI rules (pure, unit tested): cash conversion cycle, inventory turnover, forecast with seasonality, anomalies, churn and
// credit risk scores, drill-down and data-quality checks for the ETL.

const sum = (a) => a.reduce((s, x) => s + x, 0);
const mean = (a) => (a.length ? sum(a) / a.length : 0);
export const std = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
const r1 = (n) => Math.round(n * 10) / 10;

/** Cash conversion cycle = DIO + DSO - DPO, from period totals over `days` */
export function ccc({ revenue, cogs, inventory, receivables, payables, days = 365 }) {
  const dio = cogs ? (inventory / cogs) * days : 0;
  const dso = revenue ? (receivables / revenue) * days : 0;
  const dpo = cogs ? (payables / cogs) * days : 0;
  return { dio: r1(dio), dso: r1(dso), dpo: r1(dpo), ccc: r1(dio + dso - dpo) };
}

export const turnover = (cogs, avgInventory) => (avgInventory ? r1(cogs / avgInventory) : null);
export const growth = (series) => (series.length > 1 && series[series.length - 2] ? r1(((series[series.length - 1] - series[series.length - 2]) / series[series.length - 2]) * 100) : null);
export const margin = (revenue, cogs) => (revenue ? r1(((revenue - cogs) / revenue) * 100) : null);

/** least squares line through the points */
export function trend(series) {
  const n = series.length;
  const xm = (n - 1) / 2;
  const ym = mean(series);
  const num = sum(series.map((y, i) => (i - xm) * (y - ym)));
  const den = sum(series.map((_, i) => (i - xm) ** 2)) || 1;
  const slope = num / den;
  return { slope, at: (i) => ym + slope * (i - xm) };
}

/**
 * Forecast the next `n` points. With at least two full periods: the level moves by the change between the first and the
 * last period's mean, times a seasonal index per position (actual / level, averaged). Otherwise a straight trend line.
 */
export function forecast(series, n, period = 12) {
  const len = series.length;
  const k = Math.floor(len / period);
  if (k < 2) { const tr = trend(series); return Array.from({ length: n }, (_, j) => Math.round(Math.max(0, tr.at(len + j)))); }
  const o = len - k * period;
  const ys = series.slice(o);
  const mean0 = mean(ys.slice(0, period));
  const slope = (mean(ys.slice(-period)) - mean0) / ((k - 1) * period);
  const level = (i) => mean0 + slope * (i - (period - 1) / 2);
  const ratios = Array.from({ length: period }, () => []);
  ys.forEach((y, i) => ratios[i % period].push(y / (level(i) || 1)));
  let idx = ratios.map((r) => mean(r));
  const norm = mean(idx) || 1;
  idx = idx.map((x) => x / norm);
  return Array.from({ length: n }, (_, j) => { const i = ys.length + j; return Math.round(Math.max(0, level(i)) * idx[i % period]); });
}

/** mean absolute percentage error of forecasting the last `k` points from the ones before */
export function backtest(series, k = 3, period = 12) {
  const f = forecast(series.slice(0, -k), k, period);
  const act = series.slice(-k);
  return r1(mean(act.map((a, i) => (a ? Math.abs(a - f[i]) / a : 0))) * 100);
}

const median = (a) => { const b = [...a].sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };

/**
 * Months that break from their neighbours: the gap to the median of the 3 points either side, as a share of that median,
 * must be at least 25% and at least `z` robust standard deviations (MAD) away from the usual gap.
 */
export function anomalies(series, z = 2.5) {
  const gaps = series.map((v, i) => { const near = series.filter((_, j) => j !== i && Math.abs(j - i) <= 3); const m = median(near); return m ? (v - m) / m : 0; });
  const mad = median(gaps.map((g) => Math.abs(g - median(gaps)))) * 1.4826 || 0.01;
  return series.map((v, i) => ({ i, v, z: r1((gaps[i] - median(gaps)) / mad), gap: gaps[i] })).filter((x) => Math.abs(x.gap) >= 0.25 && Math.abs(x.z) >= z).map(({ i, v, z: zz }) => ({ i, v, z: zz }));
}

/** churn risk 0-100: silence, falling orders and late payments */
export function churnRisk(c) {
  const silence = Math.min(50, (c.daysSinceOrder / (c.usualGap || 30)) * 20);
  const last3 = sum(c.orders.slice(-3));
  const prev3 = sum(c.orders.slice(-6, -3));
  const drop = prev3 ? Math.max(0, Math.min(35, ((prev3 - last3) / prev3) * 50)) : 0;
  const late = Math.min(15, c.avgOverdueDays / 2);
  const score = Math.round(silence + drop + late);
  return { score, level: score >= 60 ? 'high' : score >= 30 ? 'medium' : 'low' };
}

/** credit grade from limit use and payment behaviour, and the limit it suggests */
export function creditRisk(c) {
  const use = c.limit ? c.balance / c.limit : 0;
  const pts = (use > 1 ? 40 : use > 0.8 ? 25 : use > 0.5 ? 10 : 0) + Math.min(45, c.avgOverdueDays * 1.5) + (c.disputes || 0) * 5;
  const grade = pts < 15 ? 'A' : pts < 35 ? 'B' : pts < 60 ? 'C' : 'D';
  const factor = { A: 1.2, B: 1, C: 0.7, D: 0.3 }[grade];
  return { grade, points: Math.round(pts), use: Math.round(use * 100), suggested: Math.round((c.limit * factor) / 1000000) * 1000000 };
}

/** group rows by the dimensions down the path, then by the next dimension; returns [{ key, value, share }] */
export function drill(rows, dims, path, measure = 'amount') {
  const level = path.length;
  if (level >= dims.length) return [];
  const sel = rows.filter((r) => path.every((p, i) => r[dims[i]] === p));
  const by = {};
  for (const r of sel) by[r[dims[level]]] = (by[r[dims[level]]] || 0) + r[measure];
  const total = sum(Object.values(by)) || 1;
  return Object.entries(by).map(([key, value]) => ({ key, value, share: r1((value / total) * 100) })).sort((a, b) => b.value - a.value);
}

/** ETL gate: rows with a missing dimension, a non-positive amount or a duplicate key are rejected with the reason */
export function dataQuality(rows, existingKeys = new Set()) {
  const seen = new Set(existingKeys);
  const good = [];
  const rejected = [];
  for (const r of rows) {
    const reason = !r.region || !r.channel || !r.product ? 'missing' : !(r.amount > 0) ? 'amount' : seen.has(r.key) ? 'duplicate' : null;
    if (reason) rejected.push({ row: r, reason });
    else { seen.add(r.key); good.push(r); }
  }
  return { good, rejected };
}
