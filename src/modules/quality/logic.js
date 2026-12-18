// Quality rules, pure: AQL sampling (ISO 2859-1 style, single sampling, normal inspection, general level II),
// attribute and variable results, SPC (X-bar/R limits, Cp/Cpk, Western Electric signals) and vendor quality.
import { round } from '../../ui/kitlib.js';

const SIZES = [2, 3, 5, 8, 13, 20, 32, 50, 80, 125, 200, 315, 500, 800, 1250];
const AC = [[0, 1], [1, 2], [2, 3], [3, 4], [5, 6], [7, 8], [10, 11], [14, 15], [21, 22]];
// General inspection level II: lot size up to → code letter index in SIZES
const LEVEL_II = [[8, 0], [15, 1], [25, 2], [50, 3], [90, 4], [150, 5], [280, 6], [500, 7], [1200, 8], [3200, 9], [10000, 10], [35000, 11], [150000, 12], [500000, 13], [Infinity, 14]];
// AQL (% defective) → how many code letters the plan sits below the 0/1-1/2-2/3 ladder start
export const AQLS = { 0.65: 7, 1: 6, 1.5: 5, 2.5: 4, 4: 3, 6.5: 2 };

/**
 * Sampling plan for a lot. Returns { sample, ac, re, full } where `full` means every piece is inspected
 * (the plan would need a bigger sample than the lot).
 */
export function aqlPlan(lotSize, aql = 1) {
  const shift = AQLS[aql];
  if (shift === undefined) throw new Error(`Unknown AQL ${aql}`);
  const lot = Math.max(1, Math.floor(Number(lotSize) || 0));
  let idx = LEVEL_II.find(([max]) => lot <= max)[1];
  // before the first accept-0 cell (arrow down) the plan moves to the first letter that has one
  idx = Math.max(idx, shift);
  // after the last cell of the table (arrow up) the plan uses the letter where it ends
  idx = Math.min(idx, shift + AC.length - 1);
  const [ac, re] = AC[idx - shift];
  const sample = SIZES[idx];
  return sample >= lot ? { sample: lot, ac, re, full: true } : { sample, ac, re, full: false };
}

/** Accept the lot when the defects found in the sample do not exceed Ac */
export const judge = (plan, defects) => (Number(defects) <= plan.ac ? 'accepted' : 'rejected');

/** Result of measured values against limits: counts the readings out of tolerance */
export function outOfSpec(values, lsl, usl) {
  return values.filter((v) => (lsl !== '' && lsl != null && v < Number(lsl)) || (usl !== '' && usl != null && v > Number(usl))).length;
}

const CONST = { 2: [1.88, 0, 3.267], 3: [1.023, 0, 2.574], 4: [0.729, 0, 2.282], 5: [0.577, 0, 2.114], 6: [0.483, 0, 2.004], 7: [0.419, 0.076, 1.924], 8: [0.373, 0.136, 1.864], 9: [0.337, 0.184, 1.816], 10: [0.308, 0.223, 1.777] };

/** X-bar and R chart limits from subgroups (equal sizes 2..10) */
export function xbarR(groups) {
  const n = groups[0]?.length;
  if (!groups.length || !CONST[n] || groups.some((g) => g.length !== n)) throw new Error('Subgroups must have the same size between 2 and 10');
  const means = groups.map((g) => g.reduce((s, x) => s + x, 0) / n);
  const ranges = groups.map((g) => Math.max(...g) - Math.min(...g));
  const grand = means.reduce((s, x) => s + x, 0) / groups.length;
  const rbar = ranges.reduce((s, x) => s + x, 0) / groups.length;
  const [A2, D3, D4] = CONST[n];
  return { n, means, ranges, center: round(grand, 4), rbar: round(rbar, 4), ucl: round(grand + A2 * rbar, 4), lcl: round(grand - A2 * rbar, 4), rUcl: round(D4 * rbar, 4), rLcl: round(D3 * rbar, 4), sigma: round(rbar / ({ 2: 1.128, 3: 1.693, 4: 2.059, 5: 2.326, 6: 2.534, 7: 2.704, 8: 2.847, 9: 2.97, 10: 3.078 })[n], 4) };
}

/** Process capability from the overall mean and sigma */
export function capability(values, lsl, usl) {
  const n = values.length;
  if (n < 2) return { cp: null, cpk: null, mean: values[0] ?? null, sigma: null };
  const mean = values.reduce((s, x) => s + x, 0) / n;
  const sigma = Math.sqrt(values.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1));
  if (!sigma) return { cp: null, cpk: null, mean: round(mean, 4), sigma: 0 };
  const hasL = lsl !== '' && lsl != null;
  const hasU = usl !== '' && usl != null;
  const cp = hasL && hasU ? (Number(usl) - Number(lsl)) / (6 * sigma) : null;
  const up = hasU ? (Number(usl) - mean) / (3 * sigma) : Infinity;
  const lo = hasL ? (mean - Number(lsl)) / (3 * sigma) : Infinity;
  const cpk = Math.min(up, lo);
  return { cp: cp === null ? null : round(cp, 2), cpk: Number.isFinite(cpk) ? round(cpk, 2) : null, mean: round(mean, 4), sigma: round(sigma, 4) };
}

/** Western Electric style signals on a point series: beyond 3σ, 7 in a row on one side, 6 rising or falling */
export function signals(points, center, ucl, lcl) {
  const out = [];
  points.forEach((p, i) => {
    if (p > ucl || p < lcl) out.push({ i, rule: 'beyond' });
    if (i >= 6) {
      const w = points.slice(i - 6, i + 1);
      if (w.every((x) => x > center) || w.every((x) => x < center)) out.push({ i, rule: 'run' });
      if (w.every((x, k) => k === 0 || x > w[k - 1]) || w.every((x, k) => k === 0 || x < w[k - 1])) out.push({ i, rule: 'trend' });
    }
  });
  return out;
}

/** Parts per million defective */
export const ppm = (defective, received) => (received > 0 ? Math.round((defective / received) * 1e6) : 0);

/** Lots of one vendor, newest first: how many were rejected in a row */
export function consecutiveRejects(lots) {
  let n = 0;
  for (const l of [...lots].sort((a, b) => b.date.localeCompare(a.date))) {
    if (l.result === 'rejected') n++;
    else if (l.result === 'accepted') break;
  }
  return n;
}
export const BLOCK_AFTER = 3;

/** Certificate of analysis lines of one lot: each characteristic with its readings and the verdict */
export function coaLines(inspection, plan) {
  return (plan?.characteristics || []).map((c) => {
    const values = inspection.measurements?.find((m) => m.char === c.id)?.values || [];
    const bad = c.kind === 'var' ? outOfSpec(values, c.lsl, c.usl) : Number(inspection.defects) || 0;
    const mean = values.length ? round(values.reduce((s, x) => s + x, 0) / values.length, 4) : null;
    return { name: c.name, unit: c.unit || '', spec: c.kind === 'var' ? `${c.lsl ?? '−∞'} … ${c.usl ?? '+∞'}` : 'AQL', min: values.length ? Math.min(...values) : null, max: values.length ? Math.max(...values) : null, mean, pass: c.kind === 'var' ? bad === 0 : inspection.result === 'accepted' };
  });
}
