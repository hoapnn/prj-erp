// Thuế suất có hiệu lực theo ngày (Q14, migration 0007): danh mục chung (pháp quy) + thuế suất riêng của tenant.
// Chỉ thêm; thuế suất cũ đóng hiệu lực bằng valid_to. Thuế suất của tenant thắng danh mục chung khi cùng mã, cùng ngày (tax_rate_at).
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { audit, need } from '../../platform/core';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export async function listTaxRates(tx: Tx, ctx: Ctx, q: { kind?: string; at?: string }) {
  need(ctx, 'finance', 'viewer');
  const args: unknown[] = [];
  const conds: string[] = [];
  if (q.kind) (args.push(q.kind), conds.push(`kind = $${args.length}`));
  if (q.at) (args.push(q.at), conds.push(`valid_from <= $${args.length} AND (valid_to IS NULL OR valid_to >= $${args.length})`));
  return (await tx.query(
    `SELECT id, code, kind, name, rate::float AS rate, valid_from, valid_to, legal_ref, tenant_id IS NULL AS shared FROM tax_rate
      ${conds.length ? `WHERE ${conds.join(' AND ')}` : ''} ORDER BY code, valid_from DESC`, args)).rows;
}

export const TaxRateIn = z.object({
  code: z.string().regex(/^[A-Z0-9_]{2,20}$/, 'Mã gồm chữ hoa, số, gạch dưới (2-20 ký tự)'),
  kind: z.enum(['vat', 'sct', 'env', 'fct', 'pit', 'other']),
  name: z.string().trim().min(2).max(200),
  rate: z.number().min(0).max(100),
  validFrom: date,
  validTo: date.optional(),
  legalRef: z.string().trim().max(300).optional(),
});
export async function createTaxRate(tx: Tx, ctx: Ctx, input: z.input<typeof TaxRateIn>) {
  need(ctx, 'finance', 'admin');
  const v = TaxRateIn.parse(input);
  if (v.validTo && v.validTo < v.validFrom) throw new AppError('invalid', 'Ngày hết hiệu lực trước ngày bắt đầu', { field: 'validTo' });
  const r = (await tx.query(
    'INSERT INTO tax_rate (tenant_id, code, kind, name, rate, valid_from, valid_to, legal_ref) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, code, kind, name, rate::float AS rate, valid_from, valid_to, legal_ref',
    [ctx.tenantId, v.code, v.kind, v.name, v.rate, v.validFrom, v.validTo ?? null, v.legalRef ?? null],
  )).rows[0];
  await audit(tx, ctx, 'finance', 'tax_rate.created', `${v.code}@${v.validFrom}`, { rate: v.rate });
  return r;
}

/** Đóng hiệu lực một thuế suất của tenant (không sửa tỷ lệ; muốn đổi thì đóng và thêm dòng mới) */
export async function closeTaxRate(tx: Tx, ctx: Ctx, id: string, validTo: string) {
  need(ctx, 'finance', 'admin');
  const d = date.parse(validTo);
  const cur = (await tx.query('SELECT * FROM tax_rate WHERE id = $1 AND tenant_id IS NOT NULL', [Number(id)])).rows[0];
  if (!cur) throw new AppError('not_found', 'Thuế suất không tồn tại hoặc là danh mục chung (không sửa được)');
  if (d < cur.valid_from) throw new AppError('invalid', 'Ngày hết hiệu lực trước ngày bắt đầu', { field: 'validTo' });
  await tx.query('UPDATE tax_rate SET valid_to = $2 WHERE id = $1', [cur.id, d]);
  await audit(tx, ctx, 'finance', 'tax_rate.closed', `${cur.code}@${cur.valid_from}`, { validTo: d });
  return (await tx.query('SELECT id, code, kind, name, rate::float AS rate, valid_from, valid_to, legal_ref FROM tax_rate WHERE id = $1', [cur.id])).rows[0];
}
