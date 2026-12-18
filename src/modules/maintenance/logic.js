// Maintenance and IoT rules, pure: PM due dates (by calendar and by running hours), MTBF / MTTR / availability,
// threshold rules on sensor readings, and a simple trend for predictive maintenance.
import { addDays, dayDiff } from '../../platform/format';
import { round } from '../../ui/kitlib.js';

const HOUR = 3600e3;
/** Hours between two 'YYYY-MM-DDTHH:mm' stamps */
export const hoursBetween = (a, b) => (new Date(b) - new Date(a)) / HOUR;

/**
 * When is a preventive plan due? plan = { every: { days?, hours? }, lastDone: 'YYYY-MM-DD', lastHours }.
 * Calendar rule: lastDone + days. Meter rule: running hours since lastHours reaches `hours`, converted to a date with
 * the asset's average hours per day. The earlier of the two wins.
 */
export function pmDue(plan, asset, today) {
  const dates = [];
  const reasons = [];
  if (plan.every?.days) {
    dates.push(addDays(plan.lastDone, Number(plan.every.days)));
    reasons.push('calendar');
  }
  if (plan.every?.hours && asset) {
    const left = Number(plan.every.hours) - ((Number(asset.meterHours) || 0) - (Number(plan.lastHours) || 0));
    const perDay = Number(asset.runHoursPerDay) || 8;
    dates.push(addDays(today, Math.ceil(left / perDay)));
    reasons.push('meter');
  }
  if (!dates.length) return { due: null, days: null, status: 'none', by: null };
  const i = dates.reduce((m, d, k) => (d < dates[m] ? k : m), 0);
  const days = dayDiff(dates[i], today);
  return { due: dates[i], days, status: days < 0 ? 'overdue' : days <= (Number(plan.lead) || 7) ? 'soon' : 'ok', by: reasons[i] };
}

/**
 * Reliability of one asset over a period. failures = corrective orders caused by a breakdown
 * [{ reportedAt, doneAt, downMin }]; operatingHours = hours the asset was scheduled to run in the period.
 * MTBF = operating time / failures; MTTR = repair time / failures; availability = (scheduled − downtime) / scheduled.
 */
export function reliability({ failures, operatingHours }) {
  const n = failures.length;
  const down = failures.reduce((s, f) => s + (Number(f.downMin) || 0) / 60, 0);
  const repair = failures.reduce((s, f) => s + (f.doneAt ? Math.max(0, hoursBetween(f.reportedAt, f.doneAt)) : 0), 0);
  const up = Math.max(0, operatingHours - down);
  return { failures: n, mtbf: n ? round(up / n, 1) : null, mttr: n ? round(repair / n, 2) : null, availability: operatingHours > 0 ? round((up / operatingHours) * 100, 1) : null, downHours: round(down, 1) };
}

/** Does a reading breach the rule? rule = { op: '>' | '<', value } */
export const breaches = (rule, value) => (rule.op === '<' ? value < Number(rule.value) : value > Number(rule.value));

/**
 * Rules matching one new reading of an asset's metric that have no open order yet.
 * openKeys: set of "asset|rule" with an order still open (so a sensor stuck above its limit opens one order, not one per tick).
 */
export function triggered({ rules, asset, metric, value, openKeys }) {
  return rules.filter((r) => r.active !== false && r.asset === asset && r.metric === metric && breaches(r, value) && !openKeys.has(`${asset}|${r.id}`));
}

/** Least-squares slope per step of a series (null with fewer than 3 points) */
export function slope(values) {
  const n = values.length;
  if (n < 3) return null;
  const mx = (n - 1) / 2;
  const my = values.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let den = 0;
  values.forEach((v, i) => ((num += (i - mx) * (v - my)), (den += (i - mx) ** 2)));
  return den ? num / den : 0;
}

/** Steps until a drifting series crosses a limit at its current slope (null when it does not drift towards it) */
export function stepsToLimit(values, limit, op = '>') {
  const s = slope(values);
  const last = values[values.length - 1];
  if (s === null || last === undefined) return null;
  if (breaches({ op, value: limit }, last)) return 0;
  if ((op === '>' && s <= 0) || (op === '<' && s >= 0)) return null;
  return Math.ceil((limit - last) / s);
}

/** Maintenance cost of an asset in a period: labour hours × rate + parts */
export const orderCost = (wo, rate = 0) => round((Number(wo.laborHours) || 0) * rate + (wo.parts || []).reduce((s, p) => s + (Number(p.qty) || 0) * (Number(p.cost) || 0), 0), 0);

export const WO_FLOW = { open: ['assigned', 'in_progress', 'cancelled'], assigned: ['in_progress', 'cancelled'], in_progress: ['done'], done: ['closed'], closed: [], cancelled: [] };
