// Tiền trên dòng chứng từ: dùng lại đúng hàm của frontend (src/ui/lines.js, src/platform/data/vn.js) rồi làm tròn
// theo tiền tệ (VND đến đồng, ngoại tệ đến cent) từng dòng; tổng chứng từ = tổng các dòng (DB Plan v2, mục 2.2).
import { lineNet } from '../../../src/ui/lines.js';
import { vatRate } from '../../../src/platform/data/vn.js';

export const precision = (currency: string) => (currency === 'VND' ? 0 : 2);
export const roundMoney = (n: number, currency: string) => {
  const f = 10 ** precision(currency);
  return Math.round((n + Number.EPSILON) * f) / f;
};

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

export function priceLine(l: LineInput, currency: string): Priced {
  const net = roundMoney(lineNet({ qty: l.qty, price: l.unitPrice, discount: l.discountPct }), currency);
  const rate: number = vatRate(l.vatCode);
  const vat = roundMoney(net * rate, currency);
  return { vatRate: Math.round(rate * 10000) / 100, net, vat, total: roundMoney(net + vat, currency) };
}

export function sumLines(lines: Priced[], currency: string) {
  const s = (k: 'net' | 'vat' | 'total') => roundMoney(lines.reduce((t, l) => t + l[k], 0), currency);
  return { net: s('net'), vat: s('vat'), total: s('total') };
}
