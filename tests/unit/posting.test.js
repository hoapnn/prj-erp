// Hạch toán tự động hoá đơn và phiếu thu (0009): cân Nợ/Có, chênh lệch tỷ giá, làm tròn dồn
import { describe, expect, it } from 'vitest';
import { fitTo, invoiceLines, receiptLines, reverseLines, stockLines, totals } from '../../src/platform/accounting';

const ACC = { receivable: '131', revenue: '511', vatOut: '33311', cash: '111', bank: '112', fxGain: '515', fxLoss: '635' };

describe('hạch toán tự động', () => {
  it('hoá đơn VND: Nợ 131 / Có 511 từng dòng / Có 33311', () => {
    const l = invoiceLines({ totalBase: 2_200_000, netBase: 2_000_000, vatBase: 200_000, partnerId: 'p', lines: [{ netBase: 1_500_000, itemId: 'a' }, { netBase: 500_000 }] }, ACC);
    expect(l).toEqual([
      { account: '131', debit: 2_200_000, credit: 0, partnerId: 'p', branchId: null },
      { account: '511', debit: 0, credit: 1_500_000, partnerId: 'p', branchId: null, itemId: 'a' },
      { account: '511', debit: 0, credit: 500_000, partnerId: 'p', branchId: null, itemId: null },
      { account: '33311', debit: 0, credit: 200_000, partnerId: 'p', branchId: null },
    ]);
    expect(totals(l)).toEqual({ debit: 2_200_000, credit: 2_200_000, balanced: true });
  });
  it('hoá đơn ngoại tệ: doanh thu quy đổi từng dòng lệch đầu phiếu vì làm tròn thì dồn vào dòng lớn nhất', () => {
    expect(fitTo([333, 333, 333], 1000)).toEqual([334, 333, 333]);
    const l = invoiceLines({ totalBase: 1101, netBase: 1001, vatBase: 100, lines: [{ netBase: 500 }, { netBase: 500 }] }, ACC);
    expect(totals(l).balanced).toBe(true);
    expect(l.filter((x) => x.account === '511').map((x) => x.credit)).toEqual([501, 500]);
  });
  it('hoá đơn không chịu thuế: không có dòng 33311', () => {
    const l = invoiceLines({ totalBase: 36e6, netBase: 36e6, vatBase: 0, lines: [{ netBase: 36e6 }] }, ACC);
    expect(l.map((x) => x.account)).toEqual(['131', '511']);
    expect(() => invoiceLines({ totalBase: 10, netBase: 5, vatBase: 4, lines: [] }, ACC)).toThrow();
  });
  it('phiếu thu tiền gửi trừ nợ hai hoá đơn, phần dư là trả trước', () => {
    const l = receiptLines({ amountBase: 2e6, method: 'bank', allocations: [{ receiptBase: 1.1e6, invoiceBase: 1.1e6 }, { receiptBase: 3e5, invoiceBase: 3e5 }] }, ACC);
    expect(l.map((x) => [x.account, x.debit, x.credit])).toEqual([['112', 2e6, 0], ['131', 0, 2e6]]);
  });
  it('phiếu thu ngoại tệ: lãi tỷ giá Có 515, lỗ tỷ giá Nợ 635', () => {
    const gain = receiptLines({ amountBase: 1_255_000, method: 'bank', allocations: [{ receiptBase: 1_255_000, invoiceBase: 1_253_000 }] }, ACC);
    expect(gain.map((x) => [x.account, x.debit, x.credit])).toEqual([['112', 1_255_000, 0], ['131', 0, 1_253_000], ['515', 0, 2_000]]);
    const loss = receiptLines({ amountBase: 2_500_000, method: 'cash', allocations: [{ receiptBase: 2_500_000, invoiceBase: 2_506_000 }] }, ACC);
    expect(loss.map((x) => [x.account, x.debit, x.credit])).toEqual([['111', 2_500_000, 0], ['131', 0, 2_506_000], ['635', 6_000, 0]]);
    expect(totals(loss).balanced).toBe(true);
  });
  it('bút toán đảo đổi bên và vẫn cân; số lẻ bị từ chối', () => {
    const l = invoiceLines({ totalBase: 110, netBase: 100, vatBase: 10, lines: [{ netBase: 100 }] }, ACC);
    const r = reverseLines(l);
    expect(r[0]).toMatchObject({ account: '131', debit: 0, credit: 110 });
    expect(totals(r).balanced).toBe(true);
    expect(() => receiptLines({ amountBase: 1.5, method: 'bank', allocations: [] }, ACC)).toThrow(RangeError);
  });
});

describe('stockLines (phiếu kho)', () => {
  const acc = { inventory: '156', cogs: '632', stockOffset: '3388', stockGain: '3381', stockLoss: '1381' };
  const sum = (ls, k) => ls.reduce((s, l) => s + l[k], 0);
  it('nhập: Nợ hàng hoá từng dòng (chiều mặt hàng) / Có phải trả khác gộp', () => {
    const ls = stockLines({ kind: 'receipt', branchId: 'b1', lines: [{ valueBase: 1000, itemId: 'p1' }, { valueBase: 500, itemId: 'p2' }] }, acc);
    expect(ls).toEqual([
      { account: '156', debit: 1000, credit: 0, partnerId: null, branchId: 'b1', itemId: 'p1' },
      { account: '156', debit: 500, credit: 0, partnerId: null, branchId: 'b1', itemId: 'p2' },
      { account: '3388', debit: 0, credit: 1500, partnerId: null, branchId: 'b1' },
    ]);
    expect(totals(ls).balanced).toBe(true);
  });
  it('xuất: Nợ giá vốn gộp / Có hàng hoá từng dòng', () => {
    const ls = stockLines({ kind: 'issue', lines: [{ valueBase: 750, itemId: 'p1' }, { valueBase: 250, itemId: 'p2' }] }, acc);
    expect(ls.filter((l) => l.account === '632')).toEqual([{ account: '632', debit: 1000, credit: 0, partnerId: null, branchId: null }]);
    expect(ls.filter((l) => l.account === '156').map((l) => [l.credit, l.itemId])).toEqual([[750, 'p1'], [250, 'p2']]);
    expect(totals(ls).balanced).toBe(true);
  });
  it('điều chỉnh: thừa vào 3381, thiếu vào 1381, cân trong cùng bút toán', () => {
    const ls = stockLines({ kind: 'adjust', lines: [{ valueBase: 300, qty: 2, itemId: 'p1' }, { valueBase: 120, qty: -1, itemId: 'p2' }] }, acc);
    expect(ls.find((l) => l.account === '3381').credit).toBe(300);
    expect(ls.find((l) => l.account === '1381').debit).toBe(120);
    expect(totals(ls).balanced).toBe(true);
    expect(sum(ls, 'debit')).toBe(420);
  });
  it('dòng giá trị 0 bị bỏ; giá trị âm, số lẻ hoặc loại không có bút toán bị từ chối', () => {
    expect(stockLines({ kind: 'issue', lines: [{ valueBase: 0 }, { valueBase: 10 }] }, acc)).toHaveLength(2);
    expect(() => stockLines({ kind: 'issue', lines: [{ valueBase: -1 }] }, acc)).toThrow(RangeError);
    expect(() => stockLines({ kind: 'issue', lines: [{ valueBase: 1.5 }] }, acc)).toThrow(RangeError);
    expect(() => stockLines({ kind: 'transfer', lines: [{ valueBase: 10 }] }, acc)).toThrow(/không có bút toán/);
  });
});
