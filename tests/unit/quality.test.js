import { describe, expect, it } from 'vitest';
import { aqlPlan, capability, coaLines, consecutiveRejects, judge, outOfSpec, ppm, signals, xbarR } from '../../src/modules/quality/logic';

describe('AQL sampling plans (general level II, normal)', () => {
  it('matches the well-known plans for a lot of 1000', () => {
    expect(aqlPlan(1000, 1)).toEqual({ sample: 80, ac: 2, re: 3, full: false });
    expect(aqlPlan(1000, 2.5)).toEqual({ sample: 80, ac: 5, re: 6, full: false });
    expect(aqlPlan(1000, 4)).toEqual({ sample: 80, ac: 7, re: 8, full: false });
    expect(aqlPlan(1000, 0.65)).toEqual({ sample: 80, ac: 1, re: 2, full: false });
  });
  it('other lot sizes', () => {
    expect(aqlPlan(2000, 1)).toMatchObject({ sample: 125, ac: 3, re: 4 });
    expect(aqlPlan(300, 1)).toEqual({ sample: 50, ac: 1, re: 2, full: false });
  });
  it('moves to the first sample that allows an accept number when the table has an arrow', () => {
    // lot 100 → letter F (20); at AQL 1.0 the first accept-0 cell is at 32
    expect(aqlPlan(100, 1)).toEqual({ sample: 32, ac: 0, re: 1, full: false });
    // a lot of 20 is smaller than that sample → inspect every piece
    expect(aqlPlan(20, 1)).toEqual({ sample: 20, ac: 0, re: 1, full: true });
    expect(aqlPlan(100, 4)).toMatchObject({ sample: 20, ac: 2, re: 3, full: false });
  });
  it('rejects unknown AQL and judges the sample', () => {
    expect(() => aqlPlan(100, 3)).toThrow();
    const p = aqlPlan(1000, 1);
    expect(judge(p, 2)).toBe('accepted');
    expect(judge(p, 3)).toBe('rejected');
  });
});

describe('measurements', () => {
  it('counts readings outside the limits', () => {
    expect(outOfSpec([9.9, 10, 10.2, 10.6], 9.8, 10.5)).toBe(1);
    expect(outOfSpec([1, 2, 3], '', 2)).toBe(1);
  });
});

describe('SPC', () => {
  const groups = [[10, 10.2, 9.8], [10.1, 10.3, 9.9], [9.9, 10.1, 10], [10.2, 10.4, 10], [9.8, 10, 9.9]];
  it('computes X-bar/R limits', () => {
    const c = xbarR(groups);
    expect(c.center).toBeCloseTo(10.04, 2);
    expect(c.rbar).toBeCloseTo(0.32, 2);
    expect(c.ucl).toBeCloseTo(10.04 + 1.023 * 0.32, 2);
    expect(c.rUcl).toBeCloseTo(2.574 * 0.32, 2);
    expect(() => xbarR([[1, 2], [1, 2, 3]])).toThrow();
  });
  it('computes Cp and Cpk', () => {
    const v = [10, 10.1, 9.9, 10.05, 9.95, 10, 10.02, 9.98];
    const c = capability(v, 9.7, 10.3);
    expect(c.cp).toBeGreaterThan(1.3);
    expect(c.cpk).toBeLessThanOrEqual(c.cp);
    expect(capability([1], 0, 2).cp).toBeNull();
    expect(capability(v, '', 10.3).cp).toBeNull();
  });
  it('flags points beyond the limits, runs and trends', () => {
    expect(signals([10, 10, 12, 10], 10, 11, 9)).toEqual([{ i: 2, rule: 'beyond' }]);
    const run = signals([11, 11, 11, 11, 11, 11, 11], 10, 20, 0);
    expect(run.some((s) => s.rule === 'run')).toBe(true);
    const trend = signals([1, 2, 3, 4, 5, 6, 7], 4, 20, 0);
    expect(trend.some((s) => s.rule === 'trend')).toBe(true);
  });
});

describe('vendor quality', () => {
  it('PPM', () => {
    expect(ppm(5, 10000)).toBe(500);
    expect(ppm(1, 0)).toBe(0);
  });
  it('counts rejected lots in a row, newest first, ignoring pending ones', () => {
    const lots = [{ date: '2026-11-01', result: 'accepted' }, { date: '2026-11-05', result: 'rejected' }, { date: '2026-11-10', result: 'rejected' }, { date: '2026-11-12', result: 'pending' }];
    expect(consecutiveRejects(lots)).toBe(2);
    expect(consecutiveRejects([{ date: '2026-11-01', result: 'rejected' }, { date: '2026-11-02', result: 'accepted' }])).toBe(0);
  });
});

describe('certificate of analysis', () => {
  it('lists each characteristic with readings and verdict', () => {
    const plan = { characteristics: [{ id: 'c1', name: 'Length', kind: 'var', lsl: 9.8, usl: 10.2, unit: 'mm' }, { id: 'c2', name: 'Look', kind: 'attr' }] };
    const insp = { result: 'accepted', defects: 0, measurements: [{ char: 'c1', values: [9.9, 10, 10.1] }] };
    const l = coaLines(insp, plan);
    expect(l[0]).toMatchObject({ name: 'Length', min: 9.9, max: 10.1, mean: 10, pass: true });
    expect(l[1]).toMatchObject({ spec: 'AQL', pass: true });
  });
});
