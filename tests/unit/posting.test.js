// Hạch toán tự động hoá đơn và phiếu thu (0009): cân Nợ/Có, chênh lệch tỷ giá, làm tròn dồn
import { describe, expect, it } from 'vitest';
import { fitTo, invoiceLines, receiptLines, reverseLines, totals } from '../../src/platform/accounting';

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
