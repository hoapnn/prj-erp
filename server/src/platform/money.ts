// Tiền trên dòng chứng từ (DB Plan v2, mục 2.2): thuế suất lấy từ danh mục dùng chung với frontend (src/platform/data/vn.js),
// tính bằng số thập phân chính xác (decimal.js, 0007 / Report P0 #9), làm tròn theo tiền tệ từng dòng; tổng = tổng các dòng.
import { vatRate } from '../../../src/platform/data/vn.js';
import { lineAmounts, money, mul, precision as precisionOf, sumOf, toNumber } from './decimal.js';

export const precision = precisionOf as (currency: string) => number;
/** Làm tròn tiền theo tiền tệ (chính xác, không qua phép tính Number) */
export const roundMoney = (n: number | string, currency: string): number => money(n, currency);

export interface LineInput {
  qty: number;
  unitPrice: number;
  discountPct: number;
  vatCode: string;
}
export interface Priced {
  vatRate: number;
  net: number;
  vat: number;
  total: number;
}

/** Thuế suất VAT theo phần trăm (8, 10…), chính xác */
export const vatPct = (code: string): number => toNumber(mul(vatRate(code), 100));

export function priceLine(l: LineInput, currency: string): Priced {
  const ratePct = vatPct(l.vatCode);
  return { vatRate: ratePct, ...lineAmounts({ qty: l.qty, unitPrice: l.unitPrice, discountPct: l.discountPct, ratePct }, currency) };
}

export function sumLines(lines: Priced[], currency: string) {
  const s = (k: 'net' | 'vat' | 'total') => money(sumOf(lines, k), currency);
  return { net: s('net'), vat: s('vat'), total: s('total') };
}
