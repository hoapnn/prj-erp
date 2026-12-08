// Hàm thuần: số thập phân chính xác cho tiền (Report P0 #9) và đọc bảng tỷ giá VCB (Q4). Không cần CSDL.
import { describe, expect, it } from 'vitest';
import { add, cmp, dec, div, lineAmounts, money, prorate, round, sub, toBase, toNumber, toStr } from '../src/platform/decimal.js';
import { parseVcbTime, parseVcbXml } from '../src/platform/fx/vcb.js';
import { priceLine, sumLines } from '../src/platform/money';

describe('decimal', () => {
  it('cộng trừ chính xác (0,1 + 0,2 = 0,3)', () => {
    expect(toStr(add(0.1, 0.2))).toBe('0.3');
    expect(toStr(sub('1000000000000.01', '0.02'))).toBe('999999999999.99');
    expect(cmp(add('0.1', '0.2'), '0.3')).toBe(0);
  });
  it('làm tròn half-up ra xa số 0', () => {
    expect(toStr(round('2.5', 0))).toBe('3');
    expect(toStr(round('-2.5', 0))).toBe('-3');
    expect(toStr(round('1.005', 2))).toBe('1.01'); // Number cho 1.00
    expect(toStr(round('1.2349', 2))).toBe('1.23');
    expect(toStr(div(1, 3, 4))).toBe('0.3333');
    expect(toStr(div(2, 3, 0))).toBe('1');
  });
  it('số vượt 2^53 không bị làm tròn âm thầm', () => {
    const big = '9999999999999999.99';
    expect(toStr(add(big, '0.01'))).toBe('10000000000000000.00');
    expect(() => toNumber(big)).toThrow(RangeError);
    expect(toNumber('123456789012.34')).toBe(123456789012.34);
  });
  it('từ chối dạng không phải số', () => {
    expect(() => dec('1e5')).toThrow();
    expect(() => dec(Number.NaN)).toThrow();
    expect(() => dec('12,5')).toThrow();
  });
  it('tiền một dòng: VND đến đồng, USD đến cent, CK và VAT', () => {
    expect(lineAmounts({ qty: 3, unitPrice: 333333, discountPct: 0, ratePct: 10 }, 'VND')).toEqual({ net: 999999, vat: 100000, total: 1099999 });
    expect(lineAmounts({ qty: '1.5', unitPrice: '19.99', discountPct: '12.5', ratePct: 8 }, 'USD')).toEqual({ net: 26.24, vat: 2.1, total: 28.34 });
    expect(lineAmounts({ qty: 1, unitPrice: 650000, discountPct: 0, ratePct: 0 }, 'VND')).toEqual({ net: 650000, vat: 0, total: 650000 });
  });
  it('priceLine/sumLines dùng thuế suất phần trăm chính xác', () => {
    const lines = [priceLine({ qty: 7, unitPrice: 0.1, discountPct: 0, vatCode: '8' }, 'USD'), priceLine({ qty: 1, unitPrice: 0.2, discountPct: 0, vatCode: '10' }, 'USD')];
    expect(lines.map((l) => l.vatRate)).toEqual([8, 10]);
    expect(sumLines(lines, 'USD')).toEqual({ net: 0.9, vat: 0.08, total: 0.98 });
  });
  it('quy đổi và chia theo tỷ lệ', () => {
    expect(toBase('1234.56', '25070.5')).toBe(30951036); // 30951036.48 → làm tròn đồng
    expect(prorate(1000000, 909091, 1000000, 'VND')).toBe(909091);
    expect(prorate(100, 0, 0, 'VND')).toBe(0);
    expect(money('0.125', 'USD')).toBe(0.13);
  });
});

describe('bảng tỷ giá VCB', () => {
  const xml = `<?xml version="1.0" encoding="utf-8"?><ExrateList><DateTime>12/8/2026 8:01:23 AM</DateTime>
    <Exrate CurrencyCode="USD" CurrencyName="US DOLLAR" Buy="25,040.00" Transfer="25,070.00" Sell="25,430.00" />
    <Exrate CurrencyCode="KWD" CurrencyName="KUWAITI DINAR" Buy="-" Transfer="81,623.07" Sell="84,912.85" />
    <Exrate CurrencyCode="usd" CurrencyName="dup" Buy="1" Transfer="1" Sell="1" />
    <Source>Joint Stock Commercial Bank for Foreign Trade of Vietnam - Vietcombank</Source></ExrateList>`;
  it('đọc ngày, giờ, ba loại tỷ giá; bỏ "-" và dòng trùng', () => {
    const r = parseVcbXml(xml);
    expect(r.date).toBe('2026-12-08');
    expect(r.time).toBe('2026-12-08T08:01:23+07:00');
    expect(r.rows).toEqual([
      { currency: 'USD', kind: 'buy_cash', rate: '25040.00' },
      { currency: 'USD', kind: 'buy_transfer', rate: '25070.00' },
      { currency: 'USD', kind: 'sell', rate: '25430.00' },
      { currency: 'KWD', kind: 'buy_transfer', rate: '81623.07' },
      { currency: 'KWD', kind: 'sell', rate: '84912.85' },
    ]);
  });
  it('giờ 12 AM/PM và lỗi định dạng', () => {
    expect(parseVcbTime('1/2/2027 12:05:00 AM').time).toBe('2027-01-02T00:05:00+07:00');
    expect(parseVcbTime('1/2/2027 12:05:00 PM').time).toBe('2027-01-02T12:05:00+07:00');
    expect(() => parseVcbXml('<html>bảo trì</html>')).toThrow();
  });
});
