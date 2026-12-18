// Trả hàng bán (0025): phiếu trả gắn hoá đơn đã phát hành → nhận hàng nhập lại kho → ghi có bằng hoá đơn điều chỉnh giảm.
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { audit, checkVersion, emit, lockRow, need, nextNumber } from '../../platform/core';
import { postMoveSystem } from '../inventory/stock';
import { createSuccessor } from '../finance/einvoice';

const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const bad = (message: string, field?: string) => new AppError('invalid', message, field ? { field } : undefined);

export const ReturnIn = z.object({
  invoiceId: uuid,
  warehouseId: uuid.optional(),
  date: date.optional(),
  reason: z.string().trim().min(3),
  lines: z.array(z.object({ invoiceLineId: uuid, qty: z.number().positive() })).min(1).max(200),
});

/** Số đã trả trước đó của từng dòng hoá đơn (phiếu chưa huỷ) */
async function returnedQty(tx: Tx, invoiceId: string) {
  const rows = (await tx.query(
    `SELECT l.invoice_line_id, sum(l.qty) AS qty FROM sales_return_line l JOIN sales_return r ON r.id = l.return_id
      WHERE r.invoice_id = $1 AND r.status <> 'cancelled' GROUP BY l.invoice_line_id`, [invoiceId])).rows;
  return new Map<string, number>(rows.map((r) => [r.invoice_line_id as string, Number(r.qty)]));
}

export async function createReturn(tx: Tx, ctx: Ctx, input: z.input<typeof ReturnIn>) {
  need(ctx, 'sales', 'member');
  const v = ReturnIn.parse(input);
  const inv = (await tx.query('SELECT id, number, status, kind, partner_id FROM invoice WHERE id = $1', [v.invoiceId])).rows[0];
  if (!inv) throw new AppError('not_found', 'Hoá đơn không tồn tại');
  if (!['issued', 'partial', 'paid'].includes(inv.status) || !['original', 'replace'].includes(inv.kind)) throw new AppError('state', 'Chỉ trả hàng theo hoá đơn bán đã phát hành');
  const lines = (await tx.query('SELECT l.id, l.line_no, l.product_id, l.qty, l.name FROM invoice_line l WHERE l.invoice_id = $1', [v.invoiceId])).rows;
  const done = await returnedQty(tx, v.invoiceId);
  const seen = new Set<string>();
  for (const x of v.lines) {
    const l = lines.find((y) => y.id === x.invoiceLineId);
    if (!l) throw bad('Dòng không thuộc hoá đơn', 'lines');
    if (seen.has(x.invoiceLineId)) throw bad('Dòng bị lặp trong phiếu trả', 'lines');
    seen.add(x.invoiceLineId);
    const left = Number(l.qty) - (done.get(l.id) ?? 0);
    if (x.qty > left + 1e-9) throw new AppError('state', `Trả quá số đã bán: dòng ${l.line_no} (${l.name}) còn ${left}, trả ${x.qty}`, { line: l.line_no, open: left });
  }
  const day = v.date || ctx.today;
  const number = await nextNumber(tx, ctx, 'sales_return', day);
  const id = (await tx.query(
    `INSERT INTO sales_return (tenant_id, number, invoice_id, partner_id, warehouse_id, return_date, reason, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8) RETURNING id`,
    [ctx.tenantId, number, v.invoiceId, inv.partner_id, v.warehouseId ?? null, day, v.reason, ctx.userId])).rows[0].id as string;
  for (const [i, x] of v.lines.entries()) {
    const l = lines.find((y) => y.id === x.invoiceLineId)!;
    await tx.query('INSERT INTO sales_return_line (tenant_id, return_id, line_no, invoice_line_id, product_id, qty) VALUES ($1, $2, $3, $4, $5, $6)', [ctx.tenantId, id, i + 1, x.invoiceLineId, l.product_id, x.qty]);
  }
  await audit(tx, ctx, 'sales', 'return.created', number, { invoice: inv.number });
  return getReturn(tx, ctx, id);
}

const SELECT = `SELECT r.*, i.number AS invoice_number, p.name AS partner_name, ci.number AS credit_number, w.name AS warehouse_name
  FROM sales_return r JOIN invoice i ON i.id = r.invoice_id JOIN partner p ON p.id = r.partner_id
  LEFT JOIN invoice ci ON ci.id = r.credit_invoice_id LEFT JOIN warehouse w ON w.id = r.warehouse_id`;

export async function getReturn(tx: Tx, ctx: Ctx, id: string) {
  need(ctx, 'sales', 'viewer');
  if (!uuid.safeParse(id).success) throw new AppError('not_found', 'Phiếu trả hàng không tồn tại');
  const r = (await tx.query(`${SELECT} WHERE r.id = $1`, [id])).rows[0];
  if (!r) throw new AppError('not_found', 'Phiếu trả hàng không tồn tại');
  const lines = (await tx.query(
    `SELECT l.line_no, l.invoice_line_id, l.product_id, l.qty, il.name, il.unit, il.unit_price, il.vat_code
       FROM sales_return_line l JOIN invoice_line il ON il.id = l.invoice_line_id WHERE l.return_id = $1 ORDER BY l.line_no`, [id])).rows;
  return { ...r, lines };
}

export async function listReturns(tx: Tx, ctx: Ctx, q: { status?: string; invoiceId?: string }) {
  need(ctx, 'sales', 'viewer');
  const where: string[] = [];
  const params: unknown[] = [];
  if (q.status) where.push(`r.status = $${params.push(q.status)}`);
  if (q.invoiceId) where.push(`r.invoice_id = $${params.push(q.invoiceId)}`);
  return (await tx.query(`${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY r.return_date DESC, r.number DESC LIMIT 200`, params)).rows;
}

/** Giá vốn trả lại = giá xuất gần nhất của mặt hàng; chưa từng xuất thì lấy bình quân tồn hiện có */
async function returnCost(tx: Tx, productId: string): Promise<number> {
  const last = (await tx.query(
    `SELECT l.unit_cost FROM stock_move_line l JOIN stock_move m ON m.id = l.move_id
      WHERE l.product_id = $1 AND m.kind = 'issue' AND l.qty <> 0 ORDER BY m.move_date DESC, m.created_at DESC LIMIT 1`, [productId])).rows[0];
  if (last && Number(last.unit_cost) > 0) return Number(last.unit_cost);
  const bal = (await tx.query('SELECT sum(qty) AS q, sum(value) AS v FROM stock_balance WHERE product_id = $1', [productId])).rows[0];
  if (bal && Number(bal.q) > 0) return Number(bal.v) / Number(bal.q);
  throw new AppError('state', 'Hàng chưa từng xuất kho và chưa có tồn: chưa biết giá vốn để nhập lại');
}

/** Nhận hàng trả: dòng hàng hoá nhập lại kho; dòng dịch vụ chỉ ghi nhận. Bật hạch toán kho thì Nợ 156 / Có 632. */
export async function receive(tx: Tx, ctx: Ctx, id: string, input: { warehouseId?: string; version?: number }) {
  need(ctx, 'sales', 'member');
  const r = await lockRow<{ version: number; status: string; number: string; warehouse_id: string | null; return_date: string }>(tx, 'sales_return', id, 'Phiếu trả hàng');
  checkVersion(r, input.version);
  if (r.status !== 'draft') throw new AppError('state', 'Phiếu trả hàng đã nhận hoặc đã huỷ');
  const goods = (await tx.query(
    `SELECT l.product_id, sum(l.qty) AS qty FROM sales_return_line l JOIN product p ON p.id = l.product_id WHERE l.return_id = $1 AND p.kind = 'goods' GROUP BY l.product_id ORDER BY min(l.line_no)`, [id])).rows;
  let moveId: string | null = null;
  let warehouseId = input.warehouseId ?? r.warehouse_id;
  if (goods.length) {
    if (!warehouseId) warehouseId = ((await tx.query('SELECT id FROM warehouse WHERE is_default AND active')).rows[0]?.id as string | undefined) ?? null;
    if (!warehouseId) throw bad('Chưa chọn kho nhận hàng trả và tenant chưa có kho mặc định', 'warehouseId');
    const lines = [];
    for (const g of goods) lines.push({ productId: g.product_id as string, qty: Number(g.qty), unitCost: await returnCost(tx, g.product_id as string) });
    const mv = await postMoveSystem(tx, { ...ctx, access: { ...ctx.access, inventory: 'manager' } }, { kind: 'receipt', warehouseId, date: ctx.today, reason: `Nhận hàng trả ${r.number}`, lines }, { type: 'sales_return', id });
    moveId = mv.id;
  }
  await tx.query("UPDATE sales_return SET status = 'received', warehouse_id = $2, stock_move_id = $3, version = version + 1, updated_at = now(), updated_by = $4 WHERE id = $1", [id, warehouseId, moveId, ctx.userId]);
  await audit(tx, ctx, 'sales', 'return.received', r.number, { goods: goods.length });
  await emit(tx, ctx, 'sales.return.received', { returnId: id, number: r.number });
  return getReturn(tx, ctx, id);
}

/** Lập hoá đơn ghi có (điều chỉnh giảm, nháp) cho số hàng trả; phát hành bằng luồng hoá đơn thường (có thể cần duyệt) */
export async function credit(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  need(ctx, 'sales', 'member');
  const r = await lockRow<{ version: number; status: string; number: string; invoice_id: string }>(tx, 'sales_return', id, 'Phiếu trả hàng');
  checkVersion(r, version);
  if (r.status !== 'received') throw new AppError('state', r.status === 'credited' ? 'Phiếu đã lập ghi có' : 'Phải nhận hàng trả trước khi lập ghi có');
  const lines = (await tx.query(
    `SELECT il.name, il.unit, il.unit_price, il.discount_pct, il.vat_code, il.product_id, l.qty
       FROM sales_return_line l JOIN invoice_line il ON il.id = l.invoice_line_id WHERE l.return_id = $1 ORDER BY l.line_no`, [id])).rows;
  const note = await createSuccessor(tx, ctx, r.invoice_id, {
    kind: 'adjust_down', reason: `Trả hàng ${r.number}`,
    lines: lines.map((l) => ({ productId: l.product_id ?? undefined, name: l.name, unit: l.unit ?? '', qty: Number(l.qty), unitPrice: Number(l.unit_price), discountPct: Number(l.discount_pct), vatCode: l.vat_code })),
  });
  await tx.query("UPDATE sales_return SET status = 'credited', credit_invoice_id = $2, version = version + 1, updated_at = now(), updated_by = $3 WHERE id = $1", [id, (note as { id: string }).id, ctx.userId]);
  await audit(tx, ctx, 'sales', 'return.credited', r.number);
  return { return: await getReturn(tx, ctx, id), creditNote: note };
}

export async function cancel(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  need(ctx, 'sales', 'member');
  const r = await lockRow<{ version: number; status: string; number: string }>(tx, 'sales_return', id, 'Phiếu trả hàng');
  checkVersion(r, version);
  if (r.status !== 'draft') throw new AppError('state', 'Chỉ huỷ được phiếu trả hàng nháp');
  await tx.query("UPDATE sales_return SET status = 'cancelled', version = version + 1, updated_at = now(), updated_by = $2 WHERE id = $1", [id, ctx.userId]);
  await audit(tx, ctx, 'sales', 'return.cancelled', r.number);
  return getReturn(tx, ctx, id);
}
