// Bán hàng: đơn bán (nháp → xác nhận → đang giao → đã giao) và phiếu giao. Server quyết định số, tổng tiền, trạng thái.
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { resolveFx } from '../finance/service';
import { audit, checkVersion, emit, lockRow, need, nextNumber } from '../../platform/core';
import { add, cmp } from '../../platform/decimal.js';
import { priceLine, sumLines } from '../../platform/money';
import { priceFor } from '../master/product';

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
  // 0012: mã do giao diện đặt trước (gửi lại không trùng), người liên hệ, cơ hội CRM, báo giá
  externalRef: z.string().trim().min(1).max(64).optional(),
  contactName: z.string().max(200).default(''),
  dealRef: z.string().max(64).nullish(),
  quoteRef: z.string().max(64).nullish(),
});
export const OrderPatch = OrderIn.omit({ externalRef: true, branchId: true }).partial().extend({ version: z.number().int() });
export const DeliveryIn = z.object({
  date: date.optional(),
  // 0012: 'shipped' = đã xuất, chờ khách nhận (xác nhận sau); 'delivered' = giao một bước như cũ
  status: z.enum(['shipped', 'delivered']).default('delivered'),
  externalRef: z.string().trim().min(1).max(64).optional(),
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
  const lines = await priceOrderLines(tx, ctx, o.lines, currency, o.partnerId, o.orderDate || ctx.today);
  const t = sumLines(lines, currency);
  const r = await tx.query(
    `INSERT INTO sales_order (tenant_id, partner_id, owner_id, order_date, delivery_date, currency, fx_rate, fx_rate_id, net, vat, total, note, branch_id, created_by, updated_by, external_ref, contact_name, deal_ref, quote_ref)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $13, $8, $9, $10, $11, $12, $3, $3, $14, $15, $16, $17) RETURNING id`,
    [ctx.tenantId, o.partnerId, ctx.userId, o.orderDate || ctx.today, o.deliveryDate || null, currency, fx.fxRate, t.net, t.vat, t.total, o.note, o.branchId ?? null, fx.fxRateId, o.externalRef ?? null, o.contactName, o.dealRef ?? null, o.quoteRef ?? null],
  );
  const id = r.rows[0].id;
  await insertOrderLines(tx, ctx, id, lines);
  await audit(tx, ctx, 'sales', 'order.drafted', id);
  return getOrder(tx, ctx, id);
}

type PricedLine = Awaited<ReturnType<typeof priceOrderLines>>[number];
/** Dòng có sản phẩm thì lấy tên, đơn vị, giá, thuế suất mặc định từ sản phẩm; tiền tính theo từng dòng */
async function priceOrderLines(tx: Tx, ctx: Ctx, input: z.output<typeof OrderLineIn>[], currency: string, partnerId: string, date: string) {
  const lines = [];
  for (const [i, l] of input.entries()) {
    const p = l.productId ? (await tx.query('SELECT * FROM product WHERE id = $1', [l.productId])).rows[0] : null;
    if (l.productId && !p) throw new AppError('invalid', 'Sản phẩm không tồn tại', { field: `lines.${i}.productId` });
    const name = l.name ?? p?.name;
    // không gửi đơn giá: chọn từ bảng giá của đối tác > nhóm > mặc định > giá niêm yết (0014)
    const unitPrice = l.unitPrice ?? (p ? (await priceFor(tx, ctx, { productId: p.id, partnerId, qty: l.qty, currency, date })).unitPrice ?? p.unit_price : undefined);
    const vatCode = l.vatCode ?? p?.vat_code ?? '10';
    if (!name || unitPrice === undefined) throw new AppError('invalid', 'Dòng thiếu tên hoặc đơn giá', { field: `lines.${i}` });
    const line = { lineNo: i + 1, productId: l.productId ?? null, name, unit: l.unit ?? p?.unit ?? '', qty: l.qty, unitPrice, discountPct: l.discountPct, vatCode };
    lines.push({ ...line, ...priceLine(line, currency) });
  }
  return lines;
}

async function insertOrderLines(tx: Tx, ctx: Ctx, id: string, lines: PricedLine[]) {
  for (const l of lines) {
    await tx.query(
      `INSERT INTO sales_order_line (tenant_id, order_id, line_no, product_id, name, unit, qty, unit_price, discount_pct, vat_code, vat_rate, net, vat, total)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [ctx.tenantId, id, l.lineNo, l.productId, l.name, l.unit, l.qty, l.unitPrice, l.discountPct, l.vatCode, l.vatRate, l.net, l.vat, l.total],
    );
  }
}

/** Sửa đơn nháp (0012): đầu phiếu và/hoặc thay toàn bộ dòng; đơn đã xác nhận CSDL chặn (VV001) */
export async function updateOrder(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof OrderPatch>) {
  need(ctx, 'sales', 'member');
  const p = OrderPatch.parse(input);
  const o = await lockRow<OrderRow>(tx, 'sales_order', id, 'Đơn bán');
  checkVersion(o, p.version);
  if (o.status !== 'draft') throw new AppError('state', 'Chỉ sửa được đơn nháp');
  const currency = p.currency || o.currency;
  if (p.partnerId && !(await tx.query('SELECT 1 FROM partner WHERE id = $1', [p.partnerId])).rowCount) throw new AppError('invalid', 'Khách hàng không tồn tại', { field: 'partnerId' });
  let totals = { net: o.net, vat: o.vat, total: o.total } as Record<string, unknown>;
  if (p.lines) {
    const lines = await priceOrderLines(tx, ctx, p.lines, currency, p.partnerId || o.partner_id, p.orderDate || (o.order_date as string) || ctx.today);
    totals = sumLines(lines, currency);
    await tx.query('SELECT draft_order_delete($1, false)', [id]);
    await insertOrderLines(tx, ctx, id, lines);
  } else if (currency !== o.currency) throw new AppError('invalid', 'Đổi tiền tệ phải gửi lại dòng', { field: 'currency' });
  const fx = currency === o.currency ? { fxRate: o.fx_rate, fxRateId: o.fx_rate_id ?? null } : await resolveFx(tx, ctx, currency, p.orderDate || (o.order_date as string), 'receivable', p.fxRate);
  await tx.query(
    `UPDATE sales_order SET partner_id = $2, order_date = $3, delivery_date = $4, currency = $5, fx_rate = $6, fx_rate_id = $7, net = $8, vat = $9, total = $10,
       note = $11, contact_name = $12, deal_ref = $13, quote_ref = $14, version = version + 1, updated_at = now(), updated_by = $15 WHERE id = $1`,
    [id, p.partnerId ?? o.partner_id, p.orderDate ?? o.order_date, p.deliveryDate ?? o.delivery_date, currency, fx.fxRate, fx.fxRateId, totals.net, totals.vat, totals.total,
      p.note ?? o.note, p.contactName ?? o.contact_name, p.dealRef === undefined ? o.deal_ref : p.dealRef, p.quoteRef === undefined ? o.quote_ref : p.quoteRef, ctx.userId],
  );
  await audit(tx, ctx, 'sales', 'order.updated', (o.number as string) || id);
  return getOrder(tx, ctx, id);
}

/** Xoá đơn nháp (0012): chưa số, chưa ai tham chiếu; đơn đã xác nhận chỉ huỷ */
export async function deleteOrder(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  need(ctx, 'sales', 'member');
  const o = await lockRow<OrderRow>(tx, 'sales_order', id, 'Đơn bán');
  checkVersion(o, version);
  if (o.status !== 'draft') throw new AppError('state', 'Đơn đã xác nhận không xoá được, chỉ huỷ');
  await tx.query('SELECT draft_order_delete($1, true)', [id]);
  await audit(tx, ctx, 'sales', 'order.deleted', (o.number as string) || id);
  return { id, deleted: true };
}

export async function getOrder(tx: Tx, ctx: Ctx, id: string) {
  need(ctx, 'sales', 'viewer');
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError('not_found', 'Đơn bán không tồn tại');
  const o = (await tx.query(`${ORDER_SELECT} WHERE o.id = $1`, [id])).rows[0];
  if (!o) throw new AppError('not_found', 'Đơn bán không tồn tại');
  return (await withDetails(tx, [o]))[0];
}

/** Đơn kèm mã/tên khách, mã người phụ trách (giao diện dùng mã, không dùng uuid) */
const ORDER_SELECT = `SELECT o.*, p.code AS partner_code, coalesce(p.external_ref, p.code) AS partner_ref, p.name AS partner_name, u.code AS owner_code
  FROM sales_order o JOIN partner p ON p.id = o.partner_id LEFT JOIN app_user u ON u.id = o.owner_id`;

/** Thêm dòng và phiếu giao (kèm dòng phiếu giao) cho một loạt đơn, mỗi bảng một câu truy vấn */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- dòng CSDL, như getOrder cũ
async function withDetails(tx: Tx, orders: any[]): Promise<any[]> {
  if (!orders.length) return orders;
  const ids = orders.map((o) => o.id);
  const lines = (await tx.query('SELECT l.*, p.code AS product_code, coalesce(p.external_ref, p.code) AS product_ref FROM sales_order_line l LEFT JOIN product p ON p.id = l.product_id WHERE l.order_id = ANY($1) ORDER BY l.line_no', [ids])).rows;
  const deliveries = (await tx.query('SELECT id, order_id, number, date, status, delivered_at, external_ref, version FROM delivery WHERE order_id = ANY($1) ORDER BY date, number', [ids])).rows;
  const dlines = (await tx.query('SELECT delivery_id, order_line_id, qty FROM delivery_line WHERE delivery_id = ANY($1)', [deliveries.map((d) => d.id)])).rows;
  return orders.map((o) => ({
    ...o,
    lines: lines.filter((l) => l.order_id === o.id),
    deliveries: deliveries.filter((d) => d.order_id === o.id).map((d) => ({ ...d, lines: dlines.filter((x) => x.delivery_id === d.id) })),
  }));
}

/** Danh sách theo trạng thái, phân trang bằng con trỏ (order_date, id) */
export async function listOrders(tx: Tx, ctx: Ctx, q: { status?: string; limit?: number; cursor?: string; full?: boolean }) {
  need(ctx, 'sales', 'viewer');
  const limit = Math.min(100, Math.max(1, q.limit || 50));
  const params: unknown[] = [];
  const where: string[] = [];
  if (q.status) {
    if (!ORDER_STATUSES.includes(q.status)) throw new AppError('invalid', 'Trạng thái không hợp lệ', { field: 'status' });
    where.push(`o.status = $${params.push(q.status)}`);
  }
  if (q.cursor) {
    const [d, id] = Buffer.from(q.cursor, 'base64url').toString().split('|');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '') || !/^[0-9a-f-]{36}$/i.test(id || '')) throw new AppError('invalid', 'Con trỏ phân trang không hợp lệ', { field: 'cursor' });
    where.push(`(o.order_date, o.id) < ($${params.push(d)}::date, $${params.push(id)}::uuid)`);
  }
  const rows = (await tx.query(`${ORDER_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY o.order_date DESC, o.id DESC LIMIT ${limit + 1}`, params)).rows;
  const page = q.full ? await withDetails(tx, rows.slice(0, limit)) : rows.slice(0, limit);
  const last = page[page.length - 1];
  return { items: page, next: rows.length > limit ? Buffer.from(`${last.order_date}|${last.id}`).toString('base64url') : null };
}

/** Xác nhận: cấp số DH-, khoá nội dung đơn */
export async function confirmOrder(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  need(ctx, 'sales', 'member');
  const o = await lockRow<OrderRow>(tx, 'sales_order', id, 'Đơn bán');
  checkVersion(o, version);
  if (o.status !== 'draft') throw new AppError('state', 'Chỉ xác nhận được đơn nháp');
  // số đã giữ cho đơn nháp (dữ liệu chuyển sang, đánh số tay) thì dùng lại
  const number = o.number || (await nextNumber(tx, ctx, 'order', o.order_date as string, o.branch_id as string | null));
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
  const shipped = d.status === 'shipped';
  const dl = (await tx.query('INSERT INTO delivery (tenant_id, number, order_id, date, created_by, status, delivered_at, external_ref) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id',
    [ctx.tenantId, number, orderId, dateOf, ctx.userId, d.status, shipped ? null : dateOf, d.externalRef ?? null])).rows[0];
  for (const l of d.lines) {
    await tx.query('INSERT INTO delivery_line (tenant_id, delivery_id, order_line_id, qty) VALUES ($1, $2, $3, $4)', [ctx.tenantId, dl.id, l.orderLineId, l.qty]);
    await tx.query('UPDATE sales_order_line SET delivered_qty = delivered_qty + $2 WHERE id = $1', [l.orderLineId, l.qty]);
  }
  await emit(tx, ctx, 'sales.delivery.posted', { orderId, deliveryId: dl.id, number, status: d.status });
  const status = await settleDelivered(tx, ctx, o);
  await audit(tx, ctx, 'sales', shipped ? 'delivery.shipped' : 'delivery.posted', number, { order: o.number });
  return { delivery: { id: dl.id, number, date: dateOf, status: d.status }, order: await getOrder(tx, ctx, orderId), orderStatus: status };
}

/** Đặt trạng thái giao của đơn: đủ số lượng và không còn phiếu chờ nhận → 'delivered' (phát sales.order.delivered) */
async function settleDelivered(tx: Tx, ctx: Ctx, o: OrderRow) {
  const r = (await tx.query(`SELECT (SELECT count(*)::int FROM sales_order_line WHERE order_id = $1 AND delivered_qty < qty) AS left,
      (SELECT count(*)::int FROM delivery WHERE order_id = $1 AND status = 'shipped') AS pending`, [o.id])).rows[0];
  const status = r.left || r.pending ? 'delivering' : 'delivered';
  const now = (await tx.query('SELECT status FROM sales_order WHERE id = $1', [o.id])).rows[0].status;
  if (now !== status) {
    await tx.query('UPDATE sales_order SET status = $2, version = version + 1, updated_at = now(), updated_by = $3 WHERE id = $1', [o.id, status, ctx.userId]);
    if (status === 'delivered') await emit(tx, ctx, 'sales.order.delivered', { orderId: o.id, number: o.number });
  }
  return status;
}

/** Khách đã nhận một phiếu giao 'shipped' (0012); phiếu cuối cùng của đơn giao đủ thì đơn thành 'delivered' */
export async function confirmDelivery(tx: Tx, ctx: Ctx, orderId: string, deliveryId: string, input: { date?: string; version?: number } = {}) {
  need(ctx, 'sales', 'member');
  const when = input.date === undefined ? ctx.today : date.parse(input.date);
  const o = await lockRow<OrderRow>(tx, 'sales_order', orderId, 'Đơn bán');
  if (!/^[0-9a-f-]{36}$/i.test(deliveryId)) throw new AppError('not_found', 'Phiếu giao không tồn tại');
  const dl = (await tx.query('SELECT * FROM delivery WHERE id = $1 AND order_id = $2 FOR UPDATE', [deliveryId, orderId])).rows[0];
  if (!dl) throw new AppError('not_found', 'Phiếu giao không tồn tại');
  if (input.version !== undefined && input.version !== dl.version) throw new AppError('conflict', 'Phiếu giao đã được người khác cập nhật', { version: dl.version });
  if (dl.status !== 'shipped') throw new AppError('state', `Phiếu giao ${dl.number} đã nhận rồi`);
  await tx.query("UPDATE delivery SET status = 'delivered', delivered_at = $2, version = version + 1 WHERE id = $1", [deliveryId, when]);
  const status = await settleDelivered(tx, ctx, o);
  await emit(tx, ctx, 'sales.delivery.delivered', { orderId, deliveryId, number: dl.number });
  await audit(tx, ctx, 'sales', 'delivery.delivered', dl.number, { order: o.number });
  return { delivery: { id: deliveryId, number: dl.number, status: 'delivered', deliveredAt: when }, order: await getOrder(tx, ctx, orderId), orderStatus: status };
}
