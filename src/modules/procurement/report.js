// Purchasing analysis (pure): spend by vendor and month, open commitments, late orders, receiving performance, payables ageing.
// The store supplies how to total an order (`total(order)` in its own currency) and how to convert (`toBase(amount, currency)`).
import { bucketMonths, groupSum, monthKeys, topWithOther } from '../../platform/report/aggregate';
import { dayDiffISO } from '../../platform/report/dates';

const COMMITTED = ['sent', 'partial', 'received'];
const OPEN = ['approved', 'sent', 'partial'];
const AGEING = ['current', 'd30', 'd60', 'd90'];

/** Which ageing bucket a bill that is `late` days past due falls into */
export const ageBucket = (late) => (late <= 0 ? 'current' : late <= 30 ? 'd30' : late <= 60 ? 'd60' : 'd90');

/** The date goods first arrived on an order, or null */
export const firstReceipt = (o) => (o.receipts || []).map((r) => r.date).sort()[0] || null;

/**
 * orders, bills (already with balance and late days), requests; today as ISO day.
 * Committed spend counts orders that were sent to the vendor (sent, partial, received).
 */
export function procurementReport({ orders, bills, requests = [], total, toBase, today, topN = 5 }) {
  const val = (o) => toBase(total(o), o.currency);
  const committed = orders.filter((o) => COMMITTED.includes(o.status));
  const open = orders.filter((o) => OPEN.includes(o.status));
  const late = open.filter((o) => o.expectedDate && o.expectedDate < today).map((o) => ({ id: o.id, number: o.number, vendorName: o.vendorName, expectedDate: o.expectedDate, daysLate: dayDiffISO(o.expectedDate, today), value: val(o) })).sort((a, b) => b.daysLate - a.daysLate);

  const received = orders.filter((o) => firstReceipt(o));
  const leads = received.map((o) => dayDiffISO(o.orderDate, firstReceipt(o)));
  const onTime = received.filter((o) => o.expectedDate && firstReceipt(o) <= o.expectedDate).length;
  const withDue = received.filter((o) => o.expectedDate).length;

  const vendorSpend = groupSum(committed, (o) => o.vendorName, val);
  const months = monthKeys(12, today);

  const unpaid = bills.filter((b) => b.balance > 0);
  const ageing = Object.fromEntries(AGEING.map((k) => [k, { count: 0, value: 0 }]));
  for (const b of unpaid) {
    const g = ageing[ageBucket(b.late)];
    g.count += 1;
    g.value += toBase(b.balance, b.currency);
  }
  const owed = AGEING.reduce((s, k) => s + ageing[k].value, 0);

  const reqCount = (s) => requests.filter((r) => r.status === s).length;
  return {
    committed: committed.reduce((s, o) => s + val(o), 0),
    committedCount: committed.length,
    openValue: open.reduce((s, o) => s + val(o), 0),
    openCount: open.length,
    awaitingApproval: orders.filter((o) => o.status === 'pending').length,
    late,
    avgLead: leads.length ? Math.round(leads.reduce((s, x) => s + x, 0) / leads.length) : null,
    onTimeRate: withDue ? Math.round((onTime / withDue) * 100) : null,
    receivedCount: received.length,
    byVendor: topWithOther(vendorSpend, topN),
    vendorCount: vendorSpend.length,
    vendorTopShare: committed.length && vendorSpend.length ? Math.round((vendorSpend[0].value / vendorSpend.reduce((s, g) => s + g.value, 0)) * 100) : 0,
    months,
    spendByMonth: bucketMonths(committed, (o) => o.orderDate, val, months),
    owed,
    overdue: ageing.d30.value + ageing.d60.value + ageing.d90.value,
    ageing,
    unpaidCount: unpaid.length,
    requests: { pending: reqCount('pending'), approved: reqCount('approved'), ordered: reqCount('ordered'), rejected: reqCount('rejected') },
  };
}
