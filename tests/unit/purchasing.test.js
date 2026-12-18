import { describe, expect, it } from 'vitest';
import { billLines, purchaseReturnLines, totals, vendorPaymentLines } from '../../src/platform/accounting/posting.js';
import { checkMatch, dueDate, needsApproval, openToBill, openToReceive, orderStatusAfterReceive } from '../../src/platform/purchasing/match.js';

const lines = [
  { lineNo: 1, qty: 10, receivedQty: 4, billedQty: 1 },
  { lineNo: 2, qty: 2, receivedQty: 2, billedQty: 2 },
];

describe('đối chiếu ba bên', () => {
  it('số lượng còn nhận / còn lập hoá đơn', () => {
    expect(openToReceive(lines[0])).toBe(6);
    expect(openToBill(lines[0])).toBe(3);
    expect(openToReceive(lines[1])).toBe(0);
    expect(openToBill(lines[1])).toBe(0);
  });
  it('nhận quá đặt, lập hoá đơn quá đã nhận, dòng lạ, trùng dòng, số lượng không dương bị báo', () => {
    expect(checkMatch('receive', lines, [{ lineNo: 1, qty: 6 }])).toEqual([]);
    expect(checkMatch('receive', lines, [{ lineNo: 1, qty: 6.5 }])[0]).toMatchObject({ code: 'over_receive', open: 6 });
    expect(checkMatch('bill', lines, [{ lineNo: 1, qty: 4 }])[0]).toMatchObject({ code: 'over_bill', open: 3 });
    expect(checkMatch('bill', lines, [{ lineNo: 9, qty: 1 }])[0].code).toBe('unknown_line');
    expect(checkMatch('bill', lines, [{ lineNo: 1, qty: 1 }, { lineNo: 1, qty: 1 }])[0].code).toBe('duplicate_line');
    expect(checkMatch('bill', lines, [{ lineNo: 1, qty: 0 }])[0].code).toBe('qty_not_positive');
  });
  it('trạng thái sau khi nhận, hạn mức duyệt, hạn thanh toán', () => {
    expect(orderStatusAfterReceive([{ qty: 2, receivedQty: 2 }, { qty: 1, receivedQty: 0.5 }])).toBe('partial');
    expect(orderStatusAfterReceive([{ qty: 2, receivedQty: 2 }])).toBe('received');
    expect(needsApproval(20000000, 20000000)).toBe(true);
    expect(needsApproval(19999999, 20000000)).toBe(false);
    expect(needsApproval(1, 0)).toBe(true);
    expect(dueDate('2026-12-20', 30)).toBe('2027-01-19');
  });
});

const acc = { payable: '331', vatIn: '1331', inventory: '156', stockOffset: '3388', expense: '6427', stockGl: true };
describe('định khoản hoá đơn mua và trả tiền', () => {
  const bill = { totalBase: 1100, netBase: 1000, vatBase: 100, partnerId: 'p', lines: [{ netBase: 700, kind: 'goods', itemId: 'i1' }, { netBase: 300, kind: 'service' }] };
  it('hạch toán kho bật: hàng Nợ 3388, dịch vụ Nợ chi phí, thuế Nợ 1331, Có 331', () => {
    const l = billLines(bill, acc);
    expect(l.map((x) => [x.account, x.debit, x.credit])).toEqual([['3388', 700, 0], ['6427', 300, 0], ['1331', 100, 0], ['331', 0, 1100]]);
    expect(l[0].itemId).toBe('i1');
    expect(totals(l).balanced).toBe(true);
  });
  it('hạch toán kho tắt: hàng Nợ 156', () => {
    expect(billLines(bill, { ...acc, stockGl: false })[0].account).toBe('156');
  });
  it('làm tròn dồn vào dòng lớn nhất; tổng sai bị chặn', () => {
    const l = billLines({ ...bill, netBase: 1001, totalBase: 1101 }, acc);
    expect(totals(l).balanced).toBe(true);
    expect(() => billLines({ ...bill, totalBase: 1 }, acc)).toThrow(RangeError);
  });
  it('trả tiền: Nợ 331 / Có tiền mặt hoặc ngân hàng', () => {
    const c = { payable: '331', cash: '111', bank: '112' };
    expect(vendorPaymentLines({ amountBase: 500, method: 'cash' }, c).map((x) => [x.account, x.debit, x.credit])).toEqual([['331', 500, 0], ['111', 0, 500]]);
    expect(vendorPaymentLines({ amountBase: 500, method: 'bank' }, c)[1].account).toBe('112');
    expect(() => vendorPaymentLines({ amountBase: 0, method: 'cash' }, c)).toThrow(RangeError);
  });
  it('trả hàng mua: đảo hoá đơn, Nợ 331 trước; kho bật thì Có 3388, tắt thì Có 156; dịch vụ Có chi phí', () => {
    const r = purchaseReturnLines(bill, acc);
    expect(totals(r).balanced).toBe(true);
    expect(r[0]).toMatchObject({ account: '331', debit: bill.totalBase, credit: 0 });
    expect(r.every((x, i) => i === 0 || x.debit === 0)).toBe(true);
    expect(r.filter((x) => x.credit > 0).map((x) => x.account)).toContain('1331');
    expect(purchaseReturnLines(bill, { ...acc, stockGl: false }).some((x) => x.account === '156' && x.credit > 0)).toBe(true);
  });
});
