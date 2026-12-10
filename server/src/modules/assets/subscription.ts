// Thuê bao tài sản (0030), phương án A: mỗi kỳ trả tiền = một công cụ dụng cụ (Nợ 242 + 1331 / Có 331, 112, 111), phân bổ hàng tháng vào 6423.
// Gia hạn tạo kỳ mới (công cụ mới, ghi sổ mới); huỷ chỉ dừng gia hạn, phần đã trả vẫn phân bổ hết kỳ.
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { audit, checkVersion, lockRow, need, nextNumber } from '../../platform/core';
import { firstPeriod, nextTermStart, termEnd } from '../../../../src/platform/assets/subscription.js';
import { acquire, createAsset } from './service';

const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const bad = (message: string, field?: string) => new AppError('invalid', message, field ? { field } : undefined);

export const SubIn = z.object({
  name: z.string().trim().min(1).max(200),
  partnerId: uuid.optional(),
  termMonths: z.number().int().min(1).max(60),
  price: z.number().positive(),
  vat: z.number().min(0).default(0),
  source: z.enum(['payable', 'bank', 'cash']),
  startDate: date.optional(),
  autoRenew: z.boolean().default(true),
  note: z.string().max(1000).default(''),
});
export const RenewIn = z.object({ version: z.number().int(), price: z.number().positive().optional(), vat: z.number().min(0).optional(), date: date.optional() });
export const CancelIn = z.object({ version: z.number().int(), date: date.optional() });

/** Nhóm công cụ dụng cụ dùng chung cho thuê bao: tạo khi cần lần đầu */
async function category(tx: Tx, ctx: Ctx) {
  const c = (await tx.query("SELECT id FROM asset_category WHERE code = 'SUB'")).rows[0];
  if (c) return c.id as string;
  if (!(await tx.query("SELECT 1 FROM gl_account WHERE code = '242' AND active")).rowCount) throw bad('Tenant chưa có tài khoản 242 (chi phí trả trước)');
  return (await tx.query(
    "INSERT INTO asset_category (tenant_id, code, name, kind, asset_account, default_months, created_by, updated_by) VALUES ($1, 'SUB', 'Thuê bao, dịch vụ trả trước', 'tool', '242', 12, $2, $2) RETURNING id",
    [ctx.tenantId, ctx.userId])).rows[0].id as string;
}

/** Một kỳ: tạo công cụ, ghi nhận mua (Dr 242), lưu kỳ. Bắt đầu phân bổ từ tháng sau ngày mua, không sớm hơn kỳ đã chạy. */
async function buyTerm(tx: Tx, ctx: Ctx, sub: Record<string, any>, termNo: number, start: string, end: string, price: number, vat: number, day: string) {
  const last = (await tx.query('SELECT max(period) AS p FROM asset_run')).rows[0].p as string | null;
  const asset = await createAsset(tx, ctx, {
    code: `${sub.number}-K${termNo}`, name: `${sub.name} (kỳ ${termNo}: ${start} đến ${end})`, categoryId: await category(tx, ctx),
    cost: price, residual: 0, acquiredOn: day, startPeriod: firstPeriod(day, last), months: sub.term_months, serial: '', note: sub.number,
  });
  await acquire(tx, ctx, asset.id, { source: sub.source, partnerId: sub.partner_id ?? undefined, vat, date: day, version: asset.version });
  await tx.query(
    'INSERT INTO asset_subscription_term (tenant_id, subscription_id, term_no, asset_id, start_date, end_date, price, vat, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)',
    [ctx.tenantId, sub.id, termNo, asset.id, start, end, price, vat, ctx.userId]);
}

export async function createSubscription(tx: Tx, ctx: Ctx, input: z.input<typeof SubIn>) {
  need(ctx, 'assets', 'manager');
  const v = SubIn.parse(input);
  if (v.source === 'payable' && !v.partnerId) throw bad('Mua chịu cần chọn nhà cung cấp', 'partnerId');
  if (v.partnerId && !(await tx.query('SELECT 1 FROM partner WHERE id = $1', [v.partnerId])).rowCount) throw bad('Nhà cung cấp không tồn tại', 'partnerId');
  const start = v.startDate ?? ctx.today;
  const end = termEnd(start, v.termMonths);
  const number = await nextNumber(tx, ctx, 'asset_subscription', start);
  const sub = (await tx.query(
    `INSERT INTO asset_subscription (tenant_id, number, name, partner_id, term_months, price, vat, source, auto_renew, term_start, term_end, note, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $13) RETURNING *`,
    [ctx.tenantId, number, v.name, v.partnerId ?? null, v.termMonths, v.price, v.vat, v.source, v.autoRenew, start, end, v.note, ctx.userId])).rows[0];
  await buyTerm(tx, ctx, sub, 1, start, end, v.price, v.vat, start > ctx.today ? ctx.today : start);
  await audit(tx, ctx, 'assets', 'subscription.created', number, { price: v.price, months: v.termMonths });
  return getSubscription(tx, ctx, sub.id);
}

const SELECT = `SELECT s.*, p.name AS partner_name FROM asset_subscription s LEFT JOIN partner p ON p.id = s.partner_id`;
export async function getSubscription(tx: Tx, ctx: Ctx, id: string) {
  need(ctx, 'assets', 'viewer');
  if (!uuid.safeParse(id).success) throw new AppError('not_found', 'Thuê bao không tồn tại');
  const s = (await tx.query(`${SELECT} WHERE s.id = $1`, [id])).rows[0];
  if (!s) throw new AppError('not_found', 'Thuê bao không tồn tại');
  const terms = (await tx.query(
    `SELECT t.term_no, t.start_date, t.end_date, t.price, t.vat, a.id AS asset_id, a.code AS asset_code,
            coalesce((SELECT sum(l.amount) FROM asset_run_line l WHERE l.asset_id = a.id), 0) AS amortised
       FROM asset_subscription_term t JOIN fixed_asset a ON a.id = t.asset_id WHERE t.subscription_id = $1 ORDER BY t.term_no`, [id])).rows;
  return { ...s, terms };
}
/** dueDays: chỉ thuê bao đang chạy có kỳ hiện tại hết hạn trong N ngày tới (kể cả đã quá hạn) */
export async function listSubscriptions(tx: Tx, ctx: Ctx, q: { status?: string; dueDays?: number }) {
  need(ctx, 'assets', 'viewer');
  const where: string[] = [];
  const params: unknown[] = [];
  if (q.status) where.push(`s.status = $${params.push(q.status)}`);
  if (q.dueDays !== undefined) {
    where.push(`s.status = 'active'`);
    where.push(`s.term_end <= ($${params.push(ctx.today)}::date + $${params.push(q.dueDays)}::int)`);
  }
  return (await tx.query(`${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY s.term_end, s.number`, params)).rows;
}

/** Gia hạn: kỳ mới nối tiếp kỳ hiện tại, ghi sổ lần mua mới. Giá đổi được ở lần gia hạn. */
export async function renewSubscription(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof RenewIn>) {
  need(ctx, 'assets', 'manager');
  const v = RenewIn.parse(input);
  const s = await lockRow<Record<string, any> & { version: number }>(tx, 'asset_subscription', id, 'Thuê bao');
  checkVersion(s, v.version);
  if (s.status !== 'active') throw new AppError('state', 'Thuê bao đã huỷ');
  const start = nextTermStart(String(s.term_end).slice(0, 10));
  const end = termEnd(start, s.term_months);
  const price = v.price ?? Number(s.price);
  const vat = v.vat ?? Number(s.vat);
  const no = s.term_count + 1;
  const day = v.date ?? (start > ctx.today ? ctx.today : start);
  await buyTerm(tx, ctx, s, no, start, end, price, vat, day);
  await tx.query('UPDATE asset_subscription SET term_start = $2, term_end = $3, term_count = $4, price = $5, vat = $6, version = version + 1, updated_at = now(), updated_by = $7 WHERE id = $1', [id, start, end, no, price, vat, ctx.userId]);
  await audit(tx, ctx, 'assets', 'subscription.renewed', s.number, { term: no, price });
  return getSubscription(tx, ctx, id);
}

/** Gia hạn tự động mọi thuê bao có bật auto-renew và kỳ đã hết hạn tới hôm nay */
export async function renewDue(tx: Tx, ctx: Ctx) {
  need(ctx, 'assets', 'manager');
  const due = (await tx.query("SELECT id, version FROM asset_subscription WHERE status = 'active' AND auto_renew AND term_end < $1 ORDER BY term_end", [ctx.today])).rows;
  const renewed: string[] = [];
  for (const d of due) {
    await renewSubscription(tx, ctx, d.id, { version: d.version });
    renewed.push(d.id);
  }
  return { renewed: renewed.length };
}

/** Huỷ: dừng gia hạn. Phần đã trả vẫn phân bổ hết kỳ (không hoàn tiền trên sổ). */
export async function cancelSubscription(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof CancelIn>) {
  need(ctx, 'assets', 'manager');
  const v = CancelIn.parse(input);
  const s = await lockRow<Record<string, any> & { version: number }>(tx, 'asset_subscription', id, 'Thuê bao');
  checkVersion(s, v.version);
  if (s.status !== 'active') throw new AppError('state', 'Thuê bao đã huỷ');
  await tx.query("UPDATE asset_subscription SET status = 'cancelled', auto_renew = false, cancelled_on = $2, version = version + 1, updated_at = now(), updated_by = $3 WHERE id = $1", [id, v.date ?? ctx.today, ctx.userId]);
  await audit(tx, ctx, 'assets', 'subscription.cancelled', s.number);
  return getSubscription(tx, ctx, id);
}
