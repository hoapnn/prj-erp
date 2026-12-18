// Lệnh sản xuất hoàn thành → sổ cái (0035). Lệnh là bản ghi của phân hệ Sản xuất (m_production_orders); kế toán ghi sổ bằng tay, mỗi lệnh một lần.
// Giá thành chuẩn và chênh lệch lấy từ cùng hàm thuần với giao diện (src/modules/production/logic.js) nên số trên màn hình Sản xuất và số trên sổ cái là một.
import { createHash } from 'node:crypto';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { audit, need } from '../../platform/core';
import { mul, precision, round, toNumber } from '../../platform/decimal.js';
import { productionOrderLines, reverseLines } from '../../../../src/platform/accounting/posting.js';
import { orderVariance, standardCost } from '../../../../src/modules/production/logic.js';
import { insertEntry } from './ledger';

type Row = Record<string, unknown> & { id: string };
const SOURCE = 'production_order';

/** Mã bản ghi (chuỗi tự do của giao diện) → uuid ổn định để làm source_id của bút toán; cùng lệnh luôn ra cùng uuid */
export const sourceKey = (tenantId: string, orderId: string) => {
  const h = createHash('sha1').update(`${SOURCE}:${tenantId}:${orderId}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

const all = async (tx: Tx, table: string): Promise<Row[]> =>
  (await tx.query(`SELECT id, data FROM ${table} WHERE archived_at IS NULL`)).rows.map((r) => ({ id: r.id as string, ...(r.data as object) }));

async function entryOf(tx: Tx, tenantId: string, orderId: string) {
  return (await tx.query("SELECT id, number, date::text AS date, memo FROM journal_entry WHERE source_type = $1 AND source_id = $2 AND kind = 'auto'", [SOURCE, sourceKey(tenantId, orderId)])).rows[0] ?? null;
}

/** Bút toán của lệnh (nếu đã ghi sổ) kèm các dòng; null nếu chưa ghi sổ */
export async function productionOrderEntry(tx: Tx, ctx: Ctx, orderId: string) {
  need(ctx, 'finance', 'viewer');
  const e = await entryOf(tx, ctx.tenantId, orderId);
  if (!e) return null;
  const lines = (await tx.query('SELECT account_code AS account, debit::float AS debit, credit::float AS credit FROM journal_line WHERE entry_id = $1 ORDER BY line_no', [e.id])).rows;
  const reversed = !!(await tx.query('SELECT 1 FROM journal_entry WHERE reversal_of = $1', [e.id])).rowCount;
  return { ...e, lines, reversed };
}

/**
 * Ghi sổ lệnh hoàn thành: cần quyền kế toán (manager), lệnh phải ở trạng thái done và có số lượng đạt; mỗi lệnh một bút toán
 * (đã ghi thì 409; bút toán đã đảo thì lệnh không ghi lại được, giống hoá đơn đã huỷ). Chi phí chế biến = phút máy thực tế × đơn giá trung tâm (lấy từ orderVariance).
 */
export async function postProductionOrder(tx: Tx, ctx: Ctx, orderId: string) {
  need(ctx, 'finance', 'manager');
  const o = (await tx.query('SELECT id, data FROM m_production_orders WHERE id = $1 AND archived_at IS NULL FOR UPDATE', [orderId])).rows[0];
  if (!o) throw new AppError('not_found', 'Không có lệnh sản xuất này');
  const order = { id: o.id as string, ...(o.data as object) } as unknown as Record<string, unknown> & { status?: string; good?: number; item: string; number?: string; doneOn?: string };
  if (order.status !== 'done') throw new AppError('state', 'Chỉ ghi sổ lệnh đã hoàn thành');
  const good = Number(order.good) || 0;
  if (good <= 0) throw new AppError('state', 'Lệnh chưa có số lượng đạt để nhập kho');
  const prev = await entryOf(tx, ctx.tenantId, orderId);
  if (prev) throw new AppError('conflict', `Lệnh đã ghi sổ (${prev.number})`);

  const ref = { items: await all(tx, 'm_production_items'), boms: await all(tx, 'm_production_boms'), routings: await all(tx, 'm_production_routings'), workCenters: await all(tx, 'm_production_work_centers') };
  const v = orderVariance({ order, ...ref });
  const std = standardCost(ref, order.item).total * good;
  if (!(std > 0)) throw new AppError('invalid', 'Mặt hàng chưa có giá thành chuẩn (BOM, định mức): không ghi sổ được');

  const r = (await tx.query('SELECT t.currency, gl_accounts_map() AS acc FROM tenant t JOIN business_settings s ON s.tenant_id = t.id')).rows[0];
  const prec = precision(r.currency as string);
  const minor = (x: number) => toNumber(round(mul(x, 10 ** prec), 0));
  const acc = r.acc as Record<string, string>;
  const posted = productionOrderLines({
    materialBase: minor(v.actualMaterial), conversionBase: minor(v.actualLabour), finishedBase: minor(std),
  }, { rawMaterial: acc.raw_material, wip: acc.wip, finishedGoods: acc.finished_goods, cogs: acc.cogs, stockOffset: acc.stock_offset });
  const date = order.doneOn || ctx.today;
  const entry = await insertEntry(tx, ctx, {
    date, kind: 'auto', sourceType: SOURCE, sourceId: sourceKey(ctx.tenantId, orderId), memo: `Hoàn thành lệnh sản xuất ${order.number ?? orderId}`, lines: posted,
  });
  await audit(tx, ctx, 'finance', 'production.posted', String(order.number ?? orderId), { entry: entry.number, std, actual: v.actual });
  return productionOrderEntry(tx, ctx, orderId);
}

/** Đảo bút toán của lệnh (sửa sai): sinh bút toán đảo ngày hôm nay. Mỗi lệnh chỉ ghi sổ một lần, nên sau khi đảo lệnh không ghi lại được */
export async function reverseProductionOrder(tx: Tx, ctx: Ctx, orderId: string) {
  need(ctx, 'finance', 'manager');
  const e = await entryOf(tx, ctx.tenantId, orderId);
  if (!e) throw new AppError('state', 'Lệnh chưa ghi sổ');
  if ((await tx.query('SELECT 1 FROM journal_entry WHERE reversal_of = $1', [e.id])).rowCount) throw new AppError('state', 'Bút toán đã được đảo');
  const lines = (await tx.query('SELECT account_code AS account, debit::float AS debit, credit::float AS credit FROM journal_line WHERE entry_id = $1 ORDER BY line_no', [e.id])).rows;
  const rev = await insertEntry(tx, ctx, {
    date: ctx.today, kind: 'reversal', sourceType: SOURCE, sourceId: sourceKey(ctx.tenantId, orderId), reversalOf: e.id, memo: `Đảo ${e.number}`, lines: reverseLines(lines),
  });
  await audit(tx, ctx, 'finance', 'production.reversed', e.number, { entry: rev.number });
  return productionOrderEntry(tx, ctx, orderId);
}
