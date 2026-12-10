// Trung tâm Import: đọc CSV, dựng dòng nhập theo loại dữ liệu, tính SHA-256 của tệp (chống ghi trùng cùng một tệp).
// Logic thuần (không DOM) để có unit test; màn hình ở ImportCenter.jsx.

/** Tách CSV (dấu phẩy hoặc chấm phẩy, có ngoặc kép, CRLF, BOM) thành bảng các ô */
export function parseCsv(text) {
  const src = String(text).replace(/^﻿/, '');
  const first = src.split(/\r?\n/, 1)[0] || '';
  const sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') (cell += '"', i++);
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) (row.push(cell), (cell = ''));
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

/** Bảng → danh sách bản ghi theo dòng tiêu đề (tiêu đề không phân biệt hoa thường, bỏ khoảng trắng) */
export function toRecords(table) {
  if (!table.length) return [];
  const head = table[0].map((h) => h.trim().replace(/\s+/g, '').toLowerCase());
  return table.slice(1).map((cells, i) => ({ line: i + 2, ...Object.fromEntries(head.map((h, j) => [h, (cells[j] ?? '').trim()])) }));
}

/** '1.234.567,5' (kiểu Việt) hoặc '1,234,567.5' hoặc '1234.5' → số; ô trống → undefined; chữ → NaN */
export function parseAmount(s) {
  const t = String(s ?? '').trim().replace(/\s/g, '');
  if (t === '') return undefined;
  const lastComma = t.lastIndexOf(',');
  const lastDot = t.lastIndexOf('.');
  let n = t;
  if (lastComma >= 0 && lastDot >= 0) n = lastComma > lastDot ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (lastComma >= 0) n = /^\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
  else if (lastDot >= 0 && /^\d{1,3}(\.\d{3})+$/.test(t)) n = t.replace(/\./g, '');
  return /^-?\d+(\.\d+)?$/.test(n) ? Number(n) : Number.NaN;
}

/** 'dd/mm/yyyy' hoặc 'yyyy-mm-dd' → 'yyyy-mm-dd' (hoặc chuỗi gốc nếu không nhận ra) */
export function parseDate(s) {
  const t = String(s ?? '').trim();
  const m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : t;
}

export const KINDS = {
  partner: { columns: ['code', 'name', 'taxcode', 'email', 'province', 'paymenttermdays', 'roles'], sample: ['KH-001', 'Công ty TNHH Ví dụ', '0312345678', 'ketoan@vidu.vn', 'TP. Hồ Chí Minh', '30', 'customer'] },
  product: { columns: ['code', 'name', 'unit', 'unitprice', 'vatcode', 'kind'], sample: ['SP-001', 'Xoài sấy 1 kg', 'kg', '150000', '8', 'goods'] },
  opening: { columns: ['entry', 'date', 'account', 'debit', 'credit', 'partnercode', 'memo'], sample: ['SDDK-1', '2026-01-01', '112', '500000000', '', '', 'Số dư đầu kỳ'] },
};
/** Dòng tiêu đề + dòng mẫu của tệp mẫu để người dùng tải về */
export const templateCsv = (kind) => `${KINDS[kind].columns.join(',')}\r\n${KINDS[kind].sample.join(',')}\r\n`;

const num = (v, field, errors, line) => {
  const n = parseAmount(v);
  if (Number.isNaN(n)) errors.push({ line, field, message: `"${v}" không phải số` });
  return n;
};

/**
 * Bản ghi CSV → { rows: [{ sourceKey, data }], errors: [{ line, field, message }] } cho POST /imports.
 * kind: 'partner' | 'product' | 'opening' (số dư đầu kỳ = bút toán kind 'opening', gom các dòng cùng cột `entry`).
 */
export function buildRows(kind, records) {
  const errors = [];
  const rows = [];
  if (kind === 'partner') {
    for (const r of records) {
      if (!r.code || !r.name) { errors.push({ line: r.line, field: 'code', message: 'Thiếu mã hoặc tên' }); continue; }
      const roles = (r.roles || 'customer').split(/[;|/ ]+/).filter(Boolean).map((x) => x.toLowerCase());
      const term = r.paymenttermdays ? num(r.paymenttermdays, 'paymentTermDays', errors, r.line) : undefined;
      rows.push({ sourceKey: r.code, data: { code: r.code, name: r.name, ...(r.taxcode ? { taxCode: r.taxcode } : {}), ...(r.email ? { email: r.email } : {}), ...(r.province ? { province: r.province } : {}), ...(term !== undefined ? { paymentTermDays: term } : {}), roles } });
    }
  } else if (kind === 'product') {
    for (const r of records) {
      if (!r.code || !r.name) { errors.push({ line: r.line, field: 'code', message: 'Thiếu mã hoặc tên' }); continue; }
      const price = num(r.unitprice, 'unitPrice', errors, r.line);
      rows.push({ sourceKey: r.code, data: { code: r.code, name: r.name, ...(r.unit ? { unit: r.unit } : {}), ...(price !== undefined ? { unitPrice: price } : {}), ...(r.vatcode ? { vatCode: r.vatcode.replace('%', '') } : {}), ...(r.kind ? { kind: r.kind.toLowerCase() } : {}) } });
    }
  } else if (kind === 'opening') {
    const groups = new Map();
    for (const r of records) {
      if (!r.entry || !r.account) { errors.push({ line: r.line, field: 'entry', message: 'Thiếu số bút toán hoặc tài khoản' }); continue; }
      const dr = num(r.debit, 'debit', errors, r.line);
      const cr = num(r.credit, 'credit', errors, r.line);
      const g = groups.get(r.entry) || { date: parseDate(r.date), memo: r.memo || '', lines: [] };
      g.lines.push({ account: r.account, debit: dr || 0, credit: cr || 0, ...(r.partnercode ? { partnerCode: r.partnercode } : {}) });
      groups.set(r.entry, g);
    }
    for (const [entry, g] of groups) rows.push({ sourceKey: entry, data: { number: entry, date: g.date, kind: 'opening', memo: g.memo, lines: g.lines } });
  }
  return { rows, errors };
}

/** Loại trong giao diện → loại gửi lên API */
export const API_KIND = { partner: 'partner', product: 'product', opening: 'journal' };

// SHA-256 (hex) thuần JS: giống crypto.subtle nhưng dùng được mọi nơi (kể cả test, trang file://)
const K = Array.from({ length: 64 }, (_, i) => {
  let n = 2;
  let found = 0;
  let c = 0;
  while (found <= i) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
    if (prime) { c = n; found++; }
    n++;
  }
  return Math.floor((c ** (1 / 3) % 1) * 2 ** 32) >>> 0;
});
export function sha256Hex(input) {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const H = [2, 3, 5, 7, 11, 13, 17, 19].map((p) => Math.floor((Math.sqrt(p) % 1) * 2 ** 32) >>> 0);
  const len = bytes.length;
  const padded = new Uint8Array(((len + 9 + 63) >> 6) << 6);
  padded.set(bytes);
  padded[len] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 8, Math.floor((len * 8) / 2 ** 32));
  dv.setUint32(padded.length - 4, (len * 8) >>> 0);
  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      [h, g, f, e, d, c, b, a] = [g, f, e, (d + t1) >>> 0, c, b, a, (t1 + t2) >>> 0];
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => (H[i] = (H[i] + v) >>> 0));
  }
  return H.map((v) => v.toString(16).padStart(8, '0')).join('');
}
