import { describe, expect, it } from 'vitest';
import { abTest, attribute, audience, cpl, funnel, grade, inSegment, leadScore, roi, simulate } from '../../src/modules/marketing/logic';

const rules = [{ field: 'role', op: 'in', value: 'director,manager', points: 25 }, { field: 'size', op: '>=', value: 100, points: 20 }, { field: 'visits', op: '>=', value: 3, points: 20 }, { field: 'source', op: 'in', value: 'webinar,event', points: 15 }];
const hot = { role: 'director', size: 250, visits: 6, source: 'webinar', consent: true };

describe('scoring and segments', () => {
  it('adds the points of every rule met', () => { expect(leadScore(hot, rules)).toBe(80); expect(leadScore({ role: 'staff', size: 10, visits: 1, source: 'web' }, rules)).toBe(0); });
  it('grades against the MQL score', () => { expect(grade(80)).toBe('hot'); expect(grade(30)).toBe('warm'); expect(grade(10)).toBe('cold'); });
  it('segment needs all conditions', () => { const seg = { rules: [{ field: 'role', op: '=', value: 'director' }, { field: 'size', op: '>=', value: 300 }] }; expect(inSegment(hot, seg)).toBe(false); expect(inSegment({ ...hot, size: 300 }, seg)).toBe(true); });
  it('never mails without consent or after unsubscribe', () => {
    const l = [hot, { ...hot, consent: false }, { ...hot, unsubscribed: true }];
    expect(audience(l, null)).toHaveLength(1);
  });
});

describe('results', () => {
  it('funnel rates', () => expect(funnel({ sent: 100, opens: 30, clicks: 6, leads: 3 })).toEqual({ openRate: 30, clickRate: 6, ctor: 20, leadRate: 50 }));
  it('cpl and roi', () => { expect(cpl({ spend: 1000000, leads: 4 })).toBe(250000); expect(roi({ spend: 100, revenue: 250 })).toBe(150); expect(roi({ spend: 0, revenue: 5 })).toBeNull(); expect(cpl({ spend: 5, leads: 0 })).toBeNull(); });
  it('attribution models share the revenue', () => {
    expect(attribute(['a', 'b'], 100, 'first')).toEqual({ a: 100 });
    expect(attribute(['a', 'b'], 100, 'last')).toEqual({ b: 100 });
    expect(attribute(['a', 'b', 'c'], 90, 'linear')).toEqual({ a: 30, b: 30, c: 30 });
    expect(attribute([], 100)).toEqual({});
  });
  it('A/B needs a significant gap', () => {
    expect(abTest({ n: 1000, conv: 50 }, { n: 1000, conv: 52 }).winner).toBeNull();
    expect(abTest({ n: 1000, conv: 50 }, { n: 1000, conv: 90 }).winner).toBe('B');
  });
  it('simulated send is deterministic', () => expect(simulate('email', 100)).toEqual({ sent: 100, opens: 32, clicks: 7, leads: 1 }));
});
