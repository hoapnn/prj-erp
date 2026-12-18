// Software / service subscriptions (phương án A): each paid term is a prepaid expense (Dr 242) amortised monthly to expense,
// so a subscription is a chain of "tool" assets, one per term. Pure date rules here; money posting stays in the asset module.
import { addMonths, periodOf } from './depreciation.js';

/** Last day of the term that starts on `start` (YYYY-MM-DD) and lasts `months` */
export function termEnd(start, months) {
  const [y, m, d] = start.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const ny = first.getUTCFullYear();
  const nm = first.getUTCMonth();
  // same day-of-month next term, minus one day (clamped for short months)
  const dim = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  const next = Date.UTC(ny, nm, Math.min(d, dim));
  return new Date(next - 86400000).toISOString().slice(0, 10);
}

/** Day after a term ends = start of the next term */
export function nextTermStart(end) {
  return new Date(Date.parse(`${end}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
}

/**
 * First amortisation period for a term bought on `date`: the month after purchase, but never at or before the last closed run.
 * @param {string} date
 * @param {string|null} lastRun YYYY-MM of the latest asset run
 */
export function firstPeriod(date, lastRun) {
  const p = addMonths(periodOf(date), 1);
  return lastRun && p <= lastRun ? addMonths(lastRun, 1) : p;
}

/**
 * Subscriptions whose current term ends within `days` of `today` (or already ended) and that are active.
 * @param {{ status: string, term_end: string }[]} subs
 */
export function renewalsDue(subs, today, days = 30) {
  const limit = new Date(Date.parse(`${today}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
  return subs.filter((s) => s.status === 'active' && s.term_end <= limit);
}
