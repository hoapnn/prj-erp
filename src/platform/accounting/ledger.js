// Sổ cái kép: logic thuần (không React, không storage) để backend dùng lại nguyên vẹn.
// Số tiền là số nguyên theo đơn vị nhỏ nhất của tiền tệ (đồng; cent nếu là USD) để cộng trừ không lệch.
import { TT133, TT133_CONTRA, TT200_TO_TT133 } from './chart-tt133';
import { TT200, TT200_CONTRA } from './chart-tt200';
import { TT99, TT99_CONTRA } from './chart-tt99';

// Loại tài khoản theo chữ số đầu và số dư thông thường
const CLASS = {
  1: { type: 'asset', normal: 'debit' },
  2: { type: 'asset', normal: 'debit' },
  3: { type: 'liability', normal: 'credit' },
  4: { type: 'equity', normal: 'credit' },
  5: { type: 'revenue', normal: 'credit' },
  6: { type: 'expense', normal: 'debit' },
  7: { type: 'revenue', normal: 'credit' },
  8: { type: 'expense', normal: 'debit' },
  9: { type: 'summary', normal: 'none' },
};
const flip = (side) => (side === 'debit' ? 'credit' : 'debit');

/** Dựng hệ thống tài khoản tra cứu được từ danh sách [số hiệu, tên VI, tên EN] */
export function makeChart(id, rows, contra = []) {
  const codes = new Set(rows.map((r) => r[0]));
  const accounts = new Map();
  for (const [code, name, nameEn] of rows) {
    let parent = null;
    for (let n = code.length - 1; n >= 3 && !parent; n--) if (codes.has(code.slice(0, n))) parent = code.slice(0, n);
    const cls = CLASS[code[0]];
    const isContra = contra.some((c) => code.startsWith(c));
    accounts.set(code, { code, name, nameEn, parent, level: parent ? accounts.get(parent).level + 1 : 1, type: cls.type, contra: isContra, normal: isContra ? flip(cls.normal) : cls.normal, children: [] });
    if (parent) accounts.get(parent).children.push(code);
  }
  return {
    id,
    accounts,
    get: (code) => accounts.get(String(code)),
    has: (code) => accounts.has(String(code)),
    isLeaf: (code) => accounts.has(String(code)) && accounts.get(String(code)).children.length === 0,
    /** Tài khoản và mọi tài khoản cấp trên của nó */
    ancestors(code) {
      const out = [];
      for (let a = accounts.get(String(code)); a; a = a.parent ? accounts.get(a.parent) : null) out.push(a.code);
      return out;
    },
    leaves: () => [...accounts.values()].filter((a) => a.children.length === 0).map((a) => a.code),
  };
}

export const CHART_TT200 = makeChart('tt200', TT200, TT200_CONTRA);
export const CHART_TT133 = makeChart('tt133', TT133, TT133_CONTRA);
export const CHART_TT99 = makeChart('tt99', TT99, TT99_CONTRA);
export const CHARTS = { tt99: CHART_TT99, tt200: CHART_TT200, tt133: CHART_TT133 };

/** Tài khoản TT133 tương ứng với một tài khoản TT200 (null khi TT133 không có tài khoản tương ứng) */
export function toTT133(code) {
  for (let c = String(code); c.length >= 3; c = c.slice(0, -1)) {
    if (c in TT200_TO_TT133) return TT200_TO_TT133[c];
    if (CHART_TT133.has(c)) return c;
  }
  return null;
}

const isAmount = (n) => Number.isSafeInteger(n) && n >= 0;
const PERIOD = /^\d{4}-\d{2}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const periodOf = (date) => String(date).slice(0, 7);

/**
 * Kiểm tra một bút toán: { date, lines: [{ account, debit, credit, memo?, partner? }] }.
 * Trả về danh sách mã lỗi (rỗng là hợp lệ): date, lines, amount, side, account, detail, unbalanced, empty.
 */
export function validateEntry(entry, chart) {
  const errors = [];
  if (!entry || !DATE.test(entry.date || '')) errors.push('date');
  const lines = entry?.lines || [];
  if (lines.length < 2) errors.push('lines');
  let dr = 0;
  let cr = 0;
  for (const l of lines) {
    const d = l.debit || 0;
    const c = l.credit || 0;
    if (!isAmount(d) || !isAmount(c)) errors.push('amount');
    else if ((d > 0) === (c > 0)) errors.push('side'); // đúng một bên Nợ hoặc Có, khác 0
    if (!chart.has(l.account)) errors.push('account');
    else if (!chart.isLeaf(l.account)) errors.push('detail'); // ghi vào tài khoản chi tiết nhất
    dr += isAmount(d) ? d : 0;
    cr += isAmount(c) ? c : 0;
  }
  if (dr !== cr) errors.push('unbalanced');
  if (lines.length && dr === 0) errors.push('empty');
  return [...new Set(errors)];
}

/** Sổ cái rỗng: { entries, closedThrough (YYYY-MM hoặc null), next } */
export const emptyLedger = (chartId = 'tt200') => ({ chart: chartId, entries: [], closedThrough: null, next: 1 });

class LedgerError extends Error {
  constructor(codes) {
    super(`Bút toán không hợp lệ: ${codes.join(', ')}`);
    this.codes = codes;
  }
}
export { LedgerError };

/** Ghi một bút toán, trả về sổ mới (không sửa sổ cũ). Kỳ đã khoá không nhận bút toán. */
export function post(ledger, entry) {
  const chart = CHARTS[ledger.chart];
  const errors = validateEntry(entry, chart);
  if (!errors.length && ledger.closedThrough && periodOf(entry.date) <= ledger.closedThrough) errors.push('closed');
  if (errors.length) throw new LedgerError(errors);
  const id = entry.id || `BT-${String(ledger.next).padStart(6, '0')}`;
  if (ledger.entries.some((e) => e.id === id)) throw new LedgerError(['duplicate']);
  const lines = entry.lines.map((l) => ({ account: String(l.account), debit: l.debit || 0, credit: l.credit || 0, ...(l.memo ? { memo: l.memo } : {}), ...(l.partner ? { partner: l.partner } : {}) }));
  const saved = { id, date: entry.date, memo: entry.memo || '', source: entry.source || null, lines };
  return { ...ledger, entries: [...ledger.entries, saved], next: ledger.next + 1 };
}

/** Bút toán đảo (không xoá bút toán gốc): cùng tài khoản, đổi Nợ và Có */
export function reverse(ledger, id, date, memo) {
  const orig = ledger.entries.find((e) => e.id === id);
  if (!orig) throw new LedgerError(['missing']);
  if (ledger.entries.some((e) => e.reverses === id)) throw new LedgerError(['reversed']);
  const next = post(ledger, { date, memo: memo || `Đảo ${id}`, source: orig.source, lines: orig.lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit })) });
  const last = next.entries[next.entries.length - 1];
  next.entries[next.entries.length - 1] = { ...last, reverses: id };
  return next;
}

/** Khoá sổ đến hết kỳ (YYYY-MM), theo thứ tự; mở lại bằng reopen */
export function closeThrough(ledger, period) {
  if (!PERIOD.test(period)) throw new LedgerError(['period']);
  if (ledger.closedThrough && period <= ledger.closedThrough) throw new LedgerError(['closed']);
  return { ...ledger, closedThrough: period };
}
/** Mở lại sổ: chỉ lùi mốc khoá về kỳ trước đó (hoặc null là mở hết), không dùng để khoá thêm */
export function reopen(ledger, period) {
  if (period && !PERIOD.test(period)) throw new LedgerError(['period']);
  if (period && (!ledger.closedThrough || period >= ledger.closedThrough)) throw new LedgerError(['period']);
  return { ...ledger, closedThrough: period || null };
}

const inRange = (date, from, to) => (!from || date >= from) && (!to || date <= to);

/** Phát sinh Nợ, Có theo tài khoản chi tiết trong khoảng ngày (from, to là YYYY-MM-DD, có thể bỏ trống) */
export function movements(entries, { from, to } = {}) {
  const out = new Map();
  for (const e of entries) {
    if (!inRange(e.date, from, to)) continue;
    for (const l of e.lines) {
      const m = out.get(l.account) || { debit: 0, credit: 0 };
      m.debit += l.debit;
      m.credit += l.credit;
      out.set(l.account, m);
    }
  }
  return out;
}

// Số dư ròng (Nợ trừ Có) thành hai cột Nợ / Có
const split = (net) => (net >= 0 ? { debit: net, credit: 0 } : { debit: 0, credit: -net });
const dayBefore = (iso) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

/**
 * Bảng cân đối số phát sinh (bảng cân đối tài khoản) từ from đến to.
 * Mỗi dòng: { code, name, level, leaf, opening, period, closing } với opening/period/closing là { debit, credit }.
 * Tài khoản cấp trên cộng dồn từ cấp dưới. totals chỉ cộng cấp 1; balanced = Nợ bằng Có ở cả ba cột.
 */
export function trialBalance(entries, chart, { from, to } = {}) {
  const open = from ? movements(entries, { to: dayBefore(from) }) : new Map();
  const per = movements(entries, { from, to });
  const net = new Map(); // code → { open, dr, cr }
  const add = (code, o, d, c) => {
    for (const a of chart.ancestors(code)) {
      const x = net.get(a) || { open: 0, dr: 0, cr: 0 };
      x.open += o;
      x.dr += d;
      x.cr += c;
      net.set(a, x);
    }
  };
  for (const [code, m] of open) add(code, m.debit - m.credit, 0, 0);
  for (const [code, m] of per) add(code, 0, m.debit, m.credit);
  const rows = [...net.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, x]) => {
      const acc = chart.get(code);
      return { code, name: acc?.name || code, level: acc?.level || 1, leaf: chart.isLeaf(code), opening: split(x.open), period: { debit: x.dr, credit: x.cr }, closing: split(x.open + x.dr - x.cr) };
    })
    .filter((r) => r.opening.debit || r.opening.credit || r.period.debit || r.period.credit || r.closing.debit || r.closing.credit);
  const top = rows.filter((r) => r.level === 1);
  const sum = (k, s) => top.reduce((t, r) => t + r[k][s], 0);
  const totals = {
    opening: { debit: sum('opening', 'debit'), credit: sum('opening', 'credit') },
    period: { debit: sum('period', 'debit'), credit: sum('period', 'credit') },
    closing: { debit: sum('closing', 'debit'), credit: sum('closing', 'credit') },
  };
  const balanced = ['opening', 'period', 'closing'].every((k) => totals[k].debit === totals[k].credit);
  return { rows, totals, balanced };
}

/** Số dư của một tài khoản (kể cả tài khoản con) đến hết ngày to, theo số dư thông thường của nó (dương là đúng chiều) */
export function balance(entries, chart, code, { to } = {}) {
  const acc = chart.get(code);
  if (!acc) return 0;
  let net = 0;
  for (const [c, m] of movements(entries, { to })) if (c === acc.code || c.startsWith(acc.code)) net += m.debit - m.credit;
  return (acc.normal === 'credit' ? -net : net) || 0;
}

/** Sổ chi tiết một tài khoản: số dư đầu, từng dòng với số dư lũy kế (Nợ trừ Có), số dư cuối */
export function accountLedger(entries, code, { from, to } = {}) {
  const match = (c) => c === code || c.startsWith(code);
  let run = 0;
  if (from) for (const [c, m] of movements(entries, { to: dayBefore(from) })) if (match(c)) run += m.debit - m.credit;
  const opening = run;
  const lines = [];
  for (const e of [...entries].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
    if (!inRange(e.date, from, to)) continue;
    for (const l of e.lines) {
      if (!match(l.account)) continue;
      run += l.debit - l.credit;
      const other = e.lines.filter((x) => (l.debit ? x.credit : x.debit) && x.account !== l.account).map((x) => x.account);
      lines.push({ id: e.id, date: e.date, memo: l.memo || e.memo, account: l.account, contra: [...new Set(other)], debit: l.debit, credit: l.credit, balance: run });
    }
  }
  return { opening, lines, closing: run };
}

/**
 * Bút toán kết chuyển cuối kỳ (xác định kết quả kinh doanh):
 * 1. Kết chuyển các khoản giảm trừ doanh thu (521x) vào 511 (chỉ TT200).
 * 2. Kết chuyển doanh thu, thu nhập (511x, 515, 711) sang 911.
 * 3. Kết chuyển chi phí (632, 635, 641x, 642x, 811, 821x) sang 911.
 * 4. Kết chuyển lãi (lỗ) từ 911 sang 4212.
 * Trả về danh sách bút toán để ghi bằng post; kỳ không có phát sinh trả về [].
 */
export function closingEntries(entries, chart, { from, to, date = to }) {
  const per = movements(entries, { from, to });
  const net = (code) => {
    let n = 0;
    for (const [c, m] of per) if (c.startsWith(code)) n += m.debit - m.credit;
    return n;
  };
  const leafNets = (prefixes) => {
    const out = [];
    for (const [c, m] of per) if (prefixes.some((p) => c.startsWith(p))) out.push([c, m.debit - m.credit]);
    return out.filter(([, n]) => n !== 0).sort(([a], [b]) => a.localeCompare(b));
  };
  const out = [];
  // 1. giảm trừ doanh thu
  const deductions = chart.has('521') ? leafNets(['521']) : [];
  const revenueTarget = chart.isLeaf('5111') ? '5111' : '511';
  if (deductions.length) {
    const total = deductions.reduce((t, [, n]) => t + n, 0);
    out.push({ date, memo: 'Kết chuyển các khoản giảm trừ doanh thu', source: 'closing', lines: [{ account: revenueTarget, debit: total, credit: 0 }, ...deductions.map(([c, n]) => ({ account: c, debit: 0, credit: n }))] });
  }
  // 2. doanh thu, thu nhập: số dư Có (sau giảm trừ) chuyển sang 911
  const revNets = new Map(leafNets(['511', '515', '711']));
  const deducted = deductions.reduce((t, [, d]) => t + d, 0);
  if (deducted) revNets.set(revenueTarget, (revNets.get(revenueTarget) || 0) + deducted);
  const revenue = [...revNets.entries()].filter(([, n]) => n !== 0).sort(([a], [b]) => a.localeCompare(b));
  let result = 0; // dương = lãi
  if (revenue.length) {
    const total = revenue.reduce((t, [, n]) => t - n, 0);
    result += total;
    out.push({ date, memo: 'Kết chuyển doanh thu và thu nhập', source: 'closing', lines: [...revenue.map(([c, n]) => (n < 0 ? { account: c, debit: -n, credit: 0 } : { account: c, debit: 0, credit: n })), total >= 0 ? { account: '911', debit: 0, credit: total } : { account: '911', debit: -total, credit: 0 }] });
  }
  // 3. chi phí
  const expenses = leafNets(['632', '635', '641', '642', '811', '821']);
  if (expenses.length) {
    const total = expenses.reduce((t, [, n]) => t + n, 0);
    result -= total;
    out.push({ date, memo: 'Kết chuyển chi phí', source: 'closing', lines: [total >= 0 ? { account: '911', debit: total, credit: 0 } : { account: '911', debit: 0, credit: -total }, ...expenses.map(([c, n]) => (n >= 0 ? { account: c, debit: 0, credit: n } : { account: c, debit: -n, credit: 0 }))] });
  }
  // 4. lãi hoặc lỗ sang lợi nhuận chưa phân phối năm nay (cộng phần 911 có sẵn trong kỳ, nếu có)
  result -= net('911');
  if (result > 0) out.push({ date, memo: 'Kết chuyển lãi', source: 'closing', lines: [{ account: '911', debit: result, credit: 0 }, { account: '4212', debit: 0, credit: result }] });
  if (result < 0) out.push({ date, memo: 'Kết chuyển lỗ', source: 'closing', lines: [{ account: '4212', debit: -result, credit: 0 }, { account: '911', debit: 0, credit: -result }] });
  return out;
}

/**
 * Chuyển các dòng { debit, credit, amount } mà các phân hệ đang sinh ra (Tài sản, Thu phí) thành một bút toán kép.
 * toMinor đổi số tiền sang đơn vị nhỏ nhất (mặc định: làm tròn số nguyên, hợp với VND).
 */
export function entryFromPairs(pairs, { date, memo, source, toMinor = (n) => Math.round(n) }) {
  const lines = [];
  for (const p of pairs) {
    const amount = toMinor(p.amount);
    if (!amount) continue;
    // số âm (ví dụ hoàn nhập, giảm giá trị) là cặp Nợ/Có đảo chiều, không phải dòng Nợ âm
    const [dr, cr] = amount > 0 ? [p.debit, p.credit] : [p.credit, p.debit];
    lines.push({ account: String(dr), debit: Math.abs(amount), credit: 0 });
    lines.push({ account: String(cr), debit: 0, credit: Math.abs(amount) });
  }
  return { date, memo, source, lines };
}
