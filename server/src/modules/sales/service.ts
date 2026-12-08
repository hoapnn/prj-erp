// Bán hàng: đơn bán (nháp → xác nhận → đang giao → đã giao) và phiếu giao. Server quyết định số, tổng tiền, trạng thái.
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { resolveFx } from '../finance/service';
import { audit, checkVersion, emit, lockRow, need, nextNumber } from '../../platform/core';
import { add, cmp } from '../../platform/decimal.js';
import { priceLine, sumLines } from '../../platform/money';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const OrderLineIn = z.object({
  productId: z.string().uuid().optional(),
  name: z.string().trim().min(1).optional(),
  unit: z.string().optional(),
  qty: z.number().positive(),
  unitPrice: z.number().min(0).optional(),
  discountPct: z.number().min(0).max(100).default(0),
  vatCode: z.enum(['exempt', '0', '5', '8', '10']).optional(),
});
export const OrderIn = z.object({
  partnerId: z.string().uuid(),
  orderDate: date.optional(),
  deliveryDate: date.optional(),
  currency: z.string().length(3).optional(),
  fxRate: z.number().positive().optional(),
  note: z.string().max(2000).default(''),
  branchId: z.string().uuid().optional(), // Q2: null = trụ sở; hoá đơn, phiếu giao, phiếu thu thừa hưởng
  lines: z.array(OrderLineIn).min(1),
});
export const DeliveryIn = z.object({
  date: date.optional(),
  lines: z.array(z.object({ orderLineId: z.string().uuid(), qty: z.number().positive() })).min(1),
});

const ORDER_STATUSES = ['draft', 'confirmed', 'delivering', 'delivered', 'cancelled'];

export interface OrderRow {
  id: string;
  number: string | null;
  status: string;
  partner_id: string;
  currency: string;
  version: number;
  [k: string]: unknown;
}

/** Tạo đơn nháp: dòng có sản phẩm thì lấy tên, đơn vị, giá, thuế suất mặc định từ sản phẩm */
export async function createOrder(tx: Tx, ctx: Ctx, input: z.input<typeof OrderIn>) {
  need(ctx, 'sales', 'member');
  const o = OrderIn.parse(input);
  const tenant = (await tx.query('SELECT currency FROM tenant WHERE id = $1', [ctx.tenantId])).rows[0];
  const currency = o.currency || tenant.currency;
  // ngoại tệ không đưa tỷ giá: tra bảng tỷ giá ngày đặt hàng (VCB/sửa tay, loại mặc định cho phải thu)
  const fx = await resolveFx(tx, ctx, currency, o.orderDate || ctx.today, 'receivable', o.fxRate);
  const partner = (await tx.query('SELECT id FROM partner WHERE id = $1', [o.partnerId])).rows[0];
  if (!partner) throw new AppError('invalid', 'Khách hàng không tồn tại', { field: 'partnerId' });
  const lines = [];
  for (const [i, l] of o.lines.entries()) {
    const p = l.productId ? (await tx.query('SELECT * FROM product WHERE id = $1', [l.productId])).rows[0] : null;
    if (l.productId && !p) throw new AppError('invalid', 'Sản phẩm không tồn tại', { field: `lines.${i}.productId` });
    const name = l.name ?? p?.name;
    const unitPrice = l.unitPrice ?? p?.unit_price;
    const vatCode = l.vatCode ?? p?.vat_code ?? '10';
    if (!name || unitPrice === undefined) throw new AppError('invalid', 'Dòng thiếu tên hoặc đơn giá', { field: `lines.${i}` });
    const line = { lineNo: i + 1, productId: l.productId ?? null, name, unit: l.unit ?? p?.unit ?? '', qty: l.qty, unitPrice, discountPct: l.discountPct, vatCode };
    lines.push({ ...line, ...priceLine(line, currency) });
  }
  const t = sumLines(lines, currency);
  const r = await tx.query(
    `INSERT INTO sales_order (tenant_id, partner_id, owner_id, order_date, delivery_date, currency, fx_rate, fx_rate_id, net, vat, total, note, branch_id, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $13, $8, $9, $10, $11, $12, $3, $3) RETURNING id`,
    [ctx.tenantId, o.partnerId, ctx.userId, o.orderDate || ctx.today, o.deliveryDate || null, currency, fx.fxRate, t.net, t.vat, t.total, o.note, o.branchId ?? null, fx.fxRateId],
  );
  const id = r.rows[0].id;
  for (const l of lines) {
    await tx.query(
      `INSERT INTO sales_order_line (tenant_id, order_id, line_no, product_id, name, unit, qty, unit_price, discount_pct, vat_code, vat_rate, net, vat, total)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [ctx.tenantId, id, l.lineNo, l.productId, l.name, l.unit, l.qty, l.unitPrice, l.discountPct, l.vatCode, l.vatRate, l.net, l.vat, l.total],
    );
  }
  await audit(tx, ctx, 'sales', 'order.drafted', id);
  return getOrder(tx, ctx, id);
}

export async function getOrder(tx: Tx, ctx: Ctx, id: string) {
  need(ctx, 'sales', 'viewer');
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError('not_found', 'Đơn bán không tồn tại');
  const o = (await tx.query('SELECT * FROM sales_order WHERE id = $1', [id])).rows[0];
  if (!o) throw new AppError('not_found', 'Đơn bán không tồn tại');
  const lines = (await tx.query('SELECT * FROM sales_order_line WHERE order_id = $1 ORDER BY line_no', [id])).rows;
  const deliveries = (await tx.query('SELECT id, number, date FROM delivery WHERE order_id = $1 ORDER BY date, number', [id])).rows;
  return { ...o, lines, deliveries };
}

/** Danh sách theo trạng thái, phân trang bằng con trỏ (order_date, id) */
export async function listOrders(tx: Tx, ctx: Ctx, q: { status?: string; limit?: number; cursor?: string }) {
  need(ctx, 'sales', 'viewer');
  const limit = Math.min(100, Math.max(1, q.limit || 50));
  const params: unknown[] = [];
  const where: string[] = [];
  if (q.status) {
    if (!ORDER_STATUSES.includes(q.status)) throw new AppError('invalid', 'Trạng thái không hợp lệ', { field: 'status' });
    where.push(`status = $${params.push(q.status)}`);
  }
  if (q.cursor) {
    const [d, id] = Buffer.from(q.cursor, 'base64url').toString().split('|');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '') || !/^[0-9a-f-]{36}$/i.test(id || '')) throw new AppError('invalid', 'Con trỏ phân trang không hợp lệ', { field: 'cursor' });
    where.push(`(order_date, id) < ($${params.push(d)}::date, $${params.push(id)}::uuid)`);
  }
  const rows = (await tx.query(`SELECT * FROM sales_order ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY order_date DESC, id DESC LIMIT ${limit + 1}`, params)).rows;
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return { items: page, next: rows.length > limit ? Buffer.from(`${last.order_date}|${last.id}`).toString('base64url') : null };
}

/** Xác nhận: cấp số DH-, khoá nội dung đơn */
export async function confirmOrder(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  need(ctx, 'sales', 'member');
  const o = await lockRow<OrderRow>(tx, 'sales_order', id, 'Đơn bán');
  checkVersion(o, version);
  if (o.status !== 'draft') throw new AppError('state', 'Chỉ xác nhận được đơn nháp');
  const number = await nextNumber(tx, ctx, 'order', o.order_date as string, o.branch_id as string | null);
  await tx.query("UPDATE sales_order SET status = 'confirmed', number = $2, version = version + 1, updated_at = now(), updated_by = $3 WHERE id = $1", [id, number, ctx.userId]);
  await emit(tx, ctx, 'sales.order.confirmed', { orderId: id, number });
  await audit(tx, ctx, 'sales', 'order.confirmed', number);
  return getOrder(tx, ctx, id);
}

/** Huỷ: đơn chưa giao lần nào */
export async function cancelOrder(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  need(ctx, 'sales', 'member');
  const o = await lockRow<OrderRow>(tx, 'sales_order', id, 'Đơn bán');
  checkVersion(o, version);
  if (!['draft', 'confirmed'].includes(o.status)) throw new AppError('state', 'Đơn đã giao hàng không huỷ được');
  await tx.query("UPDATE sales_order SET status = 'cancelled', version = version + 1, updated_at = now(), updated_by = $2 WHERE id = $1", [id, ctx.userId]);
  await audit(tx, ctx, 'sales', 'order.cancelled', o.number || id);
  return getOrder(tx, ctx, id);
}

/** Giao hàng (có thể nhiều lần): cấp số GH-, cộng số đã giao; giao đủ thì phát sales.order.delivered */
export async function deliver(tx: Tx, ctx: Ctx, orderId: string, input: z.input<typeof DeliveryIn>) {
  need(ctx, 'sales', 'member');
  const d = DeliveryIn.parse(input);
  const o = await lockRow<OrderRow>(tx, 'sales_order', orderId, 'Đơn bán');
  if (!['confirmed', 'delivering'].includes(o.status)) throw new AppError('state', 'Chỉ giao được đơn đã xác nhận');
  const lines = (await tx.query('SELECT id, qty, delivered_qty FROM sales_order_line WHERE order_id = $1 FOR UPDATE', [orderId])).rows;
  const seen = new Set<string>();
  for (const [i, l] of d.lines.entries()) {
    const ol = lines.find((x) => x.id === l.orderLineId);
    if (!ol || seen.has(l.orderLineId)) throw new AppError('invalid', 'Dòng không thuộc đơn này hoặc bị lặp', { field: `lines.${i}.orderLineId` });
    seen.add(l.orderLineId);
    if (cmp(add(ol.delivered_qty, l.qty), ol.qty) > 0) throw new AppError('invalid', 'Giao vượt số còn lại', { field: `lines.${i}.qty`, remaining: ol.qty - ol.delivered_qty });
  }
  const dateOf = d.date || ctx.today;
  const number = await nextNumber(tx, ctx, 'delivery', dateOf, o.branch_id as string | null);
  const dl = (await tx.query('INSERT INTO delivery (tenant_id, number, order_id, date, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id', [ctx.tenantId, number, orderId, dateOf, ctx.userId])).rows[0];
  for (const l of d.lines) {
    await tx.query('INSERT INTO delivery_line (tenant_id, delivery_id, order_line_id, qty) VALUES ($1, $2, $3, $4)', [ctx.tenantId, dl.id, l.orderLineId, l.qty]);
    await tx.query('UPDATE sales_order_line SET delivered_qty = delivered_qty + $2 WHERE id = $1', [l.orderLineId, l.qty]);
  }
  const left = (await tx.query('SELECT count(*)::int AS n FROM sales_order_line WHERE order_id = $1 AND delivered_qty < qty', [orderId])).rows[0].n;
  const status = left ? 'delivering' : 'delivered';
  await tx.query('UPDATE sales_order SET status = $2, version = version + 1, updated_at = now(), updated_by = $3 WHERE id = $1', [orderId, status, ctx.userId]);
  await emit(tx, ctx, 'sales.delivery.posted', { orderId, deliveryId: dl.id, number });
  if (status === 'delivered') await emit(tx, ctx, 'sales.order.delivered', { orderId, number: o.number });
  await audit(tx, ctx, 'sales', 'delivery.posted', number, { order: o.number });
  return { delivery: { id: dl.id, number, date: dateOf }, order: await getOrder(tx, ctx, orderId) };
}
