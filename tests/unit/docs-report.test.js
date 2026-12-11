import { describe, expect, it } from 'vitest';
import { docsReport, rootOf } from '../../src/modules/docs/report';

const today = '2026-11-23';
const folders = [{ id: 'f1', name: 'Company', parent: null }, { id: 'f2', name: 'Policies', parent: 'f1' }, { id: 'f3', name: 'Sales', parent: null }, { id: 'f9', name: 'Orphan', parent: 'gone' }];
const V = (v, size, at) => ({ v, size, at });
const doc = (id, o) => ({ id, number: id.toUpperCase(), name: `Doc ${id}`, folder: 'f2', category: 'policy', owner: 'u1', status: 'approved', expires: null, share: [{ kind: 'org' }], review: null, reviews: [], versions: [V(1, 100, '2026-11-01')], updatedAt: '2026-11-01', ...o });
const docs = [
  doc('a', { versions: [V(1, 100, '2026-01-05'), V(2, 300, '2026-06-12')], updatedAt: '2026-06-12', expires: '2026-12-15', reviews: [{ status: 'approved' }, { status: 'rejected' }, { status: 'approved' }] }),
  doc('b', { folder: 'f3', category: 'contract', owner: 'u2', status: 'in_review', share: [], review: { requester: 'u2', approvers: ['u1'], at: '2026-11-18' } }),
  doc('c', { folder: 'f3', category: 'contract', owner: 'u2', expires: '2026-11-20', versions: [V(1, 50, '2026-11-02')] }),
  doc('d', { status: 'archived', expires: '2026-11-01', versions: [V(1, 9999, '2026-02-02')], updatedAt: '2026-02-02' }),
  doc('e', { status: 'draft', expires: '2027-06-30', category: null, folder: 'f9' }),
  doc('f', { updatedAt: '2025-01-01', versions: [V(1, 10, '2025-01-01')] }),
];
const r = docsReport({ docs, folders, today });

describe('docsReport', () => {
  it('finds the top-level folder, tolerating a missing parent', () => {
    expect(rootOf('f2', folders).name).toBe('Company');
    expect(rootOf('f3', folders).name).toBe('Sales');
    expect(rootOf('f9', folders).name).toBe('Orphan');
    expect(rootOf('nope', folders)).toBeNull();
  });
  it('counts by status and ignores archived in the live library', () => {
    expect(r.total).toBe(6);
    expect(r.live).toBe(5);
    expect(r.status).toMatchObject({ approved: 3, in_review: 1, draft: 1, archived: 1, rejected: 0 });
  });
  it('groups by category, root folder and owner', () => {
    expect(r.byCategory.map((g) => [g.key, g.value])).toEqual([['contract', 2], ['policy', 2], ['other', 1]]) // ties by key; no category counts as other;
    expect(r.byFolder.map((g) => [g.key, g.value])).toEqual([['Company', 2], ['Sales', 2], ['Orphan', 1]]);
    expect(r.byOwner.map((g) => [g.key, g.value])).toEqual([['u1', 3], ['u2', 2]]);
  });
  it('lists documents expiring in 45 days or already expired, nearest first, without archived', () => {
    expect(r.expiring.map((x) => [x.id, x.daysLeft])).toEqual([['c', -3], ['a', 22]]);
    expect(r.expired).toBe(1);
  });
  it('lists reviews waiting with their age and the approval rate', () => {
    expect(r.waiting.map((x) => [x.id, x.age])).toEqual([['b', 5]]);
    expect(r.oldestWaiting).toBe(5);
    expect(r.reviewOutcome).toEqual({ approved: 2, rejected: 1 });
    expect(r.approvalRate).toBe(67);
  });
  it('adds up storage over every version of live documents', () => {
    // a 400 + b 100 + c 50 + e 100 + f 10
    expect(r.bytes).toBe(660);
    expect(r.currentBytes).toBe(300 + 100 + 50 + 100 + 10);
    expect(r.versionsPerDoc).toBe(1.2);
    expect(r.storageByCategory[0]).toMatchObject({ key: 'policy', value: 410 }) // a 400 + f 10;
  });
  it('flags stale and unshared documents', () => {
    expect(r.stale.map((x) => x.id)).toEqual(['f']) // a was updated on 12 Jun, inside 180 days;
    expect(r.unshared).toBe(1);
  });
  it('counts uploads by month and copes with no documents', () => {
    expect(r.uploadsByMonth[r.months.indexOf('2026-11')]).toBe(3);
    expect(r.uploadsByMonth.reduce((s, x) => s + x, 0)).toBe(6) // f's only version is older than twelve months;
    const e = docsReport({ docs: [], folders: [], today });
    expect(e.approvalRate).toBeNull();
    expect(e.versionsPerDoc).toBeNull();
    expect(e.oldestWaiting).toBe(0);
  });
});
