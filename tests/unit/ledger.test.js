// Sổ cái kép và hệ thống tài khoản TT99 / TT200 / TT133
import { describe, expect, it } from 'vitest';
import {
  CHART_TT133, CHART_TT200, CHART_TT99, TT133, TT200, TT99, TT200_TO_TT133, accountLedger, balance, closeThrough, closingEntries, emptyLedger,
  entryFromPairs, post, reopen, reverse, toTT133, trialBalance, validateEntry,
} from '../../src/platform/accounting';
import { periodLines, disposalEntries } from '../../src/modules/assets/logic';

const L = (account, debit, credit = 0) => ({ account, debit, credit });

describe('hệ thống tài khoản', () => {
  it('TT99/2025: 71 tài khoản cấp 1, có 215 tài sản sinh học và 332, bỏ 161/441/461/466; cấp dưới có cha', () => {
    const codes = TT99.map((r) => r[0]);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.filter((c) => c.length === 3)).toHaveLength(71);
    for (const c of codes) if (c.length > 3) expect(codes.some((p) => p.length < c.length && c.startsWith(p)), c).toBe(true);
    for (const c of ['215', '2295', '332', '33311', '82112']) expect(CHART_TT99.has(c), c).toBe(true);
    for (const c of ['161', '441', '461', '466']) expect(CHART_TT99.has(c), c).toBe(false);
    expect(CHART_TT99.get('112').name).toBe('Tiền gửi không kỳ hạn');
    expect(CHART_TT99.get('214').normal).toBe('credit');
    expect(CHART_TT99.get('215122')).toMatchObject({ normal: 'credit', parent: '21512', level: 4 });
  });
  it('số hiệu không trùng, cấp 1 có 3 chữ số, cấp dưới có cha', () => {
    for (const rows of [TT200, TT133]) {
      const codes = rows.map((r) => r[0]);
      expect(new Set(codes).size).toBe(codes.length);
      for (const c of codes) {
        expect(c).toMatch(/^\d{3,5}$/);
        if (c.length > 3) expect(codes.some((p) => p.length < c.length && c.startsWith(p)), c).toBe(true);
      }
    }
  });
  it('TT200 đủ các tài khoản cấp 1 chính, TT133 bỏ 641 và 521', () => {
    for (const c of ['111', '112', '131', '133', '152', '153', '156', '211', '213', '214', '242', '331', '333', '334', '338', '411', '421', '511', '515', '521', '632', '635', '641', '642', '711', '811', '821', '911']) expect(CHART_TT200.has(c), c).toBe(true);
    for (const c of ['641', '521', '621', '627', '212', '213']) expect(CHART_TT133.has(c), c).toBe(false);
    expect(CHART_TT133.get('6421').name).toBe('Chi phí bán hàng');
  });
  it('tính chất và số dư thông thường, kể cả tài khoản điều chỉnh giảm', () => {
    expect(CHART_TT200.get('1121')).toMatchObject({ type: 'asset', normal: 'debit', parent: '112', level: 2 });
    expect(CHART_TT200.get('33311')).toMatchObject({ type: 'liability', normal: 'credit', parent: '3331', level: 3 });
    expect(CHART_TT200.get('2141')).toMatchObject({ type: 'asset', contra: true, normal: 'credit' });
    expect(CHART_TT200.get('5211')).toMatchObject({ type: 'revenue', contra: true, normal: 'debit' });
    expect(CHART_TT200.get('419').normal).toBe('debit');
    expect(CHART_TT200.isLeaf('112')).toBe(false);
    expect(CHART_TT200.isLeaf('131')).toBe(true);
  });
  it('đổi TT200 sang TT133', () => {
    expect(toTT133('2114')).toBe('2111');
    expect(toTT133('2135')).toBe('2113');
    expect(toTT133('6414')).toBe('6421');
    expect(toTT133('6424')).toBe('6422');
    expect(toTT133('5212')).toBe('5111');
    expect(toTT133('1121')).toBe('1121');
    expect(toTT133('1531')).toBe('153');
    expect(toTT133('3341')).toBe('334');
    expect(toTT133('347')).toBe(null);
    expect(toTT133('1611')).toBe(null);
  });
  it('mọi tài khoản chi tiết TT200 đổi được sang một tài khoản chi tiết TT133, hoặc null có chủ ý', () => {
    for (const code of CHART_TT200.leaves()) {
      const m = toTT133(code);
      if (m === null) continue;
      expect(CHART_TT133.isLeaf(m), `${code} → ${m}`).toBe(true);
    }
    for (const m of Object.values(TT200_TO_TT133)) if (m) expect(CHART_TT133.has(m), m).toBe(true);
  });
});

describe('bút toán', () => {
  it('hợp lệ khi cân và ghi vào tài khoản chi tiết', () => {
    expect(validateEntry({ date: '2026-11-23', lines: [L('1121', 110000), L('5113', 0, 100000), L('33311', 0, 10000)] }, CHART_TT200)).toEqual([]);
  });
  it('báo lỗi rõ ràng', () => {
    const v = (lines, date = '2026-11-23') => validateEntry({ date, lines }, CHART_TT200);
    expect(v([L('1121', 100), L('5113', 0, 90)])).toContain('unbalanced');
    expect(v([L('112', 100), L('5113', 0, 100)])).toContain('detail');
    expect(v([L('9999', 100), L('5113', 0, 100)])).toContain('account');
    expect(v([L('1121', 100, 100), L('5113', 0, 0)])).toContain('side');
    expect(v([L('1121', 10.5), L('5113', 0, 10.5)])).toContain('amount');
    expect(v([L('1121', 100)])).toContain('lines');
    expect(v([L('1121', 100), L('5113', 0, 100)], '23/11/2026')).toContain('date');
    expect(validateEntry({ date: '2026-11-23', lines: [L('6414', 100), L('2141', 0, 100)] }, CHART_TT133)).toContain('account');
  });
  it('ghi sổ không sửa sổ cũ, đánh số tuần tự, chặn kỳ đã khoá', () => {
    const l0 = emptyLedger();
    const l1 = post(l0, { date: '2026-10-05', memo: 'Góp vốn', lines: [L('1121', 500000000), L('4111', 0, 500000000)] });
    expect(l0.entries).toHaveLength(0);
    expect(l1.entries[0].id).toBe('BT-000001');
    const l2 = closeThrough(l1, '2026-10');
    expect(() => post(l2, { date: '2026-10-31', lines: [L('6427', 1000), L('1111', 0, 1000)] })).toThrow(/closed/);
    expect(() => closeThrough(l2, '2026-09')).toThrow();
    expect(post(l2, { date: '2026-11-01', lines: [L('6427', 1000), L('1111', 0, 1000)] }).entries).toHaveLength(2);
  });
  it('bút toán đảo triệt tiêu bút toán gốc và chỉ đảo một lần', () => {
    let l = post(emptyLedger(), { date: '2026-11-02', lines: [L('6427', 3000), L('331', 0, 3000)] });
    l = reverse(l, 'BT-000001', '2026-11-03');
    expect(l.entries[1]).toMatchObject({ reverses: 'BT-000001', lines: [L('6427', 0, 3000), L('331', 3000, 0)] });
    expect(balance(l.entries, CHART_TT200, '331')).toBe(0);
    expect(() => reverse(l, 'BT-000001', '2026-11-04')).toThrow(/reversed/);
  });
});

// Một tháng của công ty dịch vụ: góp vốn, bán dịch vụ có VAT, thu tiền, chi phí, khấu hao, chiết khấu
function november() {
  let l = emptyLedger();
  const e = (date, memo, ...lines) => (l = post(l, { date, memo, lines }));
  e('2026-10-01', 'Góp vốn', L('1121', 1000000000), L('4111', 0, 1000000000));
  e('2026-11-03', 'Hoá đơn dịch vụ', L('131', 220000000), L('5113', 0, 200000000), L('33311', 0, 20000000));
  e('2026-11-10', 'Khách trả tiền', L('1121', 150000000), L('131', 0, 150000000));
  e('2026-11-12', 'Chiết khấu thương mại', L('5211', 10000000), L('33311', 1000000), L('131', 0, 11000000));
  e('2026-11-15', 'Lương tháng 11', L('6421', 60000000), L('6411', 40000000), L('3341', 0, 100000000));
  e('2026-11-30', 'Khấu hao', L('6424', 5000000), L('2141', 0, 5000000));
  e('2026-11-30', 'Lãi tiền gửi', L('1121', 2000000), L('515', 0, 2000000));
  return l;
}

describe('báo cáo', () => {
  it('bảng cân đối số phát sinh cân và cộng dồn lên cấp trên', () => {
    const { entries } = november();
    const tb = trialBalance(entries, CHART_TT200, { from: '2026-11-01', to: '2026-11-30' });
    expect(tb.balanced).toBe(true);
    const row = (c) => tb.rows.find((r) => r.code === c);
    expect(row('112').opening).toEqual({ debit: 1000000000, credit: 0 });
    expect(row('112').closing).toEqual({ debit: 1152000000, credit: 0 });
    expect(row('411').opening).toEqual({ debit: 0, credit: 1000000000 });
    expect(row('411').period).toEqual({ debit: 0, credit: 0 });
    expect(row('333').closing).toEqual({ debit: 0, credit: 19000000 });
    expect(row('3331').closing).toEqual({ debit: 0, credit: 19000000 });
    expect(row('642').period.debit).toBe(65000000);
    expect(tb.totals.opening).toEqual({ debit: 1000000000, credit: 1000000000 });
  });
  it('số dư theo chiều thông thường và sổ chi tiết có số dư lũy kế', () => {
    const { entries } = november();
    expect(balance(entries, CHART_TT200, '131')).toBe(59000000);
    expect(balance(entries, CHART_TT200, '2141')).toBe(5000000);
    expect(balance(entries, CHART_TT200, '131', { to: '2026-11-05' })).toBe(220000000);
    const gl = accountLedger(entries, '131', { from: '2026-11-01', to: '2026-11-30' });
    expect(gl.opening).toBe(0);
    expect(gl.lines.map((x) => x.balance)).toEqual([220000000, 70000000, 59000000]);
    expect(gl.lines[0].contra).toEqual(['5113', '33311']);
  });
  it('kết chuyển cuối kỳ: giảm trừ vào 511, doanh thu và chi phí vào 911, lãi vào 4212', () => {
    let l = november();
    const closing = closingEntries(l.entries, CHART_TT200, { from: '2026-11-01', to: '2026-11-30' });
    expect(closing.map((x) => x.memo)).toEqual(['Kết chuyển các khoản giảm trừ doanh thu', 'Kết chuyển doanh thu và thu nhập', 'Kết chuyển chi phí', 'Kết chuyển lãi']);
    for (const x of closing) l = post(l, x);
    // doanh thu thuần 190tr + tài chính 2tr − chi phí 105tr = lãi 87tr
    expect(balance(l.entries, CHART_TT200, '4212')).toBe(87000000);
    for (const c of ['5113', '5211', '515', '6421', '6411', '6424', '911']) expect(balance(l.entries, CHART_TT200, c), c).toBe(0);
    expect(trialBalance(l.entries, CHART_TT200, { from: '2026-11-01', to: '2026-11-30' }).balanced).toBe(true);
    expect(closingEntries(l.entries, CHART_TT200, { from: '2026-11-01', to: '2026-11-30' }).length).toBe(0);
  });
  it('kết chuyển lỗ', () => {
    let l = post(emptyLedger('tt133'), { date: '2026-11-05', lines: [L('6422', 7000000), L('1111', 0, 7000000)] });
    l = post(l, { date: '2026-11-06', lines: [L('1111', 2000000), L('5113', 0, 2000000)] });
    const closing = closingEntries(l.entries, CHART_TT133, { from: '2026-11-01', to: '2026-11-30' });
    expect(closing.at(-1).memo).toBe('Kết chuyển lỗ');
    for (const x of closing) l = post(l, x);
    expect(balance(l.entries, CHART_TT133, '4212')).toBe(-5000000);
  });
});

describe('nối với các phân hệ', () => {
  it('bút toán khoá sổ Tài sản và thanh lý ghi được vào sổ cái TT200', () => {
    const assets = [
      { id: 'a1', code: 'TS-1', name: 'Laptop', kind: 'fixed', category: 'c1', cost: 36000000, plan: { start: '2026-01', months: 36, residual: 0 }, status: 'in_use', dept: 'd-sales' },
      { id: 'a2', code: 'CC-1', name: 'Ghế', kind: 'tool', category: 'c2', cost: 6000000, plan: { start: '2026-01', months: 12, residual: 0 }, status: 'in_use', dept: 'd-admin' },
    ];
    const categories = [{ id: 'c1', kind: 'fixed', account: '2114' }, { id: 'c2', kind: 'tool', account: '153' }];
    const r = periodLines({ assets, subs: [], categories, period: '2026-11', cur: 'VND', selling: (d) => d === 'd-sales' });
    expect(r.entries.length).toBeGreaterThan(0);
    const l = post(emptyLedger(), entryFromPairs(r.entries, { date: '2026-11-30', memo: 'KHTS 11/2026', source: 'assets' }));
    expect(trialBalance(l.entries, CHART_TT200).balanced).toBe(true);
    const d = disposalEntries({}, { accumulated: 11000000, nbv: 25000000, proceeds: 20000000, costs: 500000 }, '2114');
    expect(validateEntry(entryFromPairs(d, { date: '2026-11-30' }), CHART_TT200)).toEqual([]);
  });
});

describe('rà soát vòng 2', () => {
  it('entryFromPairs: số âm thành cặp Nợ/Có đảo chiều, bút toán vẫn hợp lệ', () => {
    const e = entryFromPairs([{ debit: '6424', credit: '2141', amount: -500000 }, { debit: '6424', credit: '2141', amount: 2000000 }], { date: '2026-11-30' });
    expect(e.lines).toEqual([
      { account: '2141', debit: 500000, credit: 0 },
      { account: '6424', debit: 0, credit: 500000 },
      { account: '6424', debit: 2000000, credit: 0 },
      { account: '2141', debit: 0, credit: 2000000 },
    ]);
    expect(validateEntry(e, CHART_TT200)).toEqual([]);
  });
  it('reopen chỉ lùi mốc khoá sổ, không khoá thêm', () => {
    const l = closeThrough(emptyLedger(), '2026-10');
    expect(reopen(l, '2026-09').closedThrough).toBe('2026-09');
    expect(reopen(l).closedThrough).toBe(null);
    expect(() => reopen(l, '2026-12')).toThrow();
    expect(() => reopen(l, '2026-10')).toThrow();
    expect(() => reopen(emptyLedger(), '2026-01')).toThrow();
    expect(() => reopen(l, '10/2026')).toThrow();
  });
});
