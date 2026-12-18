import { describe, expect, it } from 'vitest';
import { findRefs, normalizeRef, parseAmount, parseDate, parseStatementRows, suggestMatches } from '../../src/platform/bank/match.js';

describe('sao kê ngân hàng (0011)', () => {
  it('chuẩn hoá nội dung: bỏ dấu, dấu gạch, khoảng trắng', () => {
    expect(normalizeRef('Thanh toán HĐ-2026 0001 đợt 1')).toBe('THANHTOANHD20260001DOT1');
  });
  it('tìm số chứng từ trong nội dung, số dài thắng số ngắn', () => {
    expect(findRefs('CK thanh toan HD20260010 va HD-2026-0002', ['HD-2026-0001', 'HD-2026-0010', 'HD-2026-0002'])).toEqual(['HD-2026-0010', 'HD-2026-0002']);
    expect(findRefs('NOP TIEN', ['HD-2026-0001'])).toEqual([]);
  });
  it('số tiền kiểu Việt Nam, kiểu Anh, âm, ngoặc', () => {
    expect(parseAmount('1.234.567')).toBe('1234567');
    expect(parseAmount('1.234.567,50')).toBe('1234567.5');
    expect(parseAmount('1,234,567.25')).toBe('1234567.25');
    expect(parseAmount('1.234')).toBe('1234');
    expect(parseAmount('12,5')).toBe('12.5');
    expect(parseAmount('-500.000 VND')).toBe('-500000');
    expect(parseAmount('(2.000)')).toBe('-2000');
    expect(parseAmount(1500)).toBe('1500');
    expect(() => parseAmount('abc')).toThrow(RangeError);
  });
  it('ngày dd/mm/yyyy và yyyy-mm-dd', () => {
    expect(parseDate('05/11/2026 10:22')).toBe('2026-11-05');
    expect(parseDate('2026-11-05')).toBe('2026-11-05');
    expect(() => parseDate('13/13/2026')).toThrow(RangeError);
  });
  it('dòng sao kê theo ánh xạ cột ghi có/ghi nợ; dòng lỗi báo theo số dòng', () => {
    const rows = [
      { 'Ngày': '20/11/2026', 'Ghi có': '2.200.000', 'Ghi nợ': '', 'Nội dung': 'CTY A TT HD20260001', 'Số GD': 'FT1' },
      { 'Ngày': '21/11/2026', 'Ghi có': '', 'Ghi nợ': '11.000', 'Nội dung': 'Phí SMS', 'Số GD': 'FT2' },
      { 'Ngày': 'xx', 'Ghi có': '1', 'Ghi nợ': '', 'Nội dung': '', 'Số GD': '' },
    ];
    const out = parseStatementRows(rows, { date: 'Ngày', credit: 'Ghi có', debit: 'Ghi nợ', description: 'Nội dung', ref: 'Số GD' });
    expect(out[0]).toMatchObject({ lineNo: 1, date: '2026-11-20', amount: '2200000', bankRef: 'FT1' });
    expect(out[1]).toMatchObject({ amount: '-11000' });
    expect(out[2]).toMatchObject({ lineNo: 3, error: expect.stringMatching(/Ngày/) });
  });
  it('gợi ý đối soát: trùng số chứng từ và số tiền xếp đầu', () => {
    const line = { date: '2026-11-20', amount: '2200000', description: 'TT HD20260001' };
    const s = suggestMatches(line, {
      receipts: [{ id: 'r1', number: 'PT-2026-0001', amount: 2200000, date: '2026-11-20', invoiceNumbers: ['HD-2026-0001'] }, { id: 'r2', number: 'PT-2026-0002', amount: 2200000, date: '2026-11-19' }],
      invoices: [{ id: 'i9', number: 'HD-2026-0009', balance: 500 }],
    });
    expect(s.map((x) => [x.id, x.score])).toEqual([['r1', 100], ['r2', 40]]);
    expect(suggestMatches({ ...line, amount: '-5' }, { receipts: [] })).toEqual([]);
  });
});
