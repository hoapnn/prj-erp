import { describe, expect, it } from 'vitest';
import { abcClasses, allocate, countDue, countVariance, loadPlan, otif, putaway, route, trace, wave } from '../../src/modules/logistics/logic';

const stock = [
  { id: 'a', sku: 'X', lot: 'L1', loc: 'A-01', qty: 10, expiry: '2026-12-10', receivedOn: '2026-01-01', status: 'ok' },
  { id: 'b', sku: 'X', lot: 'L2', loc: 'A-02', qty: 10, expiry: '2026-12-01', receivedOn: '2026-03-01', status: 'ok' },
  { id: 'c', sku: 'X', lot: 'L3', loc: 'A-03', qty: 10, expiry: '2026-11-01', receivedOn: '2026-02-01', status: 'ok' },
  { id: 'd', sku: 'X', lot: 'L4', loc: 'A-03', qty: 10, expiry: '2026-11-30', receivedOn: '2026-04-01', status: 'quarantine' },
];

describe('ABC and putaway', () => {
  it('80/15/5 by annual value', () => expect(abcClasses([{ sku: 'a', annualValue: 80 }, { sku: 'b', annualValue: 15 }, { sku: 'c', annualValue: 5 }])).toEqual({ a: 'A', b: 'B', c: 'C' }));
  it('suggests a bin of the item zone, same lot first, with room', () => {
    const locations = [{ id: 'A-01', code: 'A-01', zone: 'A', capacity: 15 }, { id: 'A-02', code: 'A-02', zone: 'A', capacity: 100 }, { id: 'B-01', code: 'B-01', zone: 'B', capacity: 100 }];
    const r = putaway({ item: { sku: 'X', abc: 'A' }, lot: 'L1', qty: 10, locations, stock });
    expect(r.map((x) => x.loc.id)).toEqual(['A-02']); // A-01 holds L1 but only 5 free: no room; B is the wrong zone
    expect(putaway({ item: { sku: 'X', abc: 'A' }, lot: 'L1', qty: 5, locations, stock })[0].loc.id).toBe('A-01');
  });
});

describe('allocation', () => {
  it('FEFO skips expired and quarantined lots and takes the earliest expiry first', () => {
    const r = allocate({ stock, sku: 'X', qty: 15, rule: 'fefo', today: '2026-11-23' });
    expect(r.picks.map((p) => [p.lot, p.qty])).toEqual([['L2', 10], ['L1', 5]]);
    expect(r.short).toBe(0);
  });
  it('FIFO takes the earliest receipt', () => expect(allocate({ stock, sku: 'X', qty: 5, rule: 'fifo', today: '2026-11-23' }).picks[0].lot).toBe('L1'));
  it('reports a shortage', () => expect(allocate({ stock, sku: 'X', qty: 100, today: '2026-11-23' }).short).toBe(80));
  it('wave sums by item in bin order', () => expect(wave([{ lines: [{ sku: 'X', qty: 2 }, { sku: 'Y', qty: 1 }] }, { lines: [{ sku: 'X', qty: 3 }] }], (s) => (s === 'X' ? 'B' : 'A'))).toEqual([{ sku: 'Y', qty: 1, loc: 'A' }, { sku: 'X', qty: 5, loc: 'B' }]));
});

describe('counts and trace', () => {
  it('due by class frequency', () => expect(countDue({ items: [{ sku: 'a', abc: 'A' }, { sku: 'c', abc: 'C' }], lastCounted: { a: '2026-10-01', c: '2026-10-01' }, today: '2026-11-23' }).map((i) => i.sku)).toEqual(['a']));
  it('small gap posts, big gap needs approval', () => {
    expect(countVariance({ system: 100, counted: 98, cost: 1000, limit: 5000 })).toMatchObject({ diff: -2, pct: -2, needsApproval: false });
    expect(countVariance({ system: 100, counted: 90, cost: 1000, limit: 5000 }).needsApproval).toBe(true);
  });
  it('traces a lot both ways', () => {
    const t = trace('L1', [{ type: 'receipt', lot: 'L1', qty: 10 }, { type: 'ship', lot: 'L1', qty: 4 }, { type: 'ship', lot: 'L9', qty: 1 }]);
    expect([t.backward.length, t.forward.length, t.qtyIn, t.qtyOut]).toEqual([1, 1, 10, 4]);
  });
});

describe('transport', () => {
  const sh = (id, kg, m3) => ({ id, kg, m3, geo: { lat: 10.8 + kg / 10000, lng: 106.7 } });
  it('first-fit decreasing respects weight and volume', () => {
    const r = loadPlan([sh('a', 300, 1), sh('b', 900, 2), sh('c', 200, 5)], [{ id: 'v1', maxKg: 1000, maxM3: 6 }, { id: 'v2', maxKg: 500, maxM3: 3 }]);
    expect(r.loads.map((l) => l.shipments.map((s) => s.id))).toEqual([['b'], ['a']]);
    expect(r.left.map((s) => s.id)).toEqual(['c']);
  });
  it('visits the nearest stop first and comes back', () => {
    const r = route({ lat: 10.8, lng: 106.7 }, [{ id: 'far', geo: { lat: 10.9, lng: 106.7 } }, { id: 'near', geo: { lat: 10.81, lng: 106.7 } }]);
    expect(r.stops.map((s) => s.id)).toEqual(['near', 'far']);
    expect(r.km).toBeGreaterThan(20);
  });
  it('OTIF', () => expect(otif([{ status: 'delivered', deliveredAt: 'a', promised: 'b' }, { status: 'delivered', deliveredAt: 'c', promised: 'b' }, { status: 'planned' }])).toBe(50));
});
