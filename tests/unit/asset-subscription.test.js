import { describe, expect, it } from 'vitest';
import { firstPeriod, nextTermStart, renewalsDue, termEnd } from '../../src/platform/assets/subscription.js';

describe('asset subscriptions', () => {
  it('term end is the day before the same day next term', () => {
    expect(termEnd('2026-01-15', 12)).toBe('2027-01-14');
    expect(termEnd('2026-03-01', 1)).toBe('2026-03-31');
    expect(termEnd('2026-01-31', 1)).toBe('2026-02-27');
    expect(termEnd('2026-12-10', 3)).toBe('2027-03-09');
  });
  it('next term starts the day after', () => {
    expect(nextTermStart('2027-01-14')).toBe('2027-01-15');
  });
  it('first amortisation period skips closed runs', () => {
    expect(firstPeriod('2026-03-20', null)).toBe('2026-04');
    expect(firstPeriod('2026-03-20', '2026-06')).toBe('2026-07');
  });
  it('renewals due', () => {
    const s = [{ status: 'active', term_end: '2026-12-20' }, { status: 'active', term_end: '2027-06-01' }, { status: 'cancelled', term_end: '2026-12-01' }];
    expect(renewalsDue(s, '2026-12-10', 30)).toHaveLength(1);
  });
});
