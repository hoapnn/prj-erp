// Sao kê ngân hàng và đối soát (Q26, migration 0011). Logic thuần dùng chung frontend/backend, có unit test.
// Ngân hàng thường bỏ dấu "-" và khoảng trắng trong nội dung chuyển khoản (VietQR giới hạn ký tự), nên số chứng từ
// "HD-2026-0001" có thể về thành "HD20260001" hoặc "HD 2026 0001": so khớp trên dạng đã chuẩn hoá.

/** Chuẩn hoá để so khớp: bỏ dấu tiếng Việt, chữ hoa, bỏ ký tự không phải chữ/số */
export const normalizeRef = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'D').toUpperCase().replace(/[^A-Z0-9]/g, '');

/**
 * Tìm số chứng từ trong nội dung chuyển khoản. docNumbers: các số chứng từ đang mở (ví dụ hoá đơn chưa thu đủ).
 * Trả về những số xuất hiện trong nội dung (sau chuẩn hoá), số dài trước để "HD-2026-0010" không bị nhận là "HD-2026-001".
 */
export function findRefs(description, docNumbers) {
  const text = normalizeRef(description);
  const found = [];
  let rest = text;
  for (const n of [...docNumbers].sort((a, b) => normalizeRef(b).length - normalizeRef(a).length)) {
    const key = normalizeRef(n);
    if (key && rest.includes(key)) {
      found.push(n);
      rest = rest.split(key).join('#');
    }
  }
  return found;
}

/**
 * Số tiền trên sao kê: số (giữ nguyên) hoặc chuỗi kiểu Việt Nam "1.234.567" / "1.234.567,50", kiểu Anh "1,234,567.50",
 * có thể có dấu âm hoặc ngoặc. Trả về chuỗi thập phân (không qua số dấu phẩy động) để đưa thẳng vào numeric của CSDL.
 */
export function parseAmount(v) {
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new RangeError(`Số tiền không hợp lệ: ${v}`);
    return String(v);
  }
  let s = String(v ?? '').trim().replace(/\s|VND|đ/gi, '');
  if (!s) throw new RangeError('Thiếu số tiền');
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (s.startsWith('-')) { neg = !neg; s = s.slice(1); } else if (s.startsWith('+')) s = s.slice(1);
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  let int = s;
  let frac = '';
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = lastDot > lastComma ? '.' : ',';
    const i = s.lastIndexOf(dec);
    int = s.slice(0, i);
    frac = s.slice(i + 1);
  } else if (lastComma >= 0 || lastDot >= 0) {
    const sep = lastComma >= 0 ? ',' : '.';
    const parts = s.split(sep);
    // một dấu và đúng 1–2 chữ số sau: phần thập phân; còn lại (nhóm 3 chữ số): phân cách hàng nghìn
    if (parts.length === 2 && parts[1].length <= 2) { int = parts[0]; frac = parts[1]; }
  }
  int = int.replace(/[.,]/g, '');
  if (!/^\d+$/.test(int) || !/^\d*$/.test(frac)) throw new RangeError(`Số tiền không hợp lệ: ${v}`);
  const out = `${int.replace(/^0+(?=\d)/, '')}${frac && /[1-9]/.test(frac) ? `.${frac.replace(/0+$/, '')}` : ''}`;
  return neg && out !== '0' ? `-${out}` : out;
}

/** Ngày trên sao kê: "dd/mm/yyyy", "dd-mm-yyyy", "yyyy-mm-dd" (có thể kèm giờ) → "yyyy-mm-dd" */
export function parseDate(v) {
  const s = String(v ?? '').trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(s);
  if (m) {
    const d = m[1].padStart(2, '0');
    const mo = m[2].padStart(2, '0');
    if (Number(mo) < 1 || Number(mo) > 12 || Number(d) < 1 || Number(d) > 31) throw new RangeError(`Ngày không hợp lệ: ${v}`);
    return `${m[3]}-${mo}-${d}`;
  }
  throw new RangeError(`Ngày không hợp lệ: ${v}`);
}

/**
 * Dòng sao kê thô (từ CSV/Excel đã đọc thành object) → dòng chuẩn theo bảng ánh xạ cột của từng ngân hàng.
 * mapping: { date, amount } hoặc { date, credit, debit } (ghi có = tiền vào, dương; ghi nợ = tiền ra, âm), cùng
 * description, ref, counterpartyName, counterpartyAccount (tuỳ chọn). Dòng lỗi trả về { error } để báo cáo theo dòng.
 */
export function parseStatementRows(rows, mapping) {
  return rows.map((r, i) => {
    try {
      let amount;
      if (mapping.amount) amount = parseAmount(r[mapping.amount]);
      else {
        const cr = r[mapping.credit] ? parseAmount(r[mapping.credit]) : '0';
        const dr = r[mapping.debit] ? parseAmount(r[mapping.debit]) : '0';
        if (cr !== '0' && dr !== '0') throw new RangeError('Một dòng vừa ghi có vừa ghi nợ');
        amount = cr !== '0' ? cr : dr === '0' ? '0' : `-${dr.replace(/^-/, '')}`;
      }
      if (amount === '0') throw new RangeError('Số tiền bằng 0');
      return {
        lineNo: i + 1,
        date: parseDate(r[mapping.date]),
        amount,
        description: String(r[mapping.description] ?? '').trim(),
        bankRef: mapping.ref ? String(r[mapping.ref] ?? '').trim() || null : null,
        counterpartyName: mapping.counterpartyName ? String(r[mapping.counterpartyName] ?? '').trim() || null : null,
        counterpartyAccount: mapping.counterpartyAccount ? String(r[mapping.counterpartyAccount] ?? '').trim() || null : null,
      };
    } catch (e) {
      return { lineNo: i + 1, error: e.message };
    }
  });
}

/**
 * Gợi ý đối soát cho một dòng tiền vào: ứng viên là phiếu thu chưa đối soát hết ({ id, number, amount, date, invoiceNumbers })
 * và hoá đơn còn phải thu ({ id, number, balance }). Điểm: trùng số chứng từ trong nội dung +50, đúng số tiền +40,
 * cùng ngày +10. Trả về danh sách giảm dần theo điểm, chỉ những ứng viên ≥ 40 điểm.
 * @param {{ date: string, amount: string|number, description: string }} line
 * @param {{ receipts?: any[], invoices?: any[] }} candidates
 */
export function suggestMatches(line, { receipts = [], invoices = [] }) {
  const amt = String(line.amount);
  if (amt.startsWith('-')) return [];
  const refs = new Set(findRefs(line.description, [...receipts.flatMap((r) => [r.number, ...(r.invoiceNumbers || [])]), ...invoices.map((i) => i.number)]));
  const out = [];
  for (const r of receipts) {
    let score = 0;
    if (refs.has(r.number) || (r.invoiceNumbers || []).some((n) => refs.has(n))) score += 50;
    if (String(r.amount) === amt) score += 40;
    if (r.date === line.date) score += 10;
    if (score >= 40) out.push({ kind: 'receipt', id: r.id, number: r.number, score });
  }
  for (const i of invoices) {
    let score = 0;
    if (refs.has(i.number)) score += 50;
    if (String(i.balance) === amt) score += 40;
    if (score >= 40) out.push({ kind: 'invoice', id: i.id, number: i.number, score });
  }
  return out.sort((a, b) => b.score - a.score || (a.kind === 'receipt' ? -1 : 1));
}
