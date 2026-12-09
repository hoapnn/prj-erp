// Kho và tồn kho (0015): danh mục kho, phiếu nhập/xuất/chuyển/điều chỉnh/đảo, số dư, xuất kho theo phiếu giao.
// Giá vốn bình quân di động theo (kho, hàng): hàm thuần src/platform/stock/cost.js. Phiếu chỉ thêm, sai thì lập phiếu đảo.
// Số dư (stock_balance) chỉ do trigger cộng từ sổ biến động (stock_ledger) nên luôn khớp sổ.
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { audit, checkVersion, lockRow, need, nextNumber } from '../../platform/core';
import { precision } from '../../platform/decimal.js';
import { postStockMove } from '../finance/ledger';
import { averageCost, issueValue, periodClose, receiptValue } from '../../../../src/platform/stock/cost.js';

const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const WarehouseIn = z.object({
  code: z.string().trim().min(1).max(32),
  name: z.string().trim().min(1).max(200),
  address: z.string().trim().max(300).default(''),
  branchId: uuid.nullish(),
  isDefault: z.boolean().default(false),
});
export const WarehousePatch = z.object({
  version: z.number().int(),
  name: z.string().trim().min(1).max(200).optional(),
  address: z.string().trim().max(300).optional(),
  branchId: uuid.nullish(),
  isDefault: z.boolean().optional(),
  active: z.boolean().optional(),
  stoppedReason: z.string().trim().max(300).nullish(),
});
const MoveLine = z.object({ productId: uuid, qty: z.number().refine((q) => q !== 0, 'Số lượng khác 0'), unitCost: z.number().min(0).optional() });
export const MoveIn = z.object({
  kind: z.enum(['receipt', 'issue', 'transfer', 'adjust']),
  date: date.optional(),
  warehouseId: uuid,
  toWarehouseId: uuid.nullish(),
  reason: z.string().trim().max(300).default(''),
  note: z.string().max(1000).default(''),
  lines: z.array(MoveLine).min(1).max(500),
});

const pick = <T>(x: T | undefined, cur: unknown) => (x === undefined ? cur : x);
const bad = (message: string, field?: string) => new AppError('invalid', message, field ? { field } : undefined);

// ── kho ──
export async function listWarehouses(tx: Tx, ctx: Ctx) {
  need(ctx, 'inventory', 'viewer');
  return (await tx.query('SELECT * FROM warehouse ORDER BY code')).rows;
}
export async function createWarehouse(tx: Tx, ctx: Ctx, input: z.input<typeof WarehouseIn>) {
  need(ctx, 'inventory', 'manager');
  const b = WarehouseIn.parse(input);
  const first = !(await tx.query('SELECT 1 FROM warehouse WHERE active')).rowCount;
  const isDefault = b.isDefault || first; // kho đầu tiên là kho mặc định
  if (isDefault) await tx.query('UPDATE warehouse SET is_default = false, version = version + 1, updated_at = now(), updated_by = $1 WHERE is_default', [ctx.userId]);
  const r = await tx.query('INSERT INTO warehouse (tenant_id, code, name, address, branch_id, is_default, created_by, updated_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $7) RETURNING *', [ctx.tenantId, b.code, b.name, b.address, b.branchId ?? null, isDefault, ctx.userId]);
  await audit(tx, ctx, 'inventory', 'warehouse.created', b.code);
  return r.rows[0];
}
export async function updateWarehouse(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof WarehousePatch>) {
  need(ctx, 'inventory', 'manager');
  const v = WarehousePatch.parse(input);
  const w = await lockRow<Record<string, unknown> & { version: number; code: string; id: string }>(tx, 'warehouse', id, 'Kho');
  checkVersion(w, v.version);
  const active = (v.active ?? w.active) as boolean;
  if (!active) {
    if (!(v.stoppedReason ?? (w.stopped_reason as string | null))) throw bad('Ngừng kho cần lý do', 'stoppedReason');
    if ((await tx.query('SELECT 1 FROM stock_balance WHERE warehouse_id = $1 AND qty > 0 LIMIT 1', [id])).rowCount) throw new AppError('state', 'Kho còn tồn, chuyển hết hàng đi trước khi ngừng');
  }
  const isDefault = active && ((v.isDefault ?? w.is_default) as boolean);
  if (isDefault && !w.is_default) await tx.query('UPDATE warehouse SET is_default = false, version = version + 1, updated_at = now(), updated_by = $2 WHERE is_default AND id <> $1', [id, ctx.userId]);
  const r = await tx.query(
    `UPDATE warehouse SET name = $2, address = $3, branch_id = $4, is_default = $5, active = $6, stopped_reason = $7, version = version + 1, updated_at = now(), updated_by = $8 WHERE id = $1 RETURNING *`,
    [id, pick(v.name, w.name), pick(v.address, w.address), pick(v.branchId, w.branch_id) ?? null, isDefault, active, active ? null : pick(v.stoppedReason, w.stopped_reason), ctx.userId],
  );
  await audit(tx, ctx, 'inventory', active ? 'warehouse.updated' : 'warehouse.stopped', w.code);
  return r.rows[0];
}

// ── số dư ──
async function balanceOf(tx: Tx, warehouseId: string, productId: string) {
  // khoá theo (kho, hàng) trong giao dịch: hai phiếu xuất cùng lúc không cùng đọc một số dư cũ
  await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`stock:${warehouseId}:${productId}`]);
  const r = (await tx.query('SELECT qty, value FROM stock_balance WHERE warehouse_id = $1 AND product_id = $2', [warehouseId, productId])).rows[0];
  return r ? { qty: Number(r.qty), value: Number(r.value) } : { qty: 0, value: 0 };
}

export async function listBalances(tx: Tx, ctx: Ctx, q: { warehouseId?: string; productId?: string; low?: boolean }) {
  need(ctx, 'inventory', 'viewer');
  const params: unknown[] = [];
  const where: string[] = ['b.qty > 0'];
  if (q.warehouseId) where.push(`b.warehouse_id = $${params.push(q.warehouseId)}`);
  if (q.productId) where.push(`b.product_id = $${params.push(q.productId)}`);
  const rows = (await tx.query(
    `SELECT b.warehouse_id, w.code AS warehouse_code, b.product_id, p.code AS product_code, p.name AS product_name, p.unit, b.qty, b.value, b.updated_at
       FROM stock_balance b JOIN warehouse w ON w.id = b.warehouse_id JOIN product p ON p.id = b.product_id
      WHERE ${where.join(' AND ')} ORDER BY w.code, p.code`, params)).rows;
  return rows.map((r) => ({ ...r, avg_cost: averageCost({ qty: Number(r.qty), value: Number(r.value) }) }));
}

// ── phiếu kho ──
type Posted = { id: string; number: string };
async function tenantPrec(tx: Tx, ctx: Ctx) {
  return precision((await tx.query('SELECT currency FROM tenant WHERE id = $1', [ctx.tenantId])).rows[0].currency as string);
}
const ledger = (tx: Tx, ctx: Ctx, moveId: string, lineNo: number, wh: string, product: string, qty: number, value: number) =>
  tx.query('INSERT INTO stock_ledger (tenant_id, move_id, line_no, warehouse_id, product_id, qty_delta, value_delta) VALUES ($1, $2, $3, $4, $5, $6, $7)', [ctx.tenantId, moveId, lineNo, wh, product, qty, value]);

/** Xuất `qty` theo giá bình quân; vượt tồn thì ném lỗi 409 VV025-tương đương kèm số còn */
async function takeOut(tx: Tx, wh: string, productId: string, qty: number, prec: number) {
  const bal = await balanceOf(tx, wh, productId);
  try {
    return issueValue(bal, qty, prec) as number;
  } catch (e) {
    const err = e as Error & { code?: string; have?: number };
    if (err.code !== 'insufficient') throw bad(err.message);
    const p = (await tx.query('SELECT code FROM product WHERE id = $1', [productId])).rows[0];
    throw new AppError('state', `Tồn kho không đủ (${p?.code ?? productId}): ${err.message}`, { productId, have: err.have });
  }
}

export async function postMove(tx: Tx, ctx: Ctx, input: z.input<typeof MoveIn>, ref?: { type: string; id: string }): Promise<Posted> {
  need(ctx, 'inventory', 'member');
  return postMoveInternal(tx, ctx, MoveIn.parse(input), ref);
}
async function postMoveInternal(tx: Tx, ctx: Ctx, m: z.output<typeof MoveIn>, ref?: { type: string; id: string }): Promise<Posted> {
  if (m.kind === 'adjust') need(ctx, 'inventory', 'manager');
  if (m.kind === 'adjust' && m.reason.length < 3) throw bad('Điều chỉnh tồn kho cần lý do', 'reason');
  if (m.kind === 'transfer' ? !m.toWarehouseId : m.toWarehouseId) throw bad(m.kind === 'transfer' ? 'Chuyển kho cần kho đến' : 'Chỉ phiếu chuyển kho mới có kho đến', 'toWarehouseId');
  if (m.kind !== 'adjust' && m.lines.some((l) => l.qty < 0)) throw bad('Số lượng phải lớn hơn 0', 'lines');
  for (const w of [m.warehouseId, m.toWarehouseId].filter(Boolean) as string[]) {
    if (!(await tx.query('SELECT 1 FROM warehouse WHERE id = $1', [w])).rowCount) throw bad('Kho không tồn tại', 'warehouseId');
  }
  if (m.kind === 'receipt' && m.lines.some((l) => l.unitCost === undefined)) throw bad('Phiếu nhập cần đơn giá nhập từng dòng', 'lines');
  const day = m.date || ctx.today;
  const prec = await tenantPrec(tx, ctx);
  const number = await nextNumber(tx, ctx, 'stock_move', day);
  const head = await tx.query(
    `INSERT INTO stock_move (tenant_id, number, kind, move_date, warehouse_id, to_warehouse_id, reason, note, ref_type, ref_id, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
    [ctx.tenantId, number, m.kind, day, m.warehouseId, m.toWarehouseId ?? null, m.reason, m.note, ref?.type ?? null, ref?.id ?? null, ctx.userId]);
  const id = head.rows[0].id as string;
  for (const [i, l] of m.lines.entries()) {
    const no = i + 1;
    const product = (await tx.query('SELECT id FROM product WHERE id = $1', [l.productId])).rows[0];
    if (!product) throw bad('Hàng không tồn tại', `lines.${i}.productId`);
    const abs = Math.abs(l.qty);
    let value: number;
    const inbound = m.kind === 'receipt' || (m.kind === 'adjust' && l.qty > 0);
    if (inbound) {
      if (l.unitCost !== undefined) value = receiptValue(abs, l.unitCost, prec);
      else {
        // điều chỉnh tăng không gửi giá: dùng giá bình quân hiện tại; chưa có tồn thì phải gửi giá
        const avg = averageCost(await balanceOf(tx, m.warehouseId, l.productId), 4);
        if (!avg) throw bad('Hàng chưa có tồn: cần đơn giá', `lines.${i}.unitCost`);
        value = receiptValue(abs, avg, prec);
      }
    } else value = await takeOut(tx, m.warehouseId, l.productId, abs, prec);
    await tx.query('INSERT INTO stock_move_line (tenant_id, move_id, line_no, product_id, qty, unit_cost, value) VALUES ($1, $2, $3, $4, $5, $6, $7)', [ctx.tenantId, id, no, l.productId, m.kind === 'adjust' ? l.qty : abs, abs ? Math.round((value / abs) * 10000) / 10000 : 0, value]);
    if (inbound) await ledger(tx, ctx, id, no, m.warehouseId, l.productId, abs, value);
    else {
      await ledger(tx, ctx, id, no, m.warehouseId, l.productId, -abs, -value);
      if (m.kind === 'transfer') await ledger(tx, ctx, id, no, m.toWarehouseId!, l.productId, abs, value); // chuyển kho giữ nguyên giá trị
    }
  }
  await postStockMove(tx, ctx, id);
  await audit(tx, ctx, 'inventory', `stock.${m.kind}`, number, { lines: m.lines.length });
  return { id, number };
}

export async function reverseMove(tx: Tx, ctx: Ctx, id: string, reason: string) {
  need(ctx, 'inventory', 'manager');
  if (reason.trim().length < 3) throw bad('Đảo phiếu cần lý do', 'reason');
  const o = (await tx.query('SELECT * FROM stock_move WHERE id = $1', [id])).rows[0];
  if (!o) throw new AppError('not_found', 'Phiếu kho không tồn tại');
  if (o.kind === 'reversal') throw new AppError('state', 'Phiếu đảo không đảo lại được, hãy lập phiếu mới');
  if ((await tx.query('SELECT 1 FROM stock_move WHERE reversal_of = $1', [id])).rowCount) throw new AppError('conflict', 'Phiếu đã được đảo');
  const lines = (await tx.query('SELECT * FROM stock_move_line WHERE move_id = $1 ORDER BY line_no', [id])).rows;
  const entries = (await tx.query('SELECT * FROM stock_ledger WHERE move_id = $1 ORDER BY id', [id])).rows;
  const day = ctx.today;
  const number = await nextNumber(tx, ctx, 'stock_move', day);
  const head = await tx.query(
    `INSERT INTO stock_move (tenant_id, number, kind, move_date, warehouse_id, reason, reversal_of, created_by) VALUES ($1, $2, 'reversal', $3, $4, $5, $6, $7) RETURNING id`,
    [ctx.tenantId, number, day, o.warehouse_id, `Đảo phiếu ${o.number}: ${reason.trim()}`, id, ctx.userId]);
  const rid = head.rows[0].id as string;
  for (const l of lines) await tx.query('INSERT INTO stock_move_line (tenant_id, move_id, line_no, product_id, qty, unit_cost, value) VALUES ($1, $2, $3, $4, $5, $6, $7)', [ctx.tenantId, rid, l.line_no, l.product_id, Math.abs(l.qty), l.unit_cost, l.value]);
  // đảo đúng từng dòng sổ: trả lại đúng số lượng và giá trị đã ghi, nếu hàng đã bán hết thì VV025 chặn
  for (const e of [...entries].reverse()) await ledger(tx, ctx, rid, e.line_no, e.warehouse_id, e.product_id, -Number(e.qty_delta), -Number(e.value_delta));
  await postStockMove(tx, ctx, rid);
  await audit(tx, ctx, 'inventory', 'stock.reversal', number, { of: o.number });
  return getMove(tx, ctx, rid);
}

export async function listMoves(tx: Tx, ctx: Ctx, q: { kind?: string; warehouseId?: string; productId?: string; from?: string; to?: string; limit?: number }) {
  need(ctx, 'inventory', 'viewer');
  const params: unknown[] = [];
  const where: string[] = [];
  if (q.kind) where.push(`m.kind = $${params.push(q.kind)}`);
  if (q.warehouseId) where.push(`(m.warehouse_id = $${params.push(q.warehouseId)} OR m.to_warehouse_id = $${params.length})`);
  if (q.productId) where.push(`EXISTS (SELECT 1 FROM stock_move_line l WHERE l.move_id = m.id AND l.product_id = $${params.push(q.productId)})`);
  if (q.from) where.push(`m.move_date >= $${params.push(q.from)}`);
  if (q.to) where.push(`m.move_date <= $${params.push(q.to)}`);
  const limit = Math.min(500, Math.max(1, q.limit || 100));
  return (await tx.query(
    `SELECT m.*, (SELECT count(*) FROM stock_move_line l WHERE l.move_id = m.id)::int AS line_count, (SELECT coalesce(sum(value), 0) FROM stock_move_line l WHERE l.move_id = m.id) AS total_value
       FROM stock_move m ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY m.move_date DESC, m.number DESC LIMIT ${limit}`, params)).rows;
}
export async function getMove(tx: Tx, ctx: Ctx, id: string) {
  need(ctx, 'inventory', 'viewer');
  if (!uuid.safeParse(id).success) throw new AppError('not_found', 'Phiếu kho không tồn tại');
  const m = (await tx.query('SELECT * FROM stock_move WHERE id = $1', [id])).rows[0];
  if (!m) throw new AppError('not_found', 'Phiếu kho không tồn tại');
  const lines = (await tx.query('SELECT l.*, p.code AS product_code, p.name AS product_name, p.unit FROM stock_move_line l JOIN product p ON p.id = l.product_id WHERE l.move_id = $1 ORDER BY l.line_no', [id])).rows;
  return { ...m, lines, reversedBy: (await tx.query('SELECT id, number FROM stock_move WHERE reversal_of = $1', [id])).rows[0] ?? null };
}

/** Thẻ kho: biến động và số dư luỹ kế của một hàng (có thể theo kho) */
export async function stockCard(tx: Tx, ctx: Ctx, productId: string, warehouseId?: string) {
  need(ctx, 'inventory', 'viewer');
  if (!uuid.safeParse(productId).success) throw new AppError('not_found', 'Hàng hoá không tồn tại');
  const rows = (await tx.query(
    `SELECT s.id, m.number, m.kind, m.move_date, s.warehouse_id, s.qty_delta, s.value_delta,
            sum(s.qty_delta) OVER (PARTITION BY s.warehouse_id ORDER BY s.id) AS qty_after, sum(s.value_delta) OVER (PARTITION BY s.warehouse_id ORDER BY s.id) AS value_after
       FROM stock_ledger s JOIN stock_move m ON m.id = s.move_id WHERE s.product_id = $1 ${warehouseId ? 'AND s.warehouse_id = $2' : ''} ORDER BY s.id`, warehouseId ? [productId, warehouseId] : [productId])).rows;
  return rows;
}

/**
 * Giao hàng tự xuất kho (consumer của sales.delivery.posted), khi tenant bật stock_on_delivery:
 * xuất từ kho mặc định các dòng hàng (không phải dịch vụ) của phiếu giao. Chạy lại không xuất đôi (ref duy nhất).
 */
export async function issueForDelivery(tx: Tx, ctx: Ctx, deliveryId: string) {
  const on = (await tx.query('SELECT stock_on_delivery FROM business_settings WHERE tenant_id = $1', [ctx.tenantId])).rows[0]?.stock_on_delivery;
  if (!on) return null;
  if ((await tx.query("SELECT 1 FROM stock_move WHERE ref_type = 'delivery' AND ref_id = $1 AND kind = 'issue'", [deliveryId])).rowCount) return null;
  const d = (await tx.query('SELECT id, number, date FROM delivery WHERE id = $1', [deliveryId])).rows[0];
  if (!d) throw new AppError('not_found', 'Phiếu giao không tồn tại');
  const lines = (await tx.query(
    `SELECT sol.product_id, sum(dl.qty) AS qty FROM delivery_line dl JOIN sales_order_line sol ON sol.id = dl.order_line_id JOIN product p ON p.id = sol.product_id
      WHERE dl.delivery_id = $1 AND p.kind = 'goods' GROUP BY sol.product_id ORDER BY min(sol.line_no)`, [deliveryId])).rows;
  if (!lines.length) return null;
  const wh = (await tx.query('SELECT id FROM warehouse WHERE is_default AND active')).rows[0];
  if (!wh) throw new AppError('state', 'Tenant bật xuất kho theo phiếu giao nhưng chưa có kho mặc định');
  const moved = await postMoveInternal(tx, { ...ctx, access: { ...ctx.access, inventory: 'manager' } }, MoveIn.parse({ kind: 'issue', date: d.date, warehouseId: wh.id, reason: `Xuất bán theo phiếu giao ${d.number}`, lines: lines.map((l) => ({ productId: l.product_id, qty: Number(l.qty) })) }), { type: 'delivery', id: deliveryId });
  return moved;
}

// ── chốt giá vốn bình quân kỳ (0017) ──
const monthStart = (period: string) => `${period}-01`;
const monthEnd = (period: string) => {
  const [y, m] = period.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};
const prevMonth = (period: string) => {
  const [y, m] = period.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};

export async function listPeriodCloses(tx: Tx, ctx: Ctx) {
  need(ctx, 'inventory', 'viewer');
  return (await tx.query('SELECT period, closed_at, closed_by, moves, total_delta FROM stock_period_close ORDER BY period DESC')).rows;
}

/** Chốt giá vốn kỳ: mỗi kho một phiếu 'revalue' (số lượng 0) đưa giá xuất trong kỳ về bình quân kỳ */
export async function closeCostPeriod(tx: Tx, ctx: Ctx, period: string) {
  need(ctx, 'inventory', 'manager');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw bad('Kỳ phải có dạng YYYY-MM', 'period');
  const set = (await tx.query('SELECT costing_method FROM business_settings')).rows[0];
  if (set?.costing_method !== 'periodic_avg') throw new AppError('state', 'Chỉ chốt giá vốn kỳ khi tenant dùng phương pháp bình quân cuối kỳ (periodic_avg)');
  const from = monthStart(period);
  const to = monthEnd(period);
  if (to >= ctx.today) throw new AppError('state', `Kỳ ${period} chưa kết thúc`);
  if ((await tx.query('SELECT 1 FROM stock_period_close WHERE period = $1', [period])).rowCount) throw new AppError('conflict', `Kỳ ${period} đã chốt giá vốn`);
  const first = (await tx.query("SELECT to_char(min(move_date), 'YYYY-MM') AS p FROM stock_move WHERE kind <> 'revalue'")).rows[0]?.p as string | null;
  if (first) {
    for (let p = prevMonth(period); p >= first; p = prevMonth(p)) {
      if (!(await tx.query('SELECT 1 FROM stock_period_close WHERE period = $1', [p])).rowCount) throw new AppError('state', `Chốt tuần tự: kỳ ${p} chưa chốt giá vốn`);
    }
  }
  const prec = await tenantPrec(tx, ctx);
  // gom từng dòng sổ trong kỳ, đảo phiếu thừa hưởng nhóm của dòng gốc
  const rows = (await tx.query(
    `SELECT l.warehouse_id, l.product_id, l.qty_delta, l.value_delta, m.kind, m.move_date,
            o.kind AS orig_kind, ol.qty_delta AS orig_qty
       FROM stock_ledger l JOIN stock_move m ON m.id = l.move_id
       LEFT JOIN stock_move o ON o.id = m.reversal_of
       LEFT JOIN stock_ledger ol ON ol.move_id = o.id AND ol.line_no = l.line_no AND ol.warehouse_id = l.warehouse_id AND ol.product_id = l.product_id AND ol.qty_delta = -l.qty_delta
      WHERE m.move_date <= $1 AND m.kind <> 'revalue'
     UNION ALL
     SELECT l.warehouse_id, l.product_id, l.qty_delta, l.value_delta, 'revalue', m.move_date, NULL, NULL
       FROM stock_ledger l JOIN stock_move m ON m.id = l.move_id WHERE m.move_date <= $1 AND m.kind = 'revalue'`, [to])).rows;
  type Acc = { open: { qty: number; value: number }; inQty: number; inValue: number; fixedOutQty: number; fixedOutValue: number; issueQty: number; issueProv: number };
  const acc = new Map<string, Acc & { wh: string; product: string }>();
  const own = (kind: string, q: number): 'in' | 'issue' | 'fixed' => (kind === 'issue' ? 'issue' : kind === 'adjust' ? (q < 0 ? 'issue' : 'in') : kind === 'transfer' ? (q < 0 ? 'fixed' : 'in') : 'in');
  for (const r of rows) {
    const key = `${r.warehouse_id}|${r.product_id}`;
    const a = acc.get(key) ?? { wh: r.warehouse_id as string, product: r.product_id as string, open: { qty: 0, value: 0 }, inQty: 0, inValue: 0, fixedOutQty: 0, fixedOutValue: 0, issueQty: 0, issueProv: 0 };
    acc.set(key, a);
    const q = Number(r.qty_delta);
    const v = Number(r.value_delta);
    if ((r.move_date as Date | string) && String(r.move_date instanceof Date ? r.move_date.toISOString().slice(0, 10) : r.move_date).slice(0, 10) < from) {
      a.open.qty += q;
      a.open.value += v;
      continue;
    }
    const kind = r.kind === 'reversal' ? (r.orig_kind as string) : (r.kind as string);
    const cls = own(kind, r.kind === 'reversal' ? Number(r.orig_qty ?? -q) : q);
    if (cls === 'in') { a.inQty += q; a.inValue += v; }
    else if (cls === 'fixed') { a.fixedOutQty -= q; a.fixedOutValue -= v; }
    else { a.issueQty -= q; a.issueProv -= v; }
  }
  const byWh = new Map<string, { product: string; delta: number }[]>();
  for (const a of acc.values()) {
    if (a.issueQty === 0 && a.issueProv === 0) continue;
    let r;
    try {
      r = periodClose(a, prec) as { delta: number };
    } catch (e) {
      const p = (await tx.query('SELECT code FROM product WHERE id = $1', [a.product])).rows[0];
      throw new AppError('state', `Hàng ${p?.code ?? a.product}: ${(e as Error).message}`);
    }
    if (r.delta === 0) continue;
    byWh.set(a.wh, [...(byWh.get(a.wh) ?? []), { product: a.product, delta: r.delta }]);
  }
  let total = 0;
  const created: Posted[] = [];
  for (const [wh, items] of [...byWh].sort(([x], [y]) => x.localeCompare(y))) {
    const number = await nextNumber(tx, ctx, 'stock_move', to);
    const id = (await tx.query(
      `INSERT INTO stock_move (tenant_id, number, kind, move_date, warehouse_id, reason, created_by) VALUES ($1, $2, 'revalue', $3, $4, $5, $6) RETURNING id`,
      [ctx.tenantId, number, to, wh, `Chốt giá vốn bình quân kỳ ${period}`, ctx.userId])).rows[0].id as string;
    for (const [i, it] of items.entries()) {
      await balanceOf(tx, wh, it.product);
      const no = i + 1;
      await tx.query('INSERT INTO stock_move_line (tenant_id, move_id, line_no, product_id, qty, unit_cost, value, value_sign) VALUES ($1, $2, $3, $4, 0, 0, $5, $6)', [ctx.tenantId, id, no, it.product, Math.abs(it.delta), it.delta > 0 ? -1 : 1]);
      await ledger(tx, ctx, id, no, wh, it.product, 0, -it.delta);
      total += it.delta;
    }
    await postStockMove(tx, ctx, id);
    created.push({ id, number });
  }
  await tx.query('INSERT INTO stock_period_close (tenant_id, period, closed_by, moves, total_delta) VALUES ($1, $2, $3, $4, $5)', [ctx.tenantId, period, ctx.userId, created.length, total]);
  await audit(tx, ctx, 'inventory', 'stock.period-close', period, { moves: created.length, totalDelta: total });
  return { period, moves: created, totalDelta: total };
}

/** Phiếu kho do chứng từ khác sinh ra (nhận hàng mua): quyền kiểm ở chứng từ gốc, không cần vai trò kho */
export const postMoveSystem = (tx: Tx, ctx: Ctx, input: z.input<typeof MoveIn>, ref: { type: string; id: string }): Promise<Posted> => postMoveInternal(tx, ctx, MoveIn.parse(input), ref);
