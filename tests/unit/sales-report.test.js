import { describe, expect, it } from 'vitest';
import { completedOn, primaryCurrency, salesReport } from '../../src/modules/sales/report';
import { dayDiffISO, plusDays } from '../../src/platform/report/dates';

const L = (qty, price, delivered = 0, discount = 0, name = 'Item') => ({ id: Math.random().toString(36), name, qty, price, discount, vat: '10', delivered });
const O = (o) => ({ currency: 'USD', owner: 'ava', deliveries: [], ...o });
const TODAY = '2026-11-23';

const orders = [
  O({ id: 1, company: 'A', status: 'delivered', orderDate: '2026-10-14', deliveryDate: '2026-10-20', lines: [L(10, 100, 10, 0, 'Licence')], deliveries: [{ date: '2026-10-19', deliveredAt: '2026-10-20' }] }),
  O({ id: 2, company: 'A', status: 'delivered', orderDate: '2026-11-03', deliveryDate: '2026-11-05', lines: [L(2, 500, 2, 10, 'Training')], deliveries: [{ date: '2026-11-06', deliveredAt: '2026-11-08' }] }),
  O({ id: 3, company: 'B', owner: 'marcus', status: 'confirmed', orderDate: '2026-11-18', deliveryDate: '2026-11-20', lines: [L(4, 50, 0, 0, 'Licence')] }),
  O({ id: 4, company: 'C', status: 'draft', orderDate: '2026-11-21', deliveryDate: '2026-12-01', lines: [L(1, 300)] }),
  O({ id: 5, company: 'D', status: 'cancelled', orderDate: '2026-11-02', deliveryDate: '2026-11-09', lines: [L(1, 999)] }),
  O({ id: 6, company: 'E', currency: 'VND', status: 'confirmed', orderDate: '2026-11-10', deliveryDate: '2026-11-30', lines: [L(1, 5e6)] }),
];

describe('sales report', () => {
  const r = salesReport(orders, { range: 'year', today: TODAY });
  it('picks the currency with the most booked value and skips the others', () => {
    expect(primaryCurrency(orders)).toBe('VND'); // 5,000,000 beats 1,000+900+200
    expect(salesReport(orders, { range: 'year', today: TODAY, currency: 'USD' }).skipped).toBe(1);
  });
  const usd = salesReport(orders, { range: 'year', today: TODAY, currency: 'USD' });
  it('books confirmed, delivering and delivered orders only', () => {
    expect(usd.kpi.bookedCount).toBe(3);
    expect(usd.kpi.bookedNet).toBe(1000 + 900 + 200);
    expect(usd.kpi.avgOrder).toBeCloseTo(2100 / 3);
  });
  it('keeps drafts as pipeline and counts cancellations', () => {
    expect(usd.kpi.pipelineNet).toBe(300);
    expect(usd.kpi.cancelledCount).toBe(1);
    expect(usd.kpi.cancelRate).toBe(25);
  });
  it('measures delivery: fill rate, on-time share, lead time, overdue', () => {
    expect(usd.kpi.fillRate).toBe(Math.round((12 / 16) * 100));
    expect(usd.kpi.onTimeRate).toBe(50); // order 1 on time, order 2 two days late
    expect(usd.kpi.avgLeadDays).toBe((6 + 5) / 2);
    expect(usd.kpi.openCount).toBe(1);
    expect(usd.kpi.overdueCount).toBe(1);
  });
  it('splits by month, customer, product and owner', () => {
    expect(usd.months.at(-1)).toBe('2026-11');
    expect(usd.byMonth.at(-1)).toBe(900 + 200);
    expect(usd.byMonth.at(-2)).toBe(1000);
    expect(usd.byCustomer.map((g) => [g.key, g.value])).toEqual([['A', 1900], ['B', 200]]);
    expect(usd.byProduct[0]).toMatchObject({ key: 'Licence', value: 1200, qty: 14 });
    expect(usd.byOwner.map((g) => g.key)).toEqual(['ava', 'marcus']);
  });
  it('honours the range', () => {
    const month = salesReport(orders, { range: 'month', today: TODAY, currency: 'USD' });
    expect(month.kpi.bookedCount).toBe(2);
    expect(month.months).toEqual(['2026-11']);
    expect(r.kpi.bookedCount).toBeGreaterThan(0);
  });
  it('reads the completion day and date differences', () => {
    expect(completedOn(orders[1])).toBe('2026-11-08');
    expect(completedOn(orders[2])).toBe(null);
    expect(dayDiffISO('2026-10-31', '2026-11-02')).toBe(2);
    expect(plusDays('2026-12-30', 3)).toBe('2027-01-02');
  });
  it('has no rate when nothing was delivered', () => {
    const none = salesReport([orders[2]], { range: 'year', today: TODAY });
    expect(none.kpi.onTimeRate).toBe(null);
    expect(none.kpi.avgLeadDays).toBe(null);
  });
});
