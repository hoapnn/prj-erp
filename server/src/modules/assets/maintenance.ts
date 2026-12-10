// Bảo trì tài sản (0027): lịch → đang làm → xong / huỷ. Xong có chi phí thì ghi sổ (Nợ 6427 + 1331 / Có 331, 112, 111) và có thể hẹn lần sau.
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { audit, checkVersion, lockRow, need, nextNumber } from '../../platform/core';
import { postAssetMaintenance } from '../finance/ledger';

const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const bad = (message: string, field?: string) => new AppError('invalid', message, field ? { field } : undefined);

export const MaintIn = z.object({
  assetId: uuid,
  type: z.enum(['preventive', 'repair', 'warranty', 'inspection']),
  date,
  partnerId: uuid.optional(),
  note: z.string().max(1000).default(''),
});
export const CompleteIn = z.object({
  version: z.number().int().optional(),
  date: date.optional(),
  cost: z.number().min(0).default(0),
  vat: z.number().min(0).default(0),
  source: z.enum(['payable', 'bank', 'cash']).optional(),
  partnerId: uuid.optional(),
  note: z.string().max(1000).default(''),
  /** Hẹn lần sau: sửa chữa và bảo hành thì lần sau là kiểm tra, định kỳ và kiểm tra giữ nguyên loại */
  next: date.optional(),
});

export async function scheduleMaintenance(tx: Tx, ctx: Ctx, input: z.input<typeof MaintIn>) {
  need(ctx, 'assets', 'member');
  const v = MaintIn.parse(input);
  const a = (await tx.query('SELECT code, status FROM fixed_asset WHERE id = $1', [v.assetId])).rows[0];
  if (!a) throw new AppError('not_found', 'Tài sản không tồn tại');
  if (a.status !== 'active') throw new AppError('state', 'Tài sản đã thanh lý, không lập lịch bảo trì');
  if (v.partnerId && !(await tx.query('SELECT 1 FROM partner WHERE id = $1', [v.partnerId])).rowCount) throw bad('Nhà cung cấp không tồn tại', 'partnerId');
  const number = await nextNumber(tx, ctx, 'asset_maintenance', v.date);
  const id = (await tx.query(
    `INSERT INTO asset_maintenance (tenant_id, number, asset_id, type, date, partner_id, note, created_by, updated_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8) RETURNING id`,
    [ctx.tenantId, number, v.assetId, v.type, v.date, v.partnerId ?? null, v.note, ctx.userId])).rows[0].id as string;
  await audit(tx, ctx, 'assets', 'maintenance.scheduled', number, { asset: a.code, type: v.type });
  return getMaintenance(tx, ctx, id);
}

const SELECT = `SELECT m.*, a.code AS asset_code, a.name AS asset_name, p.name AS partner_name FROM asset_maintenance m
  JOIN fixed_asset a ON a.id = m.asset_id LEFT JOIN partner p ON p.id = m.partner_id`;

export async function getMaintenance(tx: Tx, ctx: Ctx, id: string) {
  need(ctx, 'assets', 'viewer');
  if (!uuid.safeParse(id).success) throw new AppError('not_found', 'Phiếu bảo trì không tồn tại');
  const r = (await tx.query(`${SELECT} WHERE m.id = $1`, [id])).rows[0];
  if (!r) throw new AppError('not_found', 'Phiếu bảo trì không tồn tại');
  return r;
}

/** dueDays: chỉ phiếu chưa xong có hạn trong N ngày tới (kể cả quá hạn) — dùng để nhắc */
export async function listMaintenance(tx: Tx, ctx: Ctx, q: { status?: string; assetId?: string; dueDays?: number }) {
  need(ctx, 'assets', 'viewer');
  const where: string[] = [];
  const params: unknown[] = [];
  if (q.status) where.push(`m.status = $${params.push(q.status)}`);
  if (q.assetId && uuid.safeParse(q.assetId).success) where.push(`m.asset_id = $${params.push(q.assetId)}`);
  if (q.dueDays !== undefined && Number.isFinite(q.dueDays)) {
    where.push(`m.status IN ('scheduled', 'in_progress') AND m.date <= ($${params.push(ctx.today)}::date + $${params.push(Math.max(0, Math.floor(q.dueDays)))}::int)`);
  }
  const rows = (await tx.query(`${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY m.date, m.number LIMIT 500`, params)).rows;
  return rows.map((r) => ({ ...r, overdue: ['scheduled', 'in_progress'].includes(r.status) && String(r.date).slice(0, 10) < ctx.today }));
}

async function move(tx: Tx, ctx: Ctx, id: string, version: number | undefined, from: string[], to: string, label: string) {
  need(ctx, 'assets', 'member');
  const m = await lockRow<{ version: number; status: string; number: string }>(tx, 'asset_maintenance', id, 'Phiếu bảo trì');
  checkVersion(m, version);
  if (!from.includes(m.status)) throw new AppError('state', `Phiếu bảo trì ở trạng thái ${m.status}, không ${label}`);
  await tx.query('UPDATE asset_maintenance SET status = $2, version = version + 1, updated_at = now(), updated_by = $3 WHERE id = $1', [id, to, ctx.userId]);
  await audit(tx, ctx, 'assets', `maintenance.${to}`, m.number);
  return getMaintenance(tx, ctx, id);
}
export const startMaintenance = (tx: Tx, ctx: Ctx, id: string, version?: number) => move(tx, ctx, id, version, ['scheduled'], 'in_progress', 'bắt đầu');
export const cancelMaintenance = (tx: Tx, ctx: Ctx, id: string, version?: number) => move(tx, ctx, id, version, ['scheduled', 'in_progress'], 'cancelled', 'huỷ');

export async function completeMaintenance(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof CompleteIn>) {
  need(ctx, 'assets', 'manager');
  const v = CompleteIn.parse(input);
  const m = await lockRow<{ version: number; status: string; number: string; asset_id: string; type: string; partner_id: string | null; note: string; date: string }>(tx, 'asset_maintenance', id, 'Phiếu bảo trì');
  checkVersion(m, v.version);
  if (!['scheduled', 'in_progress'].includes(m.status)) throw new AppError('state', 'Phiếu bảo trì đã đóng');
  const day = v.date || ctx.today;
  const partnerId = v.partnerId ?? m.partner_id ?? undefined;
  if (v.cost > 0 && !v.source) throw bad('Có chi phí thì phải chọn cách thanh toán', 'source');
  if (v.cost > 0 && v.source === 'payable' && !partnerId) throw bad('Ghi nợ nhà cung cấp cần chọn nhà cung cấp', 'partnerId');
  if (v.next && v.next <= day) throw bad('Ngày hẹn lần sau phải sau ngày hoàn thành', 'next');
  if (partnerId && !(await tx.query('SELECT 1 FROM partner WHERE id = $1', [partnerId])).rowCount) throw bad('Nhà cung cấp không tồn tại', 'partnerId');
  await tx.query(
    `UPDATE asset_maintenance SET status = 'done', done_on = $2, cost = $3, vat = $4, source = $5, partner_id = $6, note = $7, next_date = $8, version = version + 1, updated_at = now(), updated_by = $9 WHERE id = $1`,
    [id, day, v.cost, v.cost > 0 ? v.vat : 0, v.cost > 0 ? v.source : null, partnerId ?? null, [m.note, v.note.trim()].filter(Boolean).join(' · '), v.next ?? null, ctx.userId]);
  if (v.cost > 0) await postAssetMaintenance(tx, ctx, id);
  if (v.next) {
    const type = m.type === 'repair' || m.type === 'warranty' ? 'inspection' : m.type;
    const number = await nextNumber(tx, ctx, 'asset_maintenance', v.next);
    await tx.query(
      `INSERT INTO asset_maintenance (tenant_id, number, asset_id, type, date, partner_id, note, created_by, updated_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)`,
      [ctx.tenantId, number, m.asset_id, type, v.next, partnerId ?? null, m.type === 'preventive' ? m.note : '', ctx.userId]);
  }
  await audit(tx, ctx, 'assets', 'maintenance.done', m.number, { cost: v.cost });
  return getMaintenance(tx, ctx, id);
}
