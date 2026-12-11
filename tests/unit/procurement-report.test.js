import { describe, expect, it } from 'vitest';
import { ageBucket, firstReceipt, procurementReport } from '../../src/modules/procurement/report';

const total = (o) => o.lines.reduce((s, l) => s + l.qty * l.price, 0);
const toBase = (v, cur) => (cur === 'USD' ? v * 25000 : v);
const po = (id, vendorName, status, orderDate, expectedDate, lines, receipts = [], currency = 'VND') => ({ id, number: id.toUpperCase(), vendorName, status, orderDate, expectedDate, currency, lines, receipts });
const orders = [
  po('p1', 'Alpha', 'received', '2026-10-05', '2026-10-12', [{ qty: 2, price: 1000 }], [{ date: '2026-10-10' }]),
  po('p2', 'Alpha', 'sent', '2026-11-01', '2026-11-10', [{ qty: 1, price: 3000 }]), // late (today 2026-11-23)
  po('p3', 'Beta', 'partial', '2026-11-15', '2026-12-01', [{ qty: 1, price: 2 }], [{ date: '2026-11-20' }], 'USD'),
  po('p4', 'Beta', 'draft', '2026-11-20', '2026-11-30', [{ qty: 9, price: 9 }]),
  po('p5', 'Gamma', 'pending', '2026-11-22', null, [{ qty: 1, price: 500 }]),
  po('p6', 'Gamma', 'received', '2026-09-01', '2026-09-05', [{ qty: 1, price: 400 }], [{ date: '2026-09-09' }]), // delivered late
];
const bills = [
  { balance: 100, currency: 'VND', late: 0 },
  { balance: 200, currency: 'VND', late: 12 },
  { balance: 1, currency: 'USD', late: 45 },
  { balance: 0, currency: 'VND', late: 0 },
  { balance: 300, currency: 'VND', late: 120 },
];
const r = procurementReport({ orders, bills, requests: [{ status: 'pending' }, { status: 'ordered' }, { status: 'pending' }], total, toBase, today: '2026-11-23', topN: 2 });

describe('procurementReport', () => {
  it('buckets late days into ageing', () => {
    expect([0, -3, 1, 30, 31, 60, 61, 400].map(ageBucket)).toEqual(['current', 'current', 'd30', 'd30', 'd60', 'd60', 'd90', 'd90']);
  });
  it('finds the first receipt', () => {
    expect(firstReceipt({ receipts: [{ date: '2026-02-02' }, { date: '2026-01-01' }] })).toBe('2026-01-01');
    expect(firstReceipt({ receipts: [] })).toBeNull();
  });
  it('counts only orders sent to the vendor as committed spend', () => {
    // p1 2000 + p2 3000 + p3 2 USD = 50000 + p6 400
    expect(r.committed).toBe(2000 + 3000 + 50000 + 400);
    expect(r.committedCount).toBe(4);
    expect(r.awaitingApproval).toBe(1);
  });
  it('sums open commitments and lists late orders', () => {
    expect(r.openValue).toBe(3000 + 50000);
    expect(r.openCount).toBe(2);
    expect(r.late.map((x) => [x.number, x.daysLate])).toEqual([['P2', 13]]);
  });
  it('measures lead time and on-time receiving', () => {
    // p1 5 days, p3 5 days, p6 8 days → 6
    expect(r.avgLead).toBe(6);
    // p1 on time (10 <= 12), p3 on time (20 <= 12-01), p6 late
    expect(r.onTimeRate).toBe(67);
    expect(r.receivedCount).toBe(3);
  });
  it('ranks vendors, folds the rest and reports concentration', () => {
    expect(r.byVendor.map((g) => [g.key, g.value])).toEqual([['Beta', 50000], ['Alpha', 5000], ['Gamma', 400]].slice(0, 2).concat([['…', 400]]));
    expect(r.vendorCount).toBe(3);
    expect(r.vendorTopShare).toBe(Math.round((50000 / 55400) * 100));
  });
  it('spreads spend over twelve months', () => {
    expect(r.months).toHaveLength(12);
    expect(r.spendByMonth[r.months.indexOf('2026-11')]).toBe(53000);
    expect(r.spendByMonth[r.months.indexOf('2026-10')]).toBe(2000);
  });
  it('ages the unpaid bills and ignores paid ones', () => {
    expect(r.unpaidCount).toBe(4);
    expect(r.ageing.current).toEqual({ count: 1, value: 100 });
    expect(r.ageing.d30).toEqual({ count: 1, value: 200 });
    expect(r.ageing.d60).toEqual({ count: 1, value: 25000 });
    expect(r.ageing.d90).toEqual({ count: 1, value: 300 });
    expect(r.owed).toBe(25600);
    expect(r.overdue).toBe(25500);
  });
  it('counts requests by stage and copes with nothing at all', () => {
    expect(r.requests).toEqual({ pending: 2, approved: 0, ordered: 1, rejected: 0 });
    const e = procurementReport({ orders: [], bills: [], total, toBase, today: '2026-11-23' });
    expect(e.avgLead).toBeNull();
    expect(e.onTimeRate).toBeNull();
    expect(e.vendorTopShare).toBe(0);
    expect(e.owed).toBe(0);
  });
});
