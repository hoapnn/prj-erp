import { describe, expect, it } from 'vitest';
import { abcClasses, inventoryReport, reorderTarget } from '../../src/modules/inventory/report';

const TODAY = '2026-11-23';
const items = [
  { id: 'a', code: 'IT-1', name: 'Alpha', category: 'Hardware', unit: 'pc', reorder: 10, cost: 100, active: true },
  { id: 'b', code: 'IT-2', name: 'Beta', category: 'Hardware', unit: 'pc', reorder: 0, cost: 10, active: true },
  { id: 'c', code: 'IT-3', name: 'Gamma', category: 'Parts', unit: 'pc', reorder: 5, cost: 1, active: true },
  { id: 'd', code: 'IT-4', name: 'Retired', category: 'Parts', unit: 'pc', reorder: 0, cost: 50, active: false },
];
const whs = [{ id: 'w1', name: 'Main' }, { id: 'w2', name: 'Spare' }];
const R = (id, date, warehouse, lines) => ({ id, type: 'receipt', status: 'posted', date, warehouse, lines });
const I = (id, date, warehouse, lines) => ({ id, type: 'issue', status: 'posted', date, warehouse, lines });
const moves = [
  R('r1', '2026-09-01', 'w1', [{ item: 'a', qty: 20, cost: 100 }, { item: 'b', qty: 50, cost: 10 }, { item: 'c', qty: 4, cost: 1 }]),
  R('r2', '2026-09-01', 'w2', [{ item: 'a', qty: 5, cost: 100 }]),
  I('i1', '2026-10-15', 'w1', [{ item: 'a', qty: 9, cost: 100 }]), // recent: 9 in 90 days
  I('i2', '2026-05-01', 'w1', [{ item: 'b', qty: 1, cost: 10 }]), // long ago
  { id: 'x', type: 'adjust', status: 'pending', date: '2026-11-01', warehouse: 'w1', lines: [{ item: 'a', qty: -99, cost: 100 }] }, // not posted: ignored
];
const r = inventoryReport({ items, moves, warehouses: whs, today: TODAY });

describe('inventoryReport', () => {
  it('values stock at the current cost from posted moves only, active items only', () => {
    // Alpha 20 + 5 − 9 = 16 × 100, Beta 49 × 10, Gamma 4 × 1
    expect(r.total).toBe(1600 + 490 + 4);
    expect(r.itemCount).toBe(3);
    expect(Object.fromEntries(r.byCategory.map((g) => [g.key, g.value]))).toEqual({ Hardware: 2090, Parts: 4 });
    expect(Object.fromEntries(r.byWarehouse.map((g) => [g.key, g.value]))).toEqual({ Main: 11 * 100 + 490 + 4, Spare: 500 });
  });
  it('classifies by value: A while the share before the item is under 80%, then B under 95%, then C', () => {
    expect(abcClasses(r.rows)).toEqual({ a: 'A', b: 'A', c: 'C' });
    expect(r.abc).toMatchObject({ A: 2, B: 0, C: 1 });
    expect(r.abc.valueShareA).toBe(Math.round((2090 / 2094) * 100));
    expect(abcClasses([{ id: 'z', name: 'Z', value: 0 }])).toEqual({ z: 'C' });
  });
  it('computes cover, last issue and slow stock', () => {
    const a = r.rows.find((x) => x.id === 'a');
    expect(a.issued).toBe(9);
    expect(a.cover).toBe(Math.round(16 / (9 / 90))); // 160 days
    expect(a.last).toBe('2026-10-15');
    expect(r.slow.map((x) => x.id)).toEqual(['b', 'c']); // Beta last issued in May, Gamma never
    expect(r.slowValue).toBe(494);
  });
  it('turns stock over on the recent issue cost, annualised', () => {
    expect(r.issueCost).toBe(900);
    expect(r.turnover).toBe(Math.round(((900 / 90) * 365 / 2094) * 10) / 10);
  });
  it('suggests topping low items up to twice their reorder level', () => {
    expect(reorderTarget(items[0])).toBe(20);
    expect(r.reorder.map((x) => [x.id, x.qty, x.suggest])).toEqual([['c', 4, 6]]); // Alpha has 16 > 10
    expect(r.lowCount).toBe(1);
    expect(r.out).toBe(0);
  });
  it('ranks recent issues and splits flows by month', () => {
    expect(r.topIssued.map((g) => [g.key, g.value])).toEqual([['Alpha', 9]]);
    expect(r.issuesByMonth.at(-2)).toBe(900); // October
    expect(r.receiptsByMonth.at(-3)).toBe(2000 + 500 + 4 + 500); // September: 20×100 + 50×10 + 4 + 5×100
    expect(r.months).toHaveLength(12);
  });
  it('handles an empty warehouse', () => {
    const e = inventoryReport({ items: [], moves: [], warehouses: [], today: TODAY });
    expect(e.total).toBe(0);
    expect(e.turnover).toBe(null);
    expect(e.reorder).toEqual([]);
  });
});
