// Pure rules of the Assets module: depreciation and allocation schedules (straight line, by month), net book
// value, disposals, subscription cycles and their monthly cost, and the accounting lines of a period close.
// Nothing here touches React or storage, so the backend can run the same rules.
import { TODAY_ISO, addDays, dayDiff } from '../../platform/format';

export const KINDS = ['fixed', 'tool', 'subscription'];
// physical assets and tools: where they are and who has them
export const STATUSES = ['in_stock', 'in_use', 'assigned', 'repair', 'lost', 'pending_disposal', 'disposed'];
export const CONDITIONS = ['new', 'good', 'fair', 'poor', 'broken'];
export const SUB_STATUSES = ['active', 'cancel_pending', 'cancelled', 'expired'];
export const CYCLES = ['monthly', 'yearly'];
export const DISPOSAL_METHODS = ['sale', 'scrap', 'donation', 'write_off'];
export const MAINT_TYPES = ['preventive', 'repair', 'warranty', 'inspection'];
export const MAINT_STATUSES = ['scheduled', 'in_progress', 'done', 'cancelled'];

/** '2026-11-23' → '2026-11' */
export const periodOf = (iso) => String(iso || '').slice(0, 7);
export const CURRENT_PERIOD = periodOf(TODAY_ISO);
/** '2026-11' + 3 → '2027-02' */
export function addMonths(period, n) {
  const [y, m] = period.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}
export function monthsBetween(a, b) {
  const [y1, m1] = a.split('-').map(Number);
  const [y2, m2] = b.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}
/** Same day n months later (31 Jan + 1 month → 28/29 Feb) */
export function addMonthsISO(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const p = addMonths(`${y}-${String(m).padStart(2, '0')}`, n);
  const [py, pm] = p.split('-').map(Number);
  const last = new Date(py, pm, 0).getDate();
  return `${p}-${String(Math.min(d, last)).padStart(2, '0')}`;
}
export const round = (n, cur) => (cur === 'VND' ? Math.round(n) : Math.round(n * 100) / 100);

/**
 * Straight-line plan of a fixed asset (depreciation) or a tool (cost allocation, TK 242): equal amounts each month
 * from the start month, the last month takes the rounding. Returns [{ period, amount, accumulated, nbv }].
 * A disposed asset stops before the month it left.
 */
export function schedule(a, cur) {
  if (a.kind === 'subscription' || !a.plan) return [];
  const months = Math.max(1, Math.round(Number(a.plan.months) || 1));
  const base = Math.max(0, (Number(a.cost) || 0) - (Number(a.plan.residual) || 0));
  const each = round(base / months, cur);
  const stop = a.disposal?.status === 'posted' ? periodOf(a.disposal.date) : null;
  const out = [];
  let acc = 0;
  for (let i = 0; i < months; i++) {
    const period = addMonths(a.plan.start, i);
    if (stop && period >= stop) break;
    const amount = i === months - 1 ? round(base - acc, cur) : each;
    acc = round(acc + amount, cur);
    out.push({ period, amount, accumulated: acc, nbv: round((Number(a.cost) || 0) - acc, cur) });
  }
  return out;
}
/** Depreciation (or allocation) booked up to and including a period */
export function accumulatedAt(a, period, cur) {
  let acc = 0;
  for (const x of schedule(a, cur)) if (x.period <= period) acc = x.accumulated;
  return acc;
}
/** Net book value after the periods already posted */
export const nbvAt = (a, period, cur) => round((Number(a.cost) || 0) - accumulatedAt(a, period, cur), cur);
/** The amount for one period */
export const amountIn = (a, period, cur) => schedule(a, cur).find((x) => x.period === period)?.amount || 0;
/** First and last month of the plan */
export const planEnd = (a) => (a.plan ? addMonths(a.plan.start, Math.max(1, Number(a.plan.months) || 1) - 1) : null);
export const fullyDepreciated = (a, period) => !!a.plan && planEnd(a) <= period;

/** Disposal: book value leaves the books; proceeds minus costs minus book value is the gain (or loss) */
export function disposalResult(a, { proceeds = 0, costs = 0 }, postedThrough, cur) {
  const acc = accumulatedAt(a, postedThrough, cur);
  const nbv = round((Number(a.cost) || 0) - acc, cur);
  return { accumulated: acc, nbv, proceeds: Number(proceeds) || 0, costs: Number(costs) || 0, gain: round((Number(proceeds) || 0) - (Number(costs) || 0) - nbv, cur) };
}

// ---- subscriptions ----
/** What one cycle costs: price × seats when priced per seat */
export const cycleCost = (s) => (s.billing === 'per_seat' ? (Number(s.price) || 0) * (Number(s.seats) || 0) : Number(s.price) || 0);
/** The same cost spread over a month (a yearly plan counts 1/12) */
export const monthlyCost = (s, cur) => round(cycleCost(s) / (s.cycle === 'yearly' ? 12 : 1), cur);
export const yearlyCost = (s, cur) => round(cycleCost(s) * (s.cycle === 'yearly' ? 1 : 12), cur);
export const nextRenewal = (s, from = s.renewal) => addMonthsISO(from, s.cycle === 'yearly' ? 12 : 1);
export const seatsUsed = (s) => (s.assigned || []).length;
export const seatsFree = (s) => (s.seats ? Math.max(0, s.seats - seatsUsed(s)) : Infinity);
export const isLive = (s) => s.status === 'active' || s.status === 'cancel_pending';
export const daysToRenewal = (s) => dayDiff(s.renewal);
/** Live subscriptions that renew (or end) within their notice days */
export const renewsSoon = (s) => isLive(s) && daysToRenewal(s) <= (Number(s.notice) || 0);

/**
 * Bring a subscription up to date as of a day: renewals that fell due are recorded (auto-renew), otherwise it
 * expires; one cancelled at the period end ends. Returns { sub, renewed: [...], ended } without side effects.
 */
export function rollSubscription(s, asOf, cur) {
  let sub = { ...s, renewals: [...(s.renewals || [])] };
  const renewed = [];
  let ended = null;
  let guard = 0;
  while (isLive(sub) && sub.renewal <= asOf && guard++ < 36) {
    if (sub.status === 'cancel_pending') {
      sub = { ...sub, status: 'cancelled', endedOn: sub.renewal, assigned: [] };
      ended = 'cancelled';
    } else if (sub.autoRenew) {
      const to = nextRenewal(sub);
      const r = { id: `${sub.id}-r${sub.renewal}`, date: sub.renewal, from: sub.renewal, to: addDays(to, -1), amount: round(cycleCost(sub), cur), seats: sub.seats || null, auto: true, by: null };
      sub.renewals = [r, ...sub.renewals];
      renewed.push(r);
      sub.renewal = to;
    } else {
      sub = { ...sub, status: 'expired', endedOn: sub.renewal };
      ended = 'expired';
    }
  }
  return { sub, renewed, ended };
}

/** The part of a paid renewal that belongs to a month: yearly prepaid is spread over its 12 months (TK 242) */
export function subscriptionCostIn(s, period, cur) {
  let total = 0;
  for (const r of s.renewals || []) {
    if (s.cycle === 'yearly') {
      const start = periodOf(r.from);
      const i = monthsBetween(start, period);
      if (i >= 0 && i < 12) total += i === 11 ? r.amount - round(r.amount / 12, cur) * 11 : round(r.amount / 12, cur);
    } else if (periodOf(r.date) === period) total += r.amount;
  }
  return round(total, cur);
}

// ---- accounting (Vietnamese chart of accounts, Circular 200) ----
/** Expense account by function: selling (641x) or administration (642x) */
export const expenseAccount = (kind, selling) => {
  const fn = selling ? '641' : '642';
  return `${fn}${kind === 'fixed' ? '4' : kind === 'tool' ? '3' : '7'}`;
};
/** Accumulated depreciation account: 2141 tangible, 2143 intangible */
export const accumulatedAccount = (assetAccount) => (String(assetAccount || '').startsWith('213') ? '2143' : '2141');

/**
 * Lines of a period close: depreciation of fixed assets, allocation of tools, monthly cost of subscriptions.
 * `selling(dept)` says whether a department sells (641x) or not (642x). Returns { lines, entries, total }.
 */
export function periodLines({ assets, subs, categories, period, cur, selling }) {
  const cat = (id) => categories.find((c) => c.id === id) || {};
  const lines = [];
  for (const a of assets) {
    if (a.kind === 'subscription' || !a.plan || a.status === 'disposed' && a.disposal?.status === 'posted' && periodOf(a.disposal.date) <= period) continue;
    const amount = amountIn(a, period, cur);
    if (!amount) continue;
    const c = cat(a.category);
    lines.push({ ref: a.id, code: a.code, name: a.name, kind: a.kind, dept: a.dept || null, amount, debit: expenseAccount(a.kind, selling(a.dept)), credit: a.kind === 'fixed' ? accumulatedAccount(c.account) : '242' });
  }
  for (const s of subs) {
    const amount = subscriptionCostIn(s, period, cur);
    if (!amount) continue;
    lines.push({ ref: s.id, code: s.code, name: s.name, kind: 'subscription', dept: s.dept || null, amount, debit: expenseAccount('subscription', selling(s.dept)), credit: s.cycle === 'yearly' ? '242' : '331' });
  }
  const byKey = {};
  for (const l of lines) {
    const k = `${l.debit}|${l.credit}`;
    byKey[k] = { debit: l.debit, credit: l.credit, amount: round((byKey[k]?.amount || 0) + l.amount, cur) };
  }
  const entries = Object.values(byKey).sort((a, b) => a.debit.localeCompare(b.debit) || a.credit.localeCompare(b.credit));
  return { lines, entries, total: round(lines.reduce((n, l) => n + l.amount, 0), cur) };
}

/** Accounting entries of a disposal */
export function disposalEntries(a, r, assetAccount) {
  const out = [];
  if (r.accumulated) out.push({ debit: accumulatedAccount(assetAccount), credit: assetAccount, amount: r.accumulated });
  if (r.nbv) out.push({ debit: '811', credit: assetAccount, amount: r.nbv });
  if (r.proceeds) out.push({ debit: '131', credit: '711', amount: r.proceeds });
  if (r.costs) out.push({ debit: '811', credit: '331', amount: r.costs });
  return out;
}

/** Warranty state */
export const warrantyLeft = (a) => (a.warranty?.until ? dayDiff(a.warranty.until) : null);
export const underWarranty = (a) => (warrantyLeft(a) ?? -1) >= 0;

/** CSV text (quoted, Excel-friendly with a BOM) */
export const toCsv = (rows) => '﻿' + rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
