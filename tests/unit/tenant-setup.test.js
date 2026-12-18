import { describe, expect, it } from 'vitest';
import { buildSetup, defaultSetup, fiscalYearRange, isTaxCode, stepErrors } from '../../src/platform/tenant/setup.js';

describe('tenant wizard rules', () => {
  it('defaults to the TT99 chart with a fiscal year (E1/E5)', () => {
    const d = defaultSetup('2026-12-10');
    expect(d.chart).toBe('tt99');
    expect(d.fyYear).toBe(2026);
  });
  it('fiscal year ranges', () => {
    expect(fiscalYearRange(2026, 1)).toEqual({ start: '2026-01-01', end: '2026-12-31' });
    expect(fiscalYearRange(2026, 4)).toEqual({ start: '2026-04-01', end: '2027-03-31' });
    expect(fiscalYearRange(2027, 3).end).toBe('2028-02-29');
  });
  it('tax code', () => {
    expect(isTaxCode('0312345678')).toBe(true);
    expect(isTaxCode('0312345678-001')).toBe(true);
    expect(isTaxCode('12345')).toBe(false);
  });
  it('step validation', () => {
    expect(Object.keys(stepErrors('org', { name: '', domain: 'x', adminName: '', adminEmail: 'a' }))).toHaveLength(4);
    expect(stepErrors('org', { name: 'A', domain: 'a.vn', adminName: 'B', adminEmail: 'b@a.vn' }, { taken: true }).domain).toBe('taken');
    expect(stepErrors('plan', { plan: 'starter', modules: {} }).modules).toBe('required');
    expect(stepErrors('books', { chart: 'x', fyYear: 2026, fyStartMonth: 1 }).chart).toBe('chart');
    expect(stepErrors('entity', { legalName: 'A', branchName: 'B', taxCode: '12' }).taxCode).toBe('taxCode');
  });
  it('buildSetup', () => {
    const s = buildSetup({ ...defaultSetup('2026-01-01'), legalName: ' ABC ', taxCode: '0312345678', branchCode: 'hq' });
    expect(s.legalEntity).toEqual({ name: 'ABC', taxCode: '0312345678' });
    expect(s.branch.code).toBe('HQ');
    expect(s.fiscalYear.end).toBe('2026-12-31');
  });
});
