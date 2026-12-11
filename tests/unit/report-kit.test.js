import { describe, expect, it } from 'vitest';
import { bucketMonths, groupSum, monthKeys, rangeStart, share, sortRows, topWithOther } from '../../src/platform/report/aggregate';
import { csvCell, toCsv } from '../../src/platform/report/csv';

describe('csv', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('x\ny')).toBe('"x\ny"');
  });
  it('keeps numbers raw and defuses formulas in text', () => {
    expect(csvCell(-12.5)).toBe('-12.5');
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell(null)).toBe('');
    expect(csvCell(NaN)).toBe('');
  });
  it('writes a header and one line per row', () => {
    const out = toCsv([{ label: 'Tên', key: 'name' }, { label: 'Tổng', get: (r) => r.a + r.b }], [{ name: 'An, Bình', a: 1, b: 2 }]);
    expect(out).toBe('Tên,Tổng\r\n"An, Bình",3');
  });
});

describe('aggregate', () => {
  it('lists months across a year boundary', () => {
    expect(monthKeys(3, '2026-01-15')).toEqual(['2025-11', '2025-12', '2026-01']);
    expect(monthKeys(1, '2026-11-23')).toEqual(['2026-11']);
  });
  it('finds the start of a range', () => {
    expect(rangeStart('month', '2026-11-23')).toBe('2026-11-01');
    expect(rangeStart('quarter', '2026-11-23')).toBe('2026-10-01');
    expect(rangeStart('year', '2026-11-23')).toBe('2026-01-01');
    expect(rangeStart('6m', '2026-11-23')).toBe('2026-06-01');
    expect(rangeStart('all', '2026-11-23')).toBe('0000-01-01');
  });
  it('buckets by month and ignores rows outside', () => {
    const rows = [{ d: '2026-10-02', v: 5 }, { d: '2026-10-20', v: 7 }, { d: '2026-11-01', v: 1 }, { d: '2025-01-01', v: 99 }];
    expect(bucketMonths(rows, (r) => r.d, (r) => r.v, ['2026-09', '2026-10', '2026-11'])).toEqual([0, 12, 1]);
  });
  it('groups, ranks and folds the tail', () => {
    const rows = [{ k: 'a', v: 1 }, { k: 'b', v: 5 }, { k: 'a', v: 2 }, { k: 'c', v: 0.5 }, { k: '', v: 9 }];
    const g = groupSum(rows, (r) => r.k, (r) => r.v);
    expect(g.map((x) => [x.key, x.value, x.count])).toEqual([['b', 5, 1], ['a', 3, 2], ['c', 0.5, 1]]);
    const t = topWithOther(g, 2, 'Other');
    expect(t).toHaveLength(3);
    expect(t[2]).toMatchObject({ key: 'Other', other: true, value: 0.5, count: 1 });
    expect(topWithOther(g, 5)).toHaveLength(3);
  });
  it('rounds a share and survives a zero total', () => {
    expect(share(1, 3)).toBe(33);
    expect(share(5, 0)).toBe(0);
  });
  it('sorts numbers, Vietnamese text and puts empty values last in both directions', () => {
    const rows = [{ n: 'Đạt', x: 3 }, { n: 'An', x: null }, { n: 'Ba', x: 10 }, { n: 'Âu', x: 2 }];
    expect(sortRows(rows, (r) => r.x).map((r) => r.n)).toEqual(['Âu', 'Đạt', 'Ba', 'An']);
    expect(sortRows(rows, (r) => r.x, 'desc').map((r) => r.n)).toEqual(['Ba', 'Đạt', 'Âu', 'An']);
    expect(sortRows(rows, (r) => r.n).map((r) => r.n)).toEqual(['An', 'Âu', 'Ba', 'Đạt']);
  });
});
