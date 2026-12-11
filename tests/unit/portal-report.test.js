import { describe, expect, it } from 'vitest';
import { ageBucket, portalReport } from '../../src/modules/portal/report';

const asOf = '2026-11-23';
const vvs = {
  asOf,
  prices: { starter: { crm: 100 }, business: { crm: 200 } },
  settings: { yearlyMonths: 10, vat: 10 },
  coupons: [],
  subscriptions: [
    { id: 's1', tenantId: 'a', plan: 'business', period: 'month', status: 'active' },
    { id: 's2', tenantId: 'b', plan: 'starter', period: 'month', status: 'past_due' },
    { id: 's3', tenantId: 'c', plan: 'starter', period: 'month', status: 'trial', trialEnds: '2026-12-01' },
    { id: 's4', tenantId: 'd', plan: 'starter', period: 'month', status: 'suspended' },
  ],
  invoices: [
    { id: 'i1', tenantId: 'a', status: 'paid', total: 1000, issueDate: '2026-10-01', due: '2026-10-15' },
    { id: 'i2', tenantId: 'b', status: 'issued', total: 500, issueDate: '2026-10-01', due: '2026-10-15' }, // 39 days late
    { id: 'i3', tenantId: 'b', status: 'issued', total: 300, issueDate: '2026-11-01', due: '2026-11-15' }, // 8 days late
    { id: 'i4', tenantId: 'a', status: 'issued', total: 200, issueDate: '2026-11-20', due: '2026-12-05' }, // not due
    { id: 'i5', tenantId: 'a', status: 'void', total: 9999, issueDate: '2026-11-02', due: '2026-11-16' },
    { id: 'i6', tenantId: 'a', status: 'paid', total: 700, issueDate: '2026-05-01', due: '2026-05-15' }, // outside 90 days
  ],
  payments: [{ id: 'p1', invoiceId: 'i1', amount: 1000, paidAt: '2026-10-14' }, { id: 'p2', invoiceId: 'i2', amount: 100, paidAt: '2026-11-05' }, { id: 'p3', invoiceId: 'i6', amount: 700, paidAt: '2026-05-10' }],
};
const mod = (seats) => [{ id: 'crm', licensed: true, seats }, { id: 'admin', licensed: true, seats: 0 }];
const user = (id, status = 'active') => ({ id, status, access: { crm: 'x' } });
const tenants = [{ id: 'vvs', name: 'VVS' }, ...['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase(), status: id === 'd' ? 'suspended' : id === 'c' ? 'trial' : 'active' }))];
const data = {
  a: { modules: mod(5), users: [user('1'), user('2'), user('3')] },
  b: { modules: mod(2), users: [user('1'), user('2', 'suspended')] },
  c: { modules: mod(3), users: [user('1')] },
  d: { modules: mod(4), users: [] },
};
const r = portalReport({ vvs, tenants, data });

describe('portalReport', () => {
  it('buckets late days', () => {
    expect([0, -2, 1, 30, 31, 60, 61].map(ageBucket)).toEqual(['current', 'current', 'd30', 'd30', 'd60', 'd60', 'd90']);
  });
  it('leaves the host out and prices paying subscriptions only', () => {
    expect(r.customers).toBe(4);
    // a: business crm 200 × 5 seats = 1000; b: starter crm 100 × 2 = 200; trial and suspended pay nothing
    expect(r.rows.find((x) => x.id === 'a').mrr).toBe(1000);
    expect(r.rows.find((x) => x.id === 'b').mrr).toBe(200);
    expect(r.mrr).toBe(1200);
    expect(r.arr).toBe(14400);
    expect(r.payingCount).toBe(2);
    expect(r.arpa).toBe(600);
  });
  it('splits recurring revenue by plan and ranks customers', () => {
    expect(r.mrrByPlan.map((g) => [g.key, g.value])).toEqual([['business', 1000], ['starter', 200]]);
    expect(r.topCustomers.map((g) => g.key)).toEqual(['A', 'B']);
    expect(r.topShare).toBe(83);
  });
  it('compares seats in use with seats sold', () => {
    expect(r.seats).toBe(14);
    expect(r.seatsUsed).toBe(5); // suspended people do not count
    expect(r.seatUse).toBe(36);
  });
  it('ages what customers still owe', () => {
    expect(r.ageing.current).toEqual({ count: 1, value: 200 });
    expect(r.ageing.d30).toEqual({ count: 1, value: 300 });
    expect(r.ageing.d60).toEqual({ count: 1, value: 400 }); // 500 less the 100 paid
    expect(r.outstanding).toBe(900);
    expect(r.overdue).toBe(700);
  });
  it('bills and collects by month, and rates collection over 90 days', () => {
    const i = (m) => r.months.indexOf(m);
    expect(r.billedByMonth[i('2026-10')]).toBe(1500);
    expect(r.billedByMonth[i('2026-11')]).toBe(500); // the void invoice is left out
    expect(r.collectedByMonth[i('2026-10')]).toBe(1000);
    expect(r.billed90).toBe(1000 + 500 + 300 + 200);
    expect(r.collected90).toBe(1100);
    expect(r.collectionRate).toBe(55);
  });
  it('lists trials and customers that need a call', () => {
    expect(r.trials.map((x) => [x.id, x.daysLeft])).toEqual([['c', 8]]);
    expect(r.atRisk.map((x) => x.id)).toEqual(['b', 'd']);
  });
  it('copes with an empty platform', () => {
    const e = portalReport({ vvs: { ...vvs, invoices: [], payments: [], subscriptions: [] }, tenants: [{ id: 'vvs' }], data: {} });
    expect(e.arpa).toBeNull();
    expect(e.collectionRate).toBeNull();
    expect(e.seatUse).toBe(0);
  });
});
