import { describe, expect, it } from 'vitest';
import { resolvePrice, tierPrice, toBaseQty } from '../../src/platform/pricing/resolve.js';

const product = { id: 'p1', unit_price: 100000 };
const list = (over = {}) => ({ active: true, currency: 'VND', valid_from: '2026-01-01', valid_to: null, ...over });
const item = (min_qty, unit_price, product_id = 'p1') => ({ product_id, min_qty, unit_price });
const base = { product, qty: 1, currency: 'VND', tenantCurrency: 'VND', date: '2026-06-01' };

describe('tierPrice', () => {
  const items = [item(1, 100), item(10, 90), item(50, 80), item(1, 5, 'other')];
  it('lấy bậc cao nhất mà số lượng đạt', () => {
    expect(tierPrice(items, 'p1', 1)).toBe(100);
    expect(tierPrice(items, 'p1', 9.5)).toBe(100);
    expect(tierPrice(items, 'p1', 10)).toBe(90);
    expect(tierPrice(items, 'p1', 500)).toBe(80);
  });
  it('null khi hàng không có trong bảng giá hoặc chưa đạt bậc đầu', () => {
    expect(tierPrice(items, 'zzz', 1)).toBeNull();
    expect(tierPrice([item(5, 70)], 'p1', 4)).toBeNull();
  });
});

describe('resolvePrice', () => {
  it('ưu tiên đối tác > nhóm > mặc định > giá hàng', () => {
    const lists = [
      { source: 'partner', list: list(), items: [item(1, 70000)] },
      { source: 'group', list: list(), items: [item(1, 80000)] },
      { source: 'default', list: list(), items: [item(1, 90000)] },
    ];
    expect(resolvePrice({ ...base, lists })).toEqual({ unitPrice: 70000, source: 'partner' });
    expect(resolvePrice({ ...base, lists: lists.slice(1) })).toEqual({ unitPrice: 80000, source: 'group' });
    expect(resolvePrice({ ...base, lists: lists.slice(2) })).toEqual({ unitPrice: 90000, source: 'default' });
    expect(resolvePrice({ ...base, lists: [] })).toEqual({ unitPrice: 100000, source: 'product' });
  });
  it('bảng giá không có hàng này thì rơi xuống bảng kế tiếp', () => {
    const lists = [
      { source: 'partner', list: list(), items: [item(1, 1, 'other')] },
      { source: 'default', list: list(), items: [item(1, 90000)] },
    ];
    expect(resolvePrice({ ...base, lists }).source).toBe('default');
  });
  it('bỏ qua bảng giá hết hạn, chưa hiệu lực, ngừng dùng, sai tiền tệ', () => {
    const items = [item(1, 1)];
    for (const l of [list({ valid_to: '2026-05-31' }), list({ valid_from: '2026-06-02' }), list({ active: false }), list({ currency: 'USD' })]) {
      expect(resolvePrice({ ...base, lists: [{ source: 'partner', list: l, items }] }).source).toBe('product');
    }
  });
  it('hiệu lực tính cả ngày đầu và ngày cuối', () => {
    const items = [item(1, 1)];
    expect(resolvePrice({ ...base, date: '2026-01-01', lists: [{ source: 'partner', list: list(), items }] }).source).toBe('partner');
    expect(resolvePrice({ ...base, date: '2026-06-30', lists: [{ source: 'partner', list: list({ valid_to: '2026-06-30' }), items }] }).source).toBe('partner');
  });
  it('tiền tệ ngoại tệ không có bảng giá thì không có giá (không lấy giá VND)', () => {
    expect(resolvePrice({ ...base, currency: 'USD', lists: [] })).toEqual({ unitPrice: null, source: 'none' });
  });
});

describe('toBaseQty', () => {
  it('quy đổi đơn vị phụ', () => {
    expect(toBaseQty(3, 24)).toBe(72);
    expect(toBaseQty(0.5, '12.000000')).toBe(6);
  });
});
