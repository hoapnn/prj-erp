import { describe, expect, it } from 'vitest';
import { financeReport, overdueOf } from '../../src/modules/finance/report';
import { billWithBalance, withBalance } from '../../src/modules/finance/logic';

const TODAY = '2026-11-23';
const L = (qty, price, vat = '10') => ({ id: 'l', name: 'x', unit: 'u', qty, price, discount: 0, vat });
const inv = (id, company, issueDate, dueDate, lines, status = 'issued') => ({ id, number: id, company, status, currency: 'USD', issueDate, dueDate, lines });
const invoices = [
  inv('i1', 'A', '2026-10-10', '2026-11-09', [L(10, 100)]), // net 1000, vat 100, total 1100, paid 1100 on 2026-10-30 (20 days)
  inv('i2', 'A', '2026-11-03', '2026-11-18', [L(1, 2000)]), // net 2000, vat 200, total 2200, paid 200: 2000 left, 5 days late
  inv('i3', 'B', '2026-11-20', '2026-12-20', [L(1, 500)]), // net 500, vat 50, open, not due
  inv('i4', 'B', '2026-11-01', '2026-11-30', [L(1, 999)], 'draft'),
];
const payments = [
  { id: 'p1', invoice: 'i1', date: '2026-10-30', amount: 1100, currency: 'USD' },
  { id: 'p2', invoice: 'i2', date: '2026-11-10', amount: 200, currency: 'USD' },
];
const withB = invoices.map((i) => withBalance(i, payments));
const rawBills = [
  { id: 'b1', vendorName: 'V1', currency: 'USD', date: '2026-11-05', dueDate: '2026-11-15', total: 660, net: 600, vat: 60, lines: [] },
  { id: 'b2', vendorName: 'V2', currency: 'USD', date: '2026-10-02', dueDate: '2026-12-02', total: 330, net: 300, vat: 30, lines: [] },
];
const billPayments = [{ id: 'bp1', bill: 'b1', date: '2026-11-12', amount: 160, currency: 'USD' }];
const bills = rawBills.map((b) => billWithBalance(b, billPayments));
const run = (range) => financeReport({ invoices: withB, payments, bills, billPayments, toBase: (a) => a, today: TODAY, range });

describe('financeReport', () => {
  const r = run('year');
  it('adds up revenue, VAT and purchases of the range', () => {
    expect(r.kpi.revenue).toBe(3500); // drafts left out
    expect(r.kpi.invoiced).toBe(1100 + 2200 + 550);
    expect(r.kpi.outputVat).toBe(350);
    expect(r.kpi.purchases).toBe(900);
    expect(r.kpi.inputVat).toBe(90);
    expect(r.kpi.vatPayable).toBe(260);
    expect(r.kpi.margin).toBe(2600);
  });
  it('tracks cash in, out and the net', () => {
    expect(r.kpi.collected).toBe(1300);
    expect(r.kpi.paidOut).toBe(160);
    expect(r.kpi.netCash).toBe(1140);
    expect(r.netCashByMonth.at(-1)).toBe(200 - 160); // November
    expect(r.netCashByMonth.at(-2)).toBe(1100); // October
  });
  it('knows what is owed and what is late', () => {
    expect(r.kpi.ar).toBe(2000 + 550);
    expect(r.kpi.arOverdue).toBe(2000);
    expect(r.kpi.ap).toBe(500 + 330);
    expect(r.kpi.apOverdue).toBe(500);
    expect(r.arAgeing.current).toBe(550);
    expect(r.arAgeing.d30).toBe(2000);
    expect(r.apAgeing.d30).toBe(500);
    expect(r.topDebtors.map((g) => [g.key, g.value])).toEqual([['A', 2000], ['B', 550]]);
  });
  it('measures collection speed', () => {
    expect(r.kpi.collectionRate).toBe(Math.round((1300 / 3850) * 100));
    expect(r.kpi.avgDaysToPay).toBe(20);
    expect(r.kpi.dso).toBe(Math.round((2550 / 3850) * 90));
  });
  it('honours the range for flows but not for balances', () => {
    const m = run('month');
    expect(m.kpi.revenue).toBe(2500); // November invoices
    expect(m.kpi.collected).toBe(200);
    expect(m.kpi.ar).toBe(r.kpi.ar);
    expect(m.months).toEqual(['2026-11']);
  });
  it('converts other currencies with toBase', () => {
    const vnd = financeReport({ invoices: withB, payments, bills, billPayments, toBase: (a, c) => (c === 'USD' ? a * 25000 : a), today: TODAY, range: 'year' });
    expect(vnd.kpi.revenue).toBe(3500 * 25000);
  });
  it('has no ratios when there is nothing to divide', () => {
    const empty = financeReport({ invoices: [], payments: [], bills: [], billPayments: [], toBase: (a) => a, today: TODAY });
    expect(empty.kpi.collectionRate).toBe(null);
    expect(empty.kpi.avgDaysToPay).toBe(null);
    expect(empty.kpi.dso).toBe(null);
  });
});

describe('overdueOf', () => {
  it('lists only the late, unpaid invoices of one customer, longest first', () => {
    expect(overdueOf(withB, 'A').map((i) => i.id)).toEqual(['i2']);
    expect(overdueOf(withB, 'B')).toEqual([]);
    expect(overdueOf(withB, 'Nobody')).toEqual([]);
  });
});
