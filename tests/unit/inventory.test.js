// Inventory rules: stock from posted documents only, reorder levels, item codes and the moving average cost.
import { describe, expect, it } from 'vitest';
import { isLow, movingAverageCost, nextItemCode, qtyOf, stockMap } from '../../src/modules/inventory/logic';

describe('stockMap', () => {
  const moves = [
    { status: 'posted', type: 'receipt', warehouse: 'w1', lines: [{ item: 'i1', qty: 10 }, { item: 'i2', qty: 4 }] },
    { status: 'posted', type: 'issue', warehouse: 'w1', lines: [{ item: 'i1', qty: 3 }] },
    { status: 'posted', type: 'transfer', from: 'w1', to: 'w2', lines: [{ item: 'i1', qty: 2 }] },
    { status: 'posted', type: 'adjust', warehouse: 'w2', lines: [{ item: 'i1', qty: -1 }] },
    { status: 'pending', type: 'adjust', warehouse: 'w1', lines: [{ item: 'i1', qty: -50 }] },
  ];
  const map = stockMap(moves);
  it('sums receipts, issues, transfers and posted adjustments per item and warehouse', () => {
    expect(qtyOf(map, 'i1', 'w1')).toBe(5);
    expect(qtyOf(map, 'i1', 'w2')).toBe(1);
    expect(qtyOf(map, 'i2', 'w1')).toBe(4);
  });
  it('totals an item across warehouses and ignores documents waiting for approval', () => {
    expect(qtyOf(map, 'i1')).toBe(6);
    expect(qtyOf(map, 'nothing')).toBe(0);
  });
  it('does not mix up items whose ids share a prefix', () => {
    const m = stockMap([{ status: 'posted', type: 'receipt', warehouse: 'w1', lines: [{ item: 'i1', qty: 1 }, { item: 'i10', qty: 7 }] }]);
    expect(qtyOf(m, 'i1')).toBe(1);
  });
});

describe('reorder and codes', () => {
  it('flags an item at or below its reorder level, only when it has one', () => {
    expect(isLow({ reorder: 5 }, 5)).toBe(true);
    expect(isLow({ reorder: 5 }, 6)).toBe(false);
    expect(isLow({ reorder: 0 }, 0)).toBe(false);
  });
  it('numbers the next item after the highest code', () => {
    expect(nextItemCode([{ code: 'IT-0007' }, { code: 'IT-0012' }])).toBe('IT-0013');
    expect(nextItemCode([])).toBe('IT-0001');
  });
});

describe('movingAverageCost', () => {
  it('weights the shelf and the receipt by quantity', () => {
    expect(movingAverageCost(10, 100, 10, 200)).toBe(150);
    expect(movingAverageCost(3, 1000, 2, 1500)).toBe(1200);
  });
  it('rounds to whole units', () => {
    expect(movingAverageCost(2, 100, 1, 101)).toBe(100); // 100.33
    expect(movingAverageCost(1, 100, 2, 101)).toBe(101); // 100.67
  });
  it('takes the receipt cost when nothing (or a negative quantity) is on hand', () => {
    expect(movingAverageCost(0, 100, 5, 300)).toBe(300);
    expect(movingAverageCost(-4, 100, 5, 300)).toBe(300);
  });
});
