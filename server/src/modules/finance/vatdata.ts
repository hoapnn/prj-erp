// Dữ liệu kê khai VAT kỳ tháng (không phải tờ khai XML gửi CQT): hoá đơn bán đã phát hành (điều chỉnh giảm trừ, điều chỉnh tăng cộng)
// và hoá đơn mua trừ phần trả hàng. Người dùng xuất CSV rồi nhập vào phần mềm kê khai thuế.
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { need } from '../../platform/core';

const period = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export async function vatData(tx: Tx, ctx: Ctx, q: { period?: string }) {
  need(ctx, 'finance', 'manager');
  const p = period.safeParse(q.period ?? ctx.today.slice(0, 7));
  if (!p.success) throw new AppError('invalid', 'Kỳ phải có dạng YYYY-MM', { field: 'period' });
  const from = `${p.data}-01`;
  const output = (await tx.query(
    `SELECT i.id, i.number, i.issue_date AS date, i.kind, pa.name AS partner_name, pa.tax_code,
            CASE i.kind WHEN 'adjust_down' THEN -i.net_base ELSE i.net_base END AS net,
            CASE i.kind WHEN 'adjust_down' THEN -i.vat_base ELSE i.vat_base END AS vat
       FROM invoice i JOIN partner pa ON pa.id = i.partner_id
      WHERE i.status IN ('issued', 'partial', 'paid') AND i.kind <> 'adjust_info'
        AND i.issue_date >= $1::date AND i.issue_date < ($1::date + interval '1 month')
      ORDER BY i.issue_date, i.number`, [from])).rows;
  const input = (await tx.query(
    `SELECT b.id, b.number, b.vendor_invoice AS invoice_no, b.date, pa.name AS partner_name, pa.tax_code, b.net, b.vat
       FROM vendor_bill b JOIN partner pa ON pa.id = b.partner_id
      WHERE b.date >= $1::date AND b.date < ($1::date + interval '1 month')
     UNION ALL
     SELECT r.id, r.number, b.vendor_invoice, r.return_date, pa.name, pa.tax_code, -r.net, -r.vat
       FROM purchase_return r JOIN vendor_bill b ON b.id = r.bill_id JOIN partner pa ON pa.id = r.partner_id
      WHERE r.return_date >= $1::date AND r.return_date < ($1::date + interval '1 month')
      ORDER BY 4, 2`, [from])).rows;
  const sum = (rows: { net: string; vat: string }[], k: 'net' | 'vat') => Math.round(rows.reduce((s, r) => s + Number(r[k]) * 100, 0)) / 100;
  const outVat = sum(output, 'vat');
  const inVat = sum(input, 'vat');
  return { period: p.data, output, input, summary: { outputNet: sum(output, 'net'), outputVat: outVat, inputNet: sum(input, 'net'), inputVat: inVat, payable: Math.round((outVat - inVat) * 100) / 100 } };
}
