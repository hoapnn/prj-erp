// Dữ liệu kê khai xuất CSV (hàm thuần, có test). Bảng lương: src/modules/hr/data/declare.js.
const q = (c) => `"${String(c ?? '').replace(/"/g, '""')}"`;
/** Dòng → text CSV có BOM (Excel đọc đúng tiếng Việt) */
export const toCsv = (rows) => `﻿${rows.map((l) => l.map(q).join(',')).join('\r\n')}`;

/** Kê khai VAT của một tháng từ dữ liệu server (/finance/vat-data): bảng bán ra, bảng mua vào, tổng hợp */
export function vatRows(data) {
  const out = [['BÁN RA', 'Số hoá đơn', 'Ngày', 'Khách hàng', 'MST', 'Doanh thu chưa thuế', 'Thuế GTGT']];
  for (const r of data.output) out.push(['', r.number, String(r.date).slice(0, 10), r.partner_name, r.tax_code || '', Number(r.net), Number(r.vat)]);
  out.push(['', '', '', '', 'Tổng bán ra', data.summary.outputNet, data.summary.outputVat], []);
  out.push(['MUA VÀO', 'Số hoá đơn NCC', 'Ngày', 'Nhà cung cấp', 'MST', 'Giá trị chưa thuế', 'Thuế GTGT được khấu trừ']);
  for (const r of data.input) out.push(['', r.invoice_no, String(r.date).slice(0, 10), r.partner_name, r.tax_code || '', Number(r.net), Number(r.vat)]);
  out.push(['', '', '', '', 'Tổng mua vào', data.summary.inputNet, data.summary.inputVat], []);
  out.push(['Thuế GTGT phải nộp (âm: còn được khấu trừ)', '', '', '', '', '', data.summary.payable]);
  return out;
}
