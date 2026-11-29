// Pure receivable and payable rules of the Finance module: invoice and bill balances, their state on a day and the
// aging buckets. No React or storage here, so unit tests and the backend can share them.
import { dayDiff } from '../../platform/format';
import { lineTotals } from '../../ui/lines';

export const INVOICE_STATUS = {
  draft: ['finance.status.draft', 'grey'],
  open: ['finance.status.open', 'blue'],
  partial: ['finance.status.partial', 'violet'],
  overdue: ['finance.status.overdue', 'red'],
  paid: ['finance.status.paid', 'green'],
  void: ['finance.status.void', 'grey'],
};
export const round = (n, cur) => (cur === 'VND' ? Math.round(n) : Math.round(n * 100) / 100);

/** An invoice with what's been paid, what's left and where it stands today */
export function withBalance(inv, payments) {
  const x = lineTotals(inv.lines);
  const mine = payments.filter((p) => p.invoice === inv.id);
  const paid = round(mine.reduce((s, p) => s + p.amount, 0), inv.currency);
  const balance = round(Math.max(0, x.total - paid), inv.currency);
  const late = inv.status === 'issued' && balance > 0 ? -dayDiff(inv.dueDate) : 0;
  const status = inv.status !== 'issued' ? inv.status : balance <= 0 ? 'paid' : late > 0 ? 'overdue' : paid > 0 ? 'partial' : 'open';
  return { ...inv, totals: x, total: round(x.total, inv.currency), paid, balance, late, state: status, payments: mine };
}

export const paidOf = (b, billPayments) => round(billPayments.filter((p) => p.bill === b.id).reduce((s, p) => s + p.amount, 0), b.currency);
/** A vendor bill with what's been paid, what's left and where it stands today */
export function billWithBalance(b, billPayments) {
  const paid = paidOf(b, billPayments);
  const balance = round(Math.max(0, b.total - paid), b.currency);
  const late = balance > 0 ? -dayDiff(b.dueDate) : 0;
  return { ...b, paid, balance, late, state: balance <= 0 ? 'paid' : late > 0 ? 'overdue' : paid > 0 ? 'partial' : 'open', payments: billPayments.filter((p) => p.bill === b.id) };
}
export const AGING = [
  ['current', (d) => d <= 0],
  ['d30', (d) => d > 0 && d <= 30],
  ['d60', (d) => d > 30 && d <= 60],
  ['d90', (d) => d > 60 && d <= 90],
  ['d90p', (d) => d > 90],
];
export const agingBucket = (late) => AGING.find(([, f]) => f(late))[0];

