// Finance management report (pure): revenue, cash in and out, VAT position, receivables/payables ageing, collection speed.
// A management view built from invoices, receipts and vendor bills: the statutory books (ledger, trial balance, statements)
// are the accounting screens. Amounts are converted to the organization's currency with `toBase(amount, currency)`.
import { bucketMonths, groupSum, monthKeys, rangeStart } from '../../platform/report/aggregate';
import { dayDiffISO } from '../../platform/report/dates';
import { AGING, agingBucket } from './logic';

const lastPay = (inv) => inv.payments.map((p) => p.date).sort().at(-1) || null;

/**
 * invoices: with balance (see withBalance), payments, bills: with balance (billWithBalance), billPayments.
 * range: 'month' | 'quarter' | 'year' | '12m' | 'all'. Flows (revenue, cash) are within the range; balances are as of today.
 */
export function financeReport({ invoices, payments, bills, billPayments, toBase, today, range = 'year' }) {
  const from = rangeStart(range, today);
  const inRange = (d) => d >= from && d <= today;
  const issued = invoices.filter((i) => i.status === 'issued');
  const issuedIn = issued.filter((i) => inRange(i.issueDate));
  const net = (i) => toBase(i.totals.net, i.currency);
  const vat = (i) => toBase(i.totals.vat, i.currency);
  const billsIn = bills.filter((b) => inRange(b.date));
  const payIn = payments.filter((p) => inRange(p.date));
  const outIn = billPayments.filter((p) => inRange(p.date));

  const revenue = issuedIn.reduce((s, i) => s + net(i), 0);
  const invoiced = issuedIn.reduce((s, i) => s + toBase(i.total, i.currency), 0);
  const collected = payIn.reduce((s, p) => s + toBase(p.amount, p.currency), 0);
  const paidOut = outIn.reduce((s, p) => s + toBase(p.amount, p.currency), 0);
  const purchases = billsIn.reduce((s, b) => s + toBase(b.net ?? b.total - (b.vat || 0), b.currency), 0);
  const outputVat = issuedIn.reduce((s, i) => s + vat(i), 0);
  const inputVat = billsIn.reduce((s, b) => s + toBase(b.vat || 0, b.currency), 0);

  const arOpen = issued.filter((i) => i.balance > 0);
  const apOpen = bills.filter((b) => b.balance > 0);
  const ar = arOpen.reduce((s, i) => s + toBase(i.balance, i.currency), 0);
  const ap = apOpen.reduce((s, b) => s + toBase(b.balance, b.currency), 0);
  const arOverdue = arOpen.filter((i) => i.late > 0).reduce((s, i) => s + toBase(i.balance, i.currency), 0);
  const apOverdue = apOpen.filter((b) => b.late > 0).reduce((s, b) => s + toBase(b.balance, b.currency), 0);

  const ageing = (rows, amount) => Object.fromEntries(AGING.map(([k]) => [k, rows.filter((r) => agingBucket(r.late) === k).reduce((s, r) => s + amount(r), 0)]));

  // days from issue to the last receipt, on invoices that are fully paid
  const paidInvoices = issued.filter((i) => i.balance <= 0 && i.payments.length);
  const days = paidInvoices.map((i) => dayDiffISO(i.issueDate, lastPay(i))).filter((d) => d >= 0);
  const last90 = issued.filter((i) => i.issueDate > addBack(today, 90)).reduce((s, i) => s + toBase(i.total, i.currency), 0);

  const months = monthKeys(range === 'month' ? 1 : range === 'quarter' ? 3 : 12, today);
  const cashIn = bucketMonths(payments, (p) => p.date, (p) => toBase(p.amount, p.currency), months);
  const cashOut = bucketMonths(billPayments, (p) => p.date, (p) => toBase(p.amount, p.currency), months);

  return {
    from,
    kpi: {
      revenue,
      invoiced,
      collected,
      paidOut,
      netCash: collected - paidOut,
      purchases,
      margin: revenue - purchases,
      outputVat,
      inputVat,
      vatPayable: outputVat - inputVat,
      ar,
      ap,
      arOverdue,
      apOverdue,
      collectionRate: invoiced > 0 ? Math.round((collected / invoiced) * 100) : null,
      avgDaysToPay: days.length ? Math.round((days.reduce((s, d) => s + d, 0) / days.length) * 10) / 10 : null,
      dso: last90 > 0 ? Math.round((ar / last90) * 90) : null,
      openInvoices: arOpen.length,
      openBills: apOpen.length,
    },
    months,
    revenueByMonth: bucketMonths(issued, (i) => i.issueDate, net, months),
    purchasesByMonth: bucketMonths(bills, (b) => b.date, (b) => toBase(b.net ?? b.total - (b.vat || 0), b.currency), months),
    cashIn,
    cashOut,
    netCashByMonth: cashIn.map((v, k) => v - cashOut[k]),
    arAgeing: ageing(arOpen, (i) => toBase(i.balance, i.currency)),
    apAgeing: ageing(apOpen, (b) => toBase(b.balance, b.currency)),
    topDebtors: groupSum(arOpen, (i) => i.company, (i) => toBase(i.balance, i.currency)),
    topVendors: groupSum(apOpen, (b) => b.vendorName, (b) => toBase(b.balance, b.currency)),
    revenueByCustomer: groupSum(issuedIn, (i) => i.company, net),
  };
}

function addBack(iso, n) {
  const d = new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) - n * 864e5);
  return d.toISOString().slice(0, 10);
}

/** What a customer is late on: issued invoices with a balance past due, longest overdue first */
export const overdueOf = (invoices, company) => invoices.filter((i) => i.status === 'issued' && i.company === company && i.balance > 0 && i.late > 0).sort((a, b) => b.late - a.late || a.dueDate.localeCompare(b.dueDate));
