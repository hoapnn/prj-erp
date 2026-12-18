import { describe, expect, it } from 'vitest';
import { balanceSheet, cashFlow, closing, incomeStatement, trialBalance } from '../../src/platform/accounting/statements';

// Kỳ: góp vốn 1.000 (Nợ 112 / Có 411), mua hàng chịu 300 (Nợ 156 / Có 331), bán 200 giá vốn 120 thu tiền 220 gồm VAT 20,
// chi phí quản lý 30 trả tiền, mua máy 100 trả tiền, khấu hao 10.
const rows = [
  { code: '112', open: 0, debit: 1000 + 220, credit: 30 + 100 },
  { code: '156', open: 0, debit: 300, credit: 120 },
  { code: '331', open: 0, debit: 0, credit: 300 },
  { code: '411', open: 0, debit: 0, credit: 1000 },
  { code: '5111', open: 0, debit: 0, credit: 200 },
  { code: '33311', open: 0, debit: 0, credit: 20 },
  { code: '632', open: 0, debit: 120, credit: 0 },
  { code: '642', open: 0, debit: 30 + 10, credit: 0 },
  { code: '211', open: 0, debit: 100, credit: 0 },
  { code: '214', open: 0, debit: 0, credit: 10 },
];
const accounts = ['112', '156', '331', '411', '5111', '33311', '632', '642', '211', '214'].map((code) => ({ code, parent_code: code.length > 3 ? code.slice(0, 3) : null, name: code }));
accounts.push({ code: '511', parent_code: null, name: '511' }, { code: '333', parent_code: null, name: '333' });
accounts.find((a) => a.code === '33311').parent_code = '333';
accounts.find((a) => a.code === '5111').parent_code = '511';

describe('bảng cân đối phát sinh', () => {
  it('cân và gộp theo cấp', () => {
    const tb = trialBalance(accounts, rows, 1);
    expect(tb.balanced).toBe(true);
    expect(tb.lines.find((l) => l.code === '511')).toMatchObject({ credit: 200, closeCr: 200 });
    expect(tb.lines.find((l) => l.code === '333')).toMatchObject({ credit: 20 });
    expect(tb.total.debit).toBe(tb.total.credit);
  });
  it('dư đầu kỳ chuyển sang cột Nợ hoặc Có', () => {
    const tb = trialBalance(accounts, [{ code: '112', open: 500, debit: 0, credit: 100 }, { code: '411', open: -500, debit: 0, credit: 0 }], 1);
    expect(tb.lines[0]).toMatchObject({ openDr: 500, closeDr: 400 });
    expect(tb.lines[1]).toMatchObject({ openCr: 500, closeCr: 500 });
    expect(tb.balanced).toBe(false); // 500−100 ≠ 500 ở cột cuối: sổ lệch thì tổng cũng lệch
  });
});

describe('báo cáo tài chính', () => {
  it('kết quả kinh doanh: doanh thu 200, giá vốn 120, chi phí 40 → lãi 40', () => {
    const is = incomeStatement(rows);
    const v = (c) => is.lines.find((l) => l.code === c).amount;
    expect(v('10')).toBe(200);
    expect(v('20')).toBe(80);
    expect(v('26')).toBe(-40);
    expect(is.profit).toBe(40);
  });
  it('bảng cân đối cân: tài sản = nợ + vốn, lợi nhuận kỳ vào 421', () => {
    const bs = balanceSheet(rows);
    expect(bs.balanced).toBe(true);
    expect(bs.totalAssets).toBe(closing(rows[0]) + 180 + 100 - 10);
    expect(bs.equity.find((e) => e.code === '421').amount).toBe(40);
  });
  it('dư Nợ của 331 là tài sản (trả trước), dư Có của 131 là nguồn vốn (khách trả trước)', () => {
    const r = [{ code: '112', open: 0, debit: 150, credit: 0 }, { code: '331', open: 0, debit: 100, credit: 0 }, { code: '131', open: 0, debit: 0, credit: 50 }, { code: '411', open: 0, debit: 0, credit: 200 }];
    const bs = balanceSheet(r);
    expect(bs.balanced).toBe(true);
    expect(bs.assets.find((a) => a.code === '130').amount).toBe(100);
    expect(bs.liabilities.find((l) => l.code === '311').amount).toBe(50);
  });
  it('lưu chuyển tiền khớp biến động tiền', () => {
    const cf = cashFlow(rows);
    expect(cf.reconciled).toBe(true);
    expect(cf.cashEnd - cf.cashStart).toBe(1090);
    expect(cf.investing).toBe(-100);
    expect(cf.financing).toBe(1000);
    expect(cf.operating).toBe(190);
  });
  it('lưu chuyển tiền khớp cả khi có số dư đầu kỳ', () => {
    const r = [
      { code: '112', open: 500, debit: 100, credit: 0 },
      { code: '131', open: 300, debit: 0, credit: 100 }, // thu nợ
      { code: '411', open: -800, debit: 0, credit: 0 },
      { code: '5111', open: 0, debit: 0, credit: 100 },
      { code: '131', open: 0, debit: 100, credit: 0 }, // bán chịu
    ];
    expect(cashFlow(r).reconciled).toBe(true);
  });
});
