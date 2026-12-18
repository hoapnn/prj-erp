// VVS portal analysis (pure): recurring revenue by plan and customer, billing and collection by month, receivables
// ageing, seat use, and the customers that need a call (trials ending, suspended, past due).
import { balanceOf, invStatus, daysOverdue, quote, subOf } from '../../platform/billing';
import { bucketMonths, groupSum, monthKeys, share, topWithOther } from '../../platform/report/aggregate';
import { dayDiffISO, plusDays } from '../../platform/report/dates';

export const AGEING = ['current', 'd30', 'd60', 'd90'];
export const ageBucket = (late) => (late <= 0 ? 'current' : late <= 30 ? 'd30' : late <= 60 ? 'd60' : 'd90');

/** vvs: the platform's billing state; tenants and per-tenant ERP data as the portal keeps them; asOf as ISO day */
export function portalReport({ vvs, tenants, data, asOf = vvs.asOf, topN = 5 }) {
  const customers = tenants.filter((x) => x.id !== 'vvs' && data[x.id]);
  const rows = customers.map((x) => {
    const erp = data[x.id];
    const sub = subOf(vvs, x.id);
    const lic = erp.modules.filter((m) => m.licensed && m.id !== 'admin');
    const seats = lic.reduce((a, m) => a + (m.seats || 0), 0);
    const used = lic.reduce((a, m) => a + erp.users.filter((u) => u.status !== 'suspended' && u.access?.[m.id]).length, 0);
    const paying = !!sub && ['active', 'past_due'].includes(sub.status);
    const owed = vvs.invoices.filter((i) => i.tenantId === x.id && i.status === 'issued').reduce((s, i) => s + balanceOf(vvs, i), 0);
    return { id: x.id, name: x.name, status: x.status, plan: sub?.plan || null, subStatus: sub?.status || null, mrr: paying ? quote(vvs, sub, erp.modules).mrr : 0, seats, used, owed, trialEnds: sub?.status === 'trial' ? sub.trialEnds : null };
  });
  const mrr = rows.reduce((s, r) => s + r.mrr, 0);

  const open = vvs.invoices.filter((i) => i.status === 'issued');
  const ageing = Object.fromEntries(AGEING.map((k) => [k, { count: 0, value: 0 }]));
  for (const i of open) {
    const g = ageing[ageBucket(daysOverdue(i, asOf))];
    g.count += 1;
    g.value += balanceOf(vvs, i);
  }
  const outstanding = AGEING.reduce((s, k) => s + ageing[k].value, 0);

  const months = monthKeys(12, asOf);
  const billable = vvs.invoices.filter((i) => i.status !== 'void' && i.status !== 'draft');
  const from = plusDays(asOf, -90);
  const billed90 = billable.filter((i) => i.issueDate > from && i.issueDate <= asOf).reduce((s, i) => s + i.total, 0);
  const collected90 = vvs.payments.filter((p) => p.paidAt > from && p.paidAt <= asOf).reduce((s, p) => s + p.amount, 0);

  const byMrr = groupSum(rows.filter((r) => r.mrr > 0), (r) => r.name, (r) => r.mrr);
  const trials = rows.filter((r) => r.trialEnds).map((r) => ({ ...r, daysLeft: dayDiffISO(asOf, r.trialEnds) })).sort((a, b) => a.daysLeft - b.daysLeft);
  return {
    customers: rows.length,
    rows,
    mrr,
    arr: mrr * 12,
    arpa: rows.filter((r) => r.mrr > 0).length ? Math.round(mrr / rows.filter((r) => r.mrr > 0).length) : null,
    payingCount: rows.filter((r) => r.mrr > 0).length,
    mrrByPlan: groupSum(rows.filter((r) => r.mrr > 0), (r) => r.plan, (r) => r.mrr),
    topCustomers: topWithOther(byMrr, topN),
    topShare: mrr && byMrr.length ? share(byMrr[0].value, mrr) : 0,
    seats: rows.reduce((s, r) => s + r.seats, 0),
    seatsUsed: rows.reduce((s, r) => s + r.used, 0),
    seatUse: share(rows.reduce((s, r) => s + r.used, 0), rows.reduce((s, r) => s + r.seats, 0)),
    ageing,
    outstanding,
    overdue: outstanding - ageing.current.value,
    months,
    billedByMonth: bucketMonths(billable, (i) => i.issueDate, (i) => i.total, months),
    collectedByMonth: bucketMonths(vvs.payments, (p) => p.paidAt, (p) => p.amount, months),
    billed90,
    collected90,
    collectionRate: billed90 ? Math.round((collected90 / billed90) * 100) : null,
    trials,
    atRisk: rows.filter((r) => r.status === 'suspended' || r.subStatus === 'past_due' || r.owed > 0 && open.some((i) => i.tenantId === r.id && invStatus(i, asOf) === 'overdue')).sort((a, b) => b.owed - a.owed),
  };
}
