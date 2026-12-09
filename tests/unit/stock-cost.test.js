import { describe, expect, it } from 'vitest';
import { applyDelta, averageCost, issueValue, receiptValue, periodClose, replay } from '../../src/platform/stock/cost.js';

describe('giá vốn bình quân di động', () => {
  it('nhập hai lần rồi xuất: giá vốn theo bình quân', () => {
    const r = replay(
      [
        { type: 'in', qty: 10, unitCost: 100 },
        { type: 'in', qty: 10, unitCost: 200 },
        { type: 'out', qty: 5 },
      ],
      0,
    );
    expect(r.map((x) => x.value)).toEqual([1000, 2000, 750]);
    expect(r[2].balance).toEqual({ qty: 15, value: 2250 });
    expect(averageCost(r[2].balance)).toBe(150);
  });
  it('xuất hết tồn lấy đúng giá trị còn lại, không dư số lẻ', () => {
    // 3 cái giá 10 / 3 = 3,33 mỗi cái; xuất 1 + 1 + 1 phải cộng đúng 10
    const r = replay(
      [
        { type: 'in', qty: 3, unitCost: 10 / 3 },
        { type: 'out', qty: 1 },
        { type: 'out', qty: 1 },
        { type: 'out', qty: 1 },
      ],
      2,
    );
    expect(r.slice(1).reduce((s, x) => s + x.value, 0)).toBeCloseTo(r[0].value, 2);
    expect(r[3].balance).toEqual({ qty: 0, value: 0 });
  });
  it('tiền có số lẻ (USD) làm tròn 2 chữ số, VND làm tròn nguyên', () => {
    expect(receiptValue(3, 1.005, 2)).toBe(3.02);
    expect(receiptValue(3, 33333.4, 0)).toBe(100000);
    expect(issueValue({ qty: 7, value: 100 }, 2, 2)).toBe(28.57);
    expect(issueValue({ qty: 7, value: 100 }, 2, 0)).toBe(29);
  });
  it('xuất quá tồn hoặc số lượng không dương bị từ chối', () => {
    expect(() => issueValue({ qty: 2, value: 20 }, 3, 0)).toThrow(/không đủ/);
    expect(() => issueValue(undefined, 1, 0)).toThrow(/không đủ/);
    expect(() => issueValue({ qty: 2, value: 20 }, 0, 0)).toThrow();
  });
  it('số lượng lẻ ba chữ số không lệch do số thực', () => {
    expect(issueValue({ qty: 0.3, value: 30 }, 0.1 + 0.2, 0)).toBe(30);
    expect(applyDelta({ qty: 0.1, value: 10 }, 0.2, 20, 0)).toEqual({ qty: 0.3, value: 30 });
  });
  it('hết tồn thì giá bình quân 0', () => {
    expect(averageCost({ qty: 0, value: 0 })).toBe(0);
    expect(averageCost(undefined)).toBe(0);
  });
});

describe('periodClose (giá vốn bình quân kỳ)', () => {
  it('bình quân kỳ = (đầu kỳ + nhập) / (số lượng), chênh so với giá tạm', () => {
    const r = periodClose({ open: { qty: 0, value: 0 }, inQty: 20, inValue: 3000, issueQty: 5, issueProv: 500 }, 0);
    expect(r).toEqual({ avg: 150, issueValue: 750, delta: 250 });
  });
  it('xuất hết tồn lấy đúng toàn bộ giá trị, không dư số lẻ', () => {
    const r = periodClose({ open: { qty: 1, value: 100 }, inQty: 2, inValue: 201, issueQty: 3, issueProv: 300 }, 0);
    expect(r.issueValue).toBe(301);
    expect(r.delta).toBe(1);
  });
  it('chuyển kho đi giữ nguyên giá; không xuất trong kỳ thì không chênh; xuất vượt tồn bị chặn', () => {
    expect(periodClose({ open: { qty: 10, value: 1000 }, fixedOutQty: 4, fixedOutValue: 400, issueQty: 3, issueProv: 300 }, 0).delta).toBe(0);
    expect(periodClose({ open: { qty: 10, value: 1000 } }, 0).delta).toBe(0);
    expect(() => periodClose({ open: { qty: 1, value: 100 }, issueQty: 2, issueProv: 200 }, 0)).toThrow(/vượt tồn/);
  });
  it('giá vốn giảm: delta âm', () => {
    const r = periodClose({ open: { qty: 10, value: 2000 }, inQty: 10, inValue: 1000, issueQty: 5, issueProv: 1000 }, 0);
    expect(r.delta).toBe(-250); // bình quân 150, giá tạm 200/chiếc
  });
});
