// Assets rules: straight-line depreciation and allocation, book value, disposals, subscriptions and the
// accounting lines of a period close (Circular 200 accounts).
import { describe, expect, it } from 'vitest';
import {
  accumulatedAt, accumulatedAccount, addMonths, addMonthsISO, amountIn, cycleCost, disposalEntries, disposalResult, expenseAccount,
  fullyDepreciated, monthlyCost, monthsBetween, nbvAt, periodLines, planEnd, rollSubscription, schedule, subscriptionCostIn, yearlyCost,
} from '../../src/modules/assets/logic';

const laptop = { id: 'a1', code: 'TS-1', name: 'Laptop', kind: 'fixed', category: 'c-it', dept: 'sales', cost: 36_000_000, plan: { start: '2026-01', months: 36, residual: 0 } };

describe('periods', () => {
  it('adds months across years', () => {
    expect(addMonths('2026-11', 3)).toBe('2027-02');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(monthsBetween('2025-12', '2026-03')).toBe(3);
  });
  it('keeps the day but clamps to the end of a short month', () => {
    expect(addMonthsISO('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsISO('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonthsISO('2026-03-15', 12)).toBe('2027-03-15');
  });
});

describe('straight-line schedule', () => {
  it('spreads cost less residual evenly over the months', () => {
    const s = schedule(laptop, 'VND');
    expect(s).toHaveLength(36);
    expect(s[0]).toEqual({ period: '2026-01', amount: 1_000_000, accumulated: 1_000_000, nbv: 35_000_000 });
    expect(s.at(-1)).toMatchObject({ period: '2028-12', accumulated: 36_000_000, nbv: 0 });
    expect(planEnd(laptop)).toBe('2028-12');
  });
  it('puts the rounding difference in the last month so the plan sums to the base exactly', () => {
    const a = { ...laptop, cost: 10_000_000, plan: { start: '2026-01', months: 3, residual: 0 } };
    expect(schedule(a, 'VND').map((x) => x.amount)).toEqual([3_333_333, 3_333_333, 3_333_334]);
    const usd = { ...laptop, cost: 1000, plan: { start: '2026-01', months: 3, residual: 100 } };
    const s = schedule(usd, 'USD');
    expect(s.map((x) => x.amount)).toEqual([300, 300, 300]);
    expect(s.at(-1).nbv).toBe(100);
  });
  it('reads accumulated depreciation, book value and the month amount', () => {
    expect(accumulatedAt(laptop, '2026-10', 'VND')).toBe(10_000_000);
    expect(nbvAt(laptop, '2026-10', 'VND')).toBe(26_000_000);
    expect(accumulatedAt(laptop, '2025-12', 'VND')).toBe(0);
    expect(amountIn(laptop, '2026-05', 'VND')).toBe(1_000_000);
    expect(amountIn(laptop, '2030-01', 'VND')).toBe(0);
    expect(fullyDepreciated(laptop, '2028-12')).toBe(true);
    expect(fullyDepreciated(laptop, '2028-11')).toBe(false);
  });
  it('stops before the month a posted disposal took the asset out', () => {
    const gone = { ...laptop, disposal: { status: 'posted', date: '2026-06-15' } };
    expect(schedule(gone, 'VND').map((x) => x.period)).toEqual(['2026-01', '2026-02', '2026-03', '2026-04', '2026-05']);
  });
  it('has no schedule for subscriptions or assets without a plan', () => {
    expect(schedule({ kind: 'subscription' }, 'VND')).toEqual([]);
    expect(schedule({ kind: 'fixed', cost: 5 }, 'VND')).toEqual([]);
  });
});

describe('disposal', () => {
  it('gain = proceeds − costs − book value', () => {
    const r = disposalResult(laptop, { proceeds: 30_000_000, costs: 1_000_000 }, '2026-10', 'VND');
    expect(r).toEqual({ accumulated: 10_000_000, nbv: 26_000_000, proceeds: 30_000_000, costs: 1_000_000, gain: 3_000_000 });
    expect(disposalResult(laptop, { proceeds: 0 }, '2026-10', 'VND').gain).toBe(-26_000_000);
  });
  it('writes the Circular 200 entries of a disposal', () => {
    const r = disposalResult(laptop, { proceeds: 30_000_000, costs: 1_000_000 }, '2026-10', 'VND');
    expect(disposalEntries(laptop, r, '2112')).toEqual([
      { debit: '2141', credit: '2112', amount: 10_000_000 },
      { debit: '811', credit: '2112', amount: 26_000_000 },
      { debit: '131', credit: '711', amount: 30_000_000 },
      { debit: '811', credit: '331', amount: 1_000_000 },
    ]);
  });
});

describe('accounts', () => {
  it('picks expense accounts by function and kind', () => {
    expect(expenseAccount('fixed', true)).toBe('6414');
    expect(expenseAccount('tool', false)).toBe('6423');
    expect(expenseAccount('subscription', false)).toBe('6427');
    expect(accumulatedAccount('2112')).toBe('2141');
    expect(accumulatedAccount('2135')).toBe('2143');
  });
});

describe('subscriptions', () => {
  const sub = { id: 's1', code: 'TB-1', name: 'Figma', cycle: 'monthly', billing: 'per_seat', price: 300_000, seats: 5, status: 'active', autoRenew: true, renewal: '2026-10-05', renewals: [], dept: 'design' };
  it('prices per seat and spreads yearly plans over 12 months', () => {
    expect(cycleCost(sub)).toBe(1_500_000);
    expect(monthlyCost(sub, 'VND')).toBe(1_500_000);
    expect(yearlyCost(sub, 'VND')).toBe(18_000_000);
    const y = { ...sub, cycle: 'yearly', billing: 'flat', price: 12_000_000 };
    expect(monthlyCost(y, 'VND')).toBe(1_000_000);
    expect(yearlyCost(y, 'VND')).toBe(12_000_000);
  });
  it('records every renewal that fell due when auto-renew is on', () => {
    const { sub: s, renewed, ended } = rollSubscription(sub, '2026-11-23', 'VND');
    expect(renewed.map((r) => r.date)).toEqual(['2026-10-05', '2026-11-05']);
    expect(renewed[0]).toMatchObject({ from: '2026-10-05', to: '2026-11-04', amount: 1_500_000, auto: true });
    expect(s.renewal).toBe('2026-12-05');
    expect(ended).toBeNull();
  });
  it('expires without auto-renew, ends a pending cancellation, and does nothing before the date', () => {
    expect(rollSubscription({ ...sub, autoRenew: false }, '2026-11-23', 'VND')).toMatchObject({ ended: 'expired', sub: { status: 'expired', endedOn: '2026-10-05' } });
    expect(rollSubscription({ ...sub, status: 'cancel_pending', assigned: ['u1'] }, '2026-11-23', 'VND')).toMatchObject({ ended: 'cancelled', sub: { status: 'cancelled', assigned: [] } });
    expect(rollSubscription(sub, '2026-10-04', 'VND').renewed).toEqual([]);
  });
  it('spreads a prepaid yearly renewal so the 12 months add up to what was paid', () => {
    const y = { ...sub, cycle: 'yearly', renewals: [{ from: '2026-01-10', date: '2026-01-10', amount: 1000 }] };
    const months = Array.from({ length: 14 }, (_, i) => subscriptionCostIn(y, addMonths('2026-01', i), 'VND'));
    expect(months.slice(0, 11).every((m) => m === 83)).toBe(true);
    expect(months[11]).toBe(87);
    expect(months.slice(12)).toEqual([0, 0]);
    expect(months.reduce((a, b) => a + b, 0)).toBe(1000);
  });
  it('books a monthly renewal in the month it was paid', () => {
    const m = { ...sub, renewals: [{ from: '2026-11-05', date: '2026-11-05', amount: 1_500_000 }] };
    expect(subscriptionCostIn(m, '2026-11', 'VND')).toBe(1_500_000);
    expect(subscriptionCostIn(m, '2026-12', 'VND')).toBe(0);
  });
});

describe('period close', () => {
  it('builds lines and balanced entries for depreciation, tool allocation and subscriptions', () => {
    const tool = { id: 'a2', code: 'CC-1', name: 'Chair', kind: 'tool', category: 'c-f', dept: 'ops', cost: 2_400_000, plan: { start: '2026-11', months: 12, residual: 0 } };
    const disposed = { ...laptop, id: 'a3', status: 'disposed', disposal: { status: 'posted', date: '2026-09-01' } };
    const s = { id: 's1', code: 'TB-1', name: 'Zoom', cycle: 'monthly', renewals: [{ from: '2026-11-02', date: '2026-11-02', amount: 500_000 }], dept: 'ops' };
    const r = periodLines({ assets: [laptop, tool, disposed], subs: [s], categories: [{ id: 'c-it', account: '2112' }], period: '2026-11', cur: 'VND', selling: (d) => d === 'sales' });
    expect(r.lines.map((l) => [l.code, l.debit, l.credit, l.amount])).toEqual([
      ['TS-1', '6414', '2141', 1_000_000],
      ['CC-1', '6423', '242', 200_000],
      ['TB-1', '6427', '331', 500_000],
    ]);
    expect(r.total).toBe(1_700_000);
    expect(r.entries.reduce((n, e) => n + e.amount, 0)).toBe(r.total);
  });
});
