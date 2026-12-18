import { describe, expect, it } from 'vitest';
import { breaches, hoursBetween, orderCost, pmDue, reliability, slope, stepsToLimit, triggered } from '../../src/modules/maintenance/logic';

describe('preventive maintenance due dates', () => {
  const asset = { meterHours: 4900, runHoursPerDay: 10 };
  it('calendar rule', () => {
    expect(pmDue({ every: { days: 90 }, lastDone: '2026-09-01', lead: 7 }, asset, '2026-11-23')).toMatchObject({ due: '2026-11-30', days: 7, status: 'soon', by: 'calendar' });
    expect(pmDue({ every: { days: 30 }, lastDone: '2026-09-01' }, asset, '2026-11-23')).toMatchObject({ status: 'overdue', days: -53 });
    expect(pmDue({ every: { days: 180 }, lastDone: '2026-11-01', lead: 7 }, asset, '2026-11-23').status).toBe('ok');
  });
  it('meter rule converts running hours to a date', () => {
    // 5000 h interval, 4900 − 0 done → 100 h left → 10 days at 10 h/day
    expect(pmDue({ every: { hours: 5000 }, lastHours: 0, lastDone: '2026-01-01' }, asset, '2026-11-23')).toMatchObject({ due: '2026-12-03', by: 'meter' });
  });
  it('the earlier of the two rules wins; no rule means none', () => {
    const r = pmDue({ every: { days: 365, hours: 5000 }, lastHours: 0, lastDone: '2026-11-01' }, asset, '2026-11-23');
    expect(r.by).toBe('meter');
    expect(pmDue({ every: {}, lastDone: '2026-11-01' }, asset, '2026-11-23').status).toBe('none');
  });
});

describe('reliability', () => {
  it('MTBF, MTTR and availability', () => {
    const f = [{ reportedAt: '2026-11-02T08:00', doneAt: '2026-11-02T12:00', downMin: 240 }, { reportedAt: '2026-11-15T09:00', doneAt: '2026-11-15T11:00', downMin: 120 }];
    const r = reliability({ failures: f, operatingHours: 200 });
    expect(r.failures).toBe(2);
    expect(r.downHours).toBe(6);
    expect(r.mtbf).toBe(97); // (200 − 6) / 2
    expect(r.mttr).toBe(3); // (4 + 2) / 2
    expect(r.availability).toBe(97);
  });
  it('has no MTBF without a failure', () => {
    expect(reliability({ failures: [], operatingHours: 100 })).toMatchObject({ mtbf: null, mttr: null, availability: 100 });
    expect(hoursBetween('2026-11-02T08:00', '2026-11-02T09:30')).toBe(1.5);
  });
});

describe('threshold rules', () => {
  const rules = [{ id: 'r1', asset: 'a1', metric: 'vibration', op: '>', value: 8 }, { id: 'r2', asset: 'a1', metric: 'temp', op: '>', value: 85 }, { id: 'r3', asset: 'a1', metric: 'pressure', op: '<', value: 2, active: false }];
  it('compares in both directions', () => {
    expect(breaches(rules[0], 8.1)).toBe(true);
    expect(breaches(rules[0], 8)).toBe(false);
    expect(breaches({ op: '<', value: 2 }, 1.9)).toBe(true);
  });
  it('fires once per open order and ignores inactive rules', () => {
    const open = new Set();
    expect(triggered({ rules, asset: 'a1', metric: 'vibration', value: 9, openKeys: open }).map((r) => r.id)).toEqual(['r1']);
    expect(triggered({ rules, asset: 'a1', metric: 'vibration', value: 9, openKeys: new Set(['a1|r1']) })).toEqual([]);
    expect(triggered({ rules, asset: 'a1', metric: 'pressure', value: 1, openKeys: open })).toEqual([]);
    expect(triggered({ rules, asset: 'a2', metric: 'vibration', value: 9, openKeys: open })).toEqual([]);
  });
});

describe('trend', () => {
  it('slope and steps to the limit', () => {
    expect(slope([1, 2, 3, 4])).toBeCloseTo(1, 6);
    expect(slope([1, 2])).toBeNull();
    expect(stepsToLimit([5, 6, 7, 8], 12)).toBe(4);
    expect(stepsToLimit([8, 7, 6, 5], 12)).toBeNull();
    expect(stepsToLimit([5, 6, 7, 13], 12)).toBe(0);
    expect(stepsToLimit([9, 8, 7, 6], 3, '<')).toBe(3);
  });
  it('order cost', () => {
    expect(orderCost({ laborHours: 2, parts: [{ qty: 2, cost: 100 }] }, 50)).toBe(300);
  });
});
