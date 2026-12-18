import { describe, expect, it } from 'vitest';
import { assetDisposalLines, assetRunLines, totals } from '../../src/platform/accounting/posting.js';
import { addMonths, amountIn, disposalResult, planEnd, schedule } from '../../src/platform/assets/depreciation.js';
import * as ui from '../../src/modules/assets/logic.js';

describe('khấu hao đường thẳng', () => {
  it('chia đều theo tháng, tháng cuối nhận phần làm tròn, tổng đúng bằng nguyên giá trừ giá trị thanh lý', () => {
    const s = schedule({ cost: 10000, residual: 1000, start: '2026-01', months: 7 }, 0);
    expect(s).toHaveLength(7);
    expect(s[0].amount).toBe(1286);
    expect(s[6].amount).toBe(9000 - 1286 * 6);
    expect(s[6].accumulated).toBe(9000);
    expect(s[6].nbv).toBe(1000);
    expect(planEnd({ start: '2026-01', months: 7 })).toBe('2026-07');
    expect(amountIn({ cost: 1200, residual: 0, start: '2026-03', months: 12 }, '2026-05', 0)).toBe(100);
  });
  it('dừng trước tháng thanh lý', () => {
    expect(schedule({ cost: 1200, start: '2026-01', months: 12, stopBefore: '2026-04' }, 0).map((x) => x.period)).toEqual(['2026-01', '2026-02', '2026-03']);
  });
  it('khớp với quy tắc của module Assets ở giao diện', () => {
    for (const [cost, residual, months] of [[10000, 1000, 7], [25000000, 0, 36], [999, 0, 4], [1000000, 100000, 60]]) {
      const ui_ = ui.schedule({ kind: 'fixed', cost, plan: { start: '2026-01', months, residual } }, 'VND').map((x) => [x.period, x.amount, x.accumulated, x.nbv]);
      const sv = schedule({ cost, residual, start: '2026-01', months }, 0).map((x) => [x.period, x.amount, x.accumulated, x.nbv]);
      expect(sv).toEqual(ui_);
    }
    expect(addMonths('2026-11', 3)).toBe(ui.addMonths('2026-11', 3));
  });
  it('kết quả thanh lý: lãi = thu − chi phí − giá trị còn lại', () => {
    expect(disposalResult({ cost: 12000, accumulated: 4000, proceeds: 9000, costs: 500 }, 0)).toEqual({ accumulated: 4000, nbv: 8000, proceeds: 9000, costs: 500, gain: 500 });
  });
});

const acc = { expenseFixed: '6424', expenseTool: '6423', accumDep: '2141', accumDepIntangible: '2143', prepaid: '242', disposalExpense: '811', otherIncome: '711', receivable: '131', payable: '331' };
describe('định khoản khấu hao và thanh lý', () => {
  it('chạy kỳ: gộp theo cặp tài khoản, cân', () => {
    const l = assetRunLines([{ kind: 'fixed', amount: 100, assetAccount: '2111' }, { kind: 'fixed', amount: 50, assetAccount: '2131' }, { kind: 'tool', amount: 30, assetAccount: '242' }, { kind: 'fixed', amount: 0, assetAccount: '211' }], acc);
    expect(l.map((x) => [x.account, x.debit, x.credit])).toEqual([['6424', 150, 0], ['6423', 30, 0], ['2141', 0, 100], ['2143', 0, 50], ['242', 0, 30]]);
    expect(totals(l).balanced).toBe(true);
  });
  it('thanh lý TSCĐ: hao mòn + 811 / nguyên giá; tiền thu và chi phí', () => {
    const l = assetDisposalLines({ kind: 'fixed', cost: 12000, accumulated: 4000, proceeds: 9000, costs: 500, assetAccount: '2112' }, acc);
    expect(l.map((x) => [x.account, x.debit, x.credit])).toEqual([['2141', 4000, 0], ['811', 8000, 0], ['2112', 0, 12000], ['131', 9000, 0], ['711', 0, 9000], ['811', 500, 0], ['331', 0, 500]]);
    expect(totals(l).balanced).toBe(true);
  });
  it('thanh lý công cụ: phần chưa phân bổ Nợ 811 / Có 242; hết phân bổ thì không có bút toán', () => {
    expect(assetDisposalLines({ kind: 'tool', cost: 1000, accumulated: 400, proceeds: 0, costs: 0, assetAccount: '242' }, acc).map((x) => [x.account, x.debit, x.credit])).toEqual([['811', 600, 0], ['242', 0, 600]]);
    expect(assetDisposalLines({ kind: 'tool', cost: 1000, accumulated: 1000, proceeds: 0, costs: 0, assetAccount: '242' }, acc)).toEqual([]);
  });
  it('hao mòn lớn hơn nguyên giá bị chặn', () => {
    expect(() => assetDisposalLines({ kind: 'fixed', cost: 100, accumulated: 200, proceeds: 0, costs: 0, assetAccount: '2111' }, acc)).toThrow(RangeError);
  });
});
