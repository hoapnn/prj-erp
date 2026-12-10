// Mua hàng (0018): đơn mua (nháp → duyệt theo hạn mức → gửi → nhận hàng) → hoá đơn người bán (đối chiếu ba bên) → trả tiền.
// Server quyết định số chứng từ, tổng tiền, trạng thái. Đối chiếu ba bên là hàm thuần src/platform/purchasing/match.js, CSDL giữ lại bằng CHECK.
// Phạm vi lát đầu: tiền hạch toán của tenant (chưa ngoại tệ).
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { audit, checkVersion, lockRow, need, nextNumber } from '../../platform/core';
import { add, cmp, toNumber } from '../../platform/decimal.js';
import { priceLine, sumLines } from '../../platform/money';
import { checkMatch, dueDate, needsApproval, orderStatusAfterReceive } from '../../../../src/platform/purchasing/match.js';
import { postVendorBill, postVendorPayment } from '../finance/ledger';
import { postMoveSystem } from '../inventory/stock';

const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const bad = (message: string, field?: string) => new AppError('invalid', message, field ? { field } : undefined);

export const PoLineIn = z.object({
  productId: uuid,
  name: z.string().trim().min(1).optional(),
  unit: z.string().optional(),
  qty: z.number().positive(),
  unitPrice: z.number().min(0),
  vatCode: z.enum(['exempt', '0', '5', '8', '10']).optional(),
});
export const PoIn = z.object({
  partnerId: uuid,
  orderDate: date.optional(),
  expectedDate: date.optional(),
  warehouseId: uuid.nullish(),
  note: z.string().max(2000).default(''),
  lines: z.array(PoLineIn).min(1),
});
export const PoPatch = PoIn.partial().extend({ version: z.number().int() });
export const ReceiveIn = z.object({
  date: date.optional(),
  warehouseId: uuid.optional(),
  note: z.string().max(500).default(''),
  lines: z.array(z.object({ lineNo: z.number().int().positive(), qty: z.number().positive() })).min(1),
});
export const BillIn = z.object({
  vendorInvoice: z.string().trim().min(1).max(64),
  date: date.optional(),
  dueDate: date.optional(),
  lines: z.array(z.object({ lineNo: z.number().int().positive(), qty: z.number().positive(), unitPrice: z.number().min(0).optional() })).min(1),
});
export const PaymentIn = z.object({ amount: z.number().positive(), method: z.enum(['cash', 'bank']).default('bank'), date: date.optional(), note: z.string().max(500).default('') });

async function currencyOf(tx: Tx, ctx: Ctx) {
  return (await tx.query('SELECT currency FROM tenant WHERE id = $1', [ctx.tenantId])).rows[0].currency as string;
}

type PoLine = z.output<typeof PoLineIn>;
async function priceLines(tx: Tx, input: PoLine[], currency: string) {
  const out = [];
  for (const [i, l] of input.entries()) {
    const p = (await tx.query('SELECT * FROM product WHERE id = $1', [l.productId])).rows[0];
    if (!p) throw bad('Hàng hoá không tồn tại', `lines.${i}.productId`);
    const vatCode = l.vatCode ?? p.vat_code ?? '10';
    const base = { lineNo: i + 1, productId: p.id as string, name: l.name ?? (p.name as string), unit: l.unit ?? (p.unit as string), qty: l.qty, unitPrice: l.unitPrice, vatCode };
    out.push({ ...base, ...priceLine({ qty: l.qty, unitPrice: l.unitPrice, discountPct: 0, vatCode }, currency) });
  }
  return out;
}
async function insertLines(tx: Tx, ctx: Ctx, orderId: string, lines: Awaited<ReturnType<typeof priceLines>>) {
  for (const l of lines) {
    await tx.query(
      `INSERT INTO purchase_order_line (tenant_id, order_id, line_no, product_id, name, unit, qty, unit_price, vat_code, vat_rate, net, vat, total)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [ctx.tenantId, orderId, l.lineNo, l.productId, l.name, l.unit, l.qty, l.unitPrice, l.vatCode, l.vatRate, l.net, l.vat, l.total]);
  }
}
async function checkSupplier(tx: Tx, partnerId: string) {
  const p = (await tx.query('SELECT roles, active, code FROM partner WHERE id = $1', [partnerId])).rows[0];
  if (!p) throw bad('Nhà cung cấp không tồn tại', 'partnerId');
  if (!(p.roles as string[]).includes('supplier')) throw new AppError('state', `Đối tác ${p.code} chưa là nhà cung cấp`);
  return p;
}

export async function createOrder(tx: Tx, ctx: Ctx, input: z.input<typeof PoIn>) {
  need(ctx, 'procurement', 'member');
  const o = PoIn.parse(input);
  await checkSupplier(tx, o.partnerId);
  const currency = await currencyOf(tx, ctx);
  const lines = await priceLines(tx, o.lines, currency);
  const t = sumLines(lines, currency);
  const day = o.orderDate || ctx.today;
  const number = await nextNumber(tx, ctx, 'purchase_order', day);
  const id = (await tx.query(
    `INSERT INTO purchase_order (tenant_id, number, partner_id, order_date, expected_date, warehouse_id, note, net, vat, total, buyer_id, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $11, $11) RETURNING id`,
    [ctx.tenantId, number, o.partnerId, day, o.expectedDate ?? null, o.warehouseId ?? null, o.note, t.net, t.vat, t.total, ctx.userId])).rows[0].id as string;
  await insertLines(tx, ctx, id, lines);
  await audit(tx, ctx, 'procurement', 'po.created', number);
  return getOrder(tx, ctx, id);
}

export async function updateOrder(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof PoPatch>) {
  need(ctx, 'procurement', 'member');
  const v = PoPatch.parse(input);
  const o = await lockRow<{ version: number; status: string; number: string; currency?: string } & Record<string, unknown>>(tx, 'purchase_order', id, 'Đơn mua');
  checkVersion(o, v.version);
  if (o.status !== 'draft') throw new AppError('state', 'Chỉ sửa đơn mua nháp');
  const currency = await currencyOf(tx, ctx);
  if (v.partnerId) await checkSupplier(tx, v.partnerId);
  let net = o.net as string, vat = o.vat as string, total = o.total as string;
  if (v.lines) {
    const lines = await priceLines(tx, v.lines, currency);
    await tx.query('DELETE FROM purchase_order_line WHERE order_id = $1', [id]);
    await insertLines(tx, ctx, id, lines);
    ({ net, vat, total } = sumLines(lines, currency) as never);
  }
  await tx.query(
    `UPDATE purchase_order SET partner_id = $2, order_date = $3, expected_date = $4, warehouse_id = $5, note = $6, net = $7, vat = $8, total = $9,
       version = version + 1, updated_at = now(), updated_by = $10 WHERE id = $1`,
    [id, v.partnerId ?? o.partner_id, v.orderDate ?? o.order_date, v.expectedDate === undefined ? o.expected_date : v.expectedDate, v.warehouseId === undefined ? o.warehouse_id : v.warehouseId, v.note ?? o.note, net, vat, total, ctx.userId]);
  await audit(tx, ctx, 'procurement', 'po.updated', o.number);
  return getOrder(tx, ctx, id);
}

export async function getOrder(tx: Tx, ctx: Ctx, id: string) {
  need(ctx, 'procurement', 'viewer');
  if (!uuid.safeParse(id).success) throw new AppError('not_found', 'Đơn mua không tồn tại');
  const o = (await tx.query(
    `SELECT o.*, p.code AS partner_code, p.name AS partner_name FROM purchase_order o JOIN partner p ON p.id = o.partner_id WHERE o.id = $1`, [id])).rows[0];
  if (!o) throw new AppError('not_found', 'Đơn mua không tồn tại');
  const lines = (await tx.query('SELECT * FROM purchase_order_line WHERE order_id = $1 ORDER BY line_no', [id])).rows;
  const receipts = (await tx.query('SELECT id, number, date, stock_move_id FROM goods_receipt WHERE order_id = $1 ORDER BY date, number', [id])).rows;
  const bills = (await tx.query('SELECT id, number, vendor_invoice, date, due_date, total, paid, status FROM vendor_bill WHERE order_id = $1 ORDER BY date, number', [id])).rows;
  return { ...o, lines, receipts, bills };
}

export async function listOrders(tx: Tx, ctx: Ctx, q: { status?: string; partnerId?: string; limit?: number }) {
  need(ctx, 'procurement', 'viewer');
  const params: unknown[] = [];
  const where: string[] = [];
  if (q.status) where.push(`o.status = $${params.push(q.status)}`);
  if (q.partnerId) where.push(`o.partner_id = $${params.push(q.partnerId)}`);
  params.push(Math.min(q.limit ?? 100, 500));
  return (await tx.query(
    `SELECT o.id, o.number, o.status, o.order_date, o.expected_date, o.total, o.partner_id, p.name AS partner_name
       FROM purchase_order o JOIN partner p ON p.id = o.partner_id ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY o.order_date DESC, o.number DESC LIMIT $${params.length}`, params)).rows;
}

async function setStatus(tx: Tx, ctx: Ctx, id: string, version: number | undefined | null, to: string, extra: Record<string, unknown> = {}) {
  const o = await lockRow<{ version: number; status: string; number: string } & Record<string, unknown>>(tx, 'purchase_order', id, 'Đơn mua');
  if (version !== null) checkVersion(o, version); // null: thay đổi do hệ thống (nhận hàng) trong cùng giao dịch đã khoá dòng
  const set = Object.keys(extra).map((k, i) => `${k} = $${i + 4}`);
  await tx.query(`UPDATE purchase_order SET status = $2, version = version + 1, updated_at = now(), updated_by = $3${set.length ? `, ${set.join(', ')}` : ''} WHERE id = $1`, [id, to, ctx.userId, ...Object.values(extra)]);
  return o;
}

/** Gửi duyệt: dưới hạn mức duyệt luôn, từ hạn mức trở lên chờ người có quyền quản lý */
export async function submitOrder(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  need(ctx, 'procurement', 'member');
  const o = await lockRow<{ version: number; status: string; number: string; total: string }>(tx, 'purchase_order', id, 'Đơn mua');
  if (o.status !== 'draft') throw new AppError('state', 'Chỉ gửi duyệt đơn mua nháp');
  const limit = (await tx.query('SELECT po_approval_limit FROM business_settings')).rows[0].po_approval_limit as string;
  const wait = needsApproval(Number(o.total), Number(limit));
  await setStatus(tx, ctx, id, version, wait ? 'pending' : 'approved', wait ? {} : { decided_at: new Date(), decision_note: 'Trong hạn mức, tự duyệt' });
  await audit(tx, ctx, 'procurement', 'po.submitted', o.number, { waiting: wait });
  return getOrder(tx, ctx, id);
}

export async function decideOrder(tx: Tx, ctx: Ctx, id: string, input: { approve: boolean; note?: string; version?: number }) {
  need(ctx, 'procurement', 'manager');
  const o = await lockRow<{ version: number; status: string; number: string; buyer_id: string | null }>(tx, 'purchase_order', id, 'Đơn mua');
  if (o.status !== 'pending') throw new AppError('state', 'Đơn không ở trạng thái chờ duyệt');
  if (o.buyer_id === ctx.userId) throw new AppError('forbidden', 'Người lập đơn không tự duyệt đơn của mình');
  await setStatus(tx, ctx, id, input.version, input.approve ? 'approved' : 'rejected', { decided_by: ctx.userId, decided_at: new Date(), decision_note: input.note ?? '' });
  await audit(tx, ctx, 'procurement', input.approve ? 'po.approved' : 'po.rejected', o.number);
  return getOrder(tx, ctx, id);
}

export async function reopenOrder(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  need(ctx, 'procurement', 'member');
  const o = await setStatus(tx, ctx, id, version, 'draft');
  await audit(tx, ctx, 'procurement', 'po.reopened', o.number);
  return getOrder(tx, ctx, id);
}
export async function sendOrder(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  need(ctx, 'procurement', 'member');
  const o = await setStatus(tx, ctx, id, version, 'sent', { sent_at: new Date() });
  await audit(tx, ctx, 'procurement', 'po.sent', o.number);
  return getOrder(tx, ctx, id);
}
export async function cancelOrder(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  need(ctx, 'procurement', 'member');
  const o = await setStatus(tx, ctx, id, version, 'cancelled');
  await audit(tx, ctx, 'procurement', 'po.cancelled', o.number);
  return getOrder(tx, ctx, id);
}

const toMatch = (rows: Record<string, unknown>[]) => rows.map((l) => ({ lineNo: l.line_no as number, qty: Number(l.qty), receivedQty: Number(l.received_qty), billedQty: Number(l.billed_qty) }));
function matchError(kind: 'receive' | 'bill', errs: ReturnType<typeof checkMatch>) {
  const e = errs[0];
  const text: Record<string, string> = {
    unknown_line: 'Dòng không thuộc đơn mua', duplicate_line: 'Dòng bị lặp trong phiếu', qty_not_positive: 'Số lượng phải lớn hơn 0',
    over_receive: `Nhận quá số đặt: dòng ${e.lineNo} còn ${e.open}, nhập ${e.wanted}`, over_bill: `Hoá đơn quá số đã nhận: dòng ${e.lineNo} còn ${e.open}, nhập ${e.wanted}`,
  };
  return new AppError('state', text[e.code] ?? kind, { lines: errs });
}

/** Nhận hàng: dòng hàng hoá thành phiếu nhập kho giá theo đơn mua, dòng dịch vụ chỉ ghi nhận đã nhận */
export async function receive(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof ReceiveIn>) {
  need(ctx, 'procurement', 'member');
  const r = ReceiveIn.parse(input);
  const o = await lockRow<{ version: number; status: string; number: string; warehouse_id: string | null }>(tx, 'purchase_order', id, 'Đơn mua');
  if (!['approved', 'sent', 'partial'].includes(o.status)) throw new AppError('state', 'Đơn mua chưa được duyệt hoặc đã nhận đủ');
  const lines = (await tx.query('SELECT l.*, p.kind FROM purchase_order_line l JOIN product p ON p.id = l.product_id WHERE l.order_id = $1 ORDER BY l.line_no FOR UPDATE OF l', [id])).rows;
  const errs = checkMatch('receive', toMatch(lines), r.lines);
  if (errs.length) throw matchError('receive', errs);
  const day = r.date || ctx.today;
  const goods = r.lines.filter((x) => lines.find((l) => l.line_no === x.lineNo)!.kind === 'goods');
  let moveId: string | null = null;
  let warehouseId: string | null = r.warehouseId ?? o.warehouse_id;
  const number = await nextNumber(tx, ctx, 'goods_receipt', day);
  const rid = randomUUID(); // phiếu nhận hàng chỉ thêm: biết trước id để gắn vào phiếu nhập kho, rồi chèn một lần
  if (goods.length) {
    if (!warehouseId) warehouseId = ((await tx.query('SELECT id FROM warehouse WHERE is_default AND active')).rows[0]?.id as string | undefined) ?? null;
    if (!warehouseId) throw bad('Chưa chọn kho nhập và tenant chưa có kho mặc định', 'warehouseId');
    const mv = await postMoveSystem(tx, ctx, {
      kind: 'receipt', warehouseId, date: day, reason: `Nhận hàng ${number}`,
      lines: goods.map((x) => { const l = lines.find((y) => y.line_no === x.lineNo)!; return { productId: l.product_id as string, qty: x.qty, unitCost: Number(l.unit_price) }; }),
    }, { type: 'goods_receipt', id: rid });
    moveId = mv.id;
  }
  await tx.query('INSERT INTO goods_receipt (tenant_id, id, number, order_id, warehouse_id, date, stock_move_id, note, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)', [ctx.tenantId, rid, number, id, goods.length ? warehouseId : null, day, moveId, r.note, ctx.userId]);
  for (const [i, x] of r.lines.entries()) {
    const l = lines.find((y) => y.line_no === x.lineNo)!;
    await tx.query('INSERT INTO goods_receipt_line (tenant_id, receipt_id, line_no, order_line_no, qty, unit_cost) VALUES ($1, $2, $3, $4, $5, $6)', [ctx.tenantId, rid, i + 1, x.lineNo, x.qty, Number(l.unit_price)]);
    await tx.query('UPDATE purchase_order_line SET received_qty = received_qty + $3 WHERE order_id = $1 AND line_no = $2', [id, x.lineNo, x.qty]);
  }
  const after = (await tx.query('SELECT qty, received_qty FROM purchase_order_line WHERE order_id = $1', [id])).rows.map((l) => ({ qty: Number(l.qty), receivedQty: Number(l.received_qty) }));
  await setStatus(tx, ctx, id, null, orderStatusAfterReceive(after));
  await audit(tx, ctx, 'procurement', 'po.received', o.number, { receipt: number });
  return getOrder(tx, ctx, id);
}

/** Hoá đơn người bán cho phần đã nhận mà chưa có hoá đơn (ba bên); sinh bút toán Nợ hàng/chi phí + 1331 / Có 331 */
export async function recordBill(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof BillIn>) {
  need(ctx, 'procurement', 'member');
  const b = BillIn.parse(input);
  const o = await lockRow<{ version: number; status: string; number: string; partner_id: string }>(tx, 'purchase_order', id, 'Đơn mua');
  const lines = (await tx.query('SELECT * FROM purchase_order_line WHERE order_id = $1 ORDER BY line_no FOR UPDATE', [id])).rows;
  const errs = checkMatch('bill', toMatch(lines), b.lines);
  if (errs.length) throw matchError('bill', errs);
  const currency = await currencyOf(tx, ctx);
  const day = b.date || ctx.today;
  const priced = b.lines.map((x, i) => {
    const l = lines.find((y) => y.line_no === x.lineNo)!;
    const unitPrice = x.unitPrice ?? Number(l.unit_price);
    return { i, lineNo: x.lineNo, qty: x.qty, unitPrice, ...priceLine({ qty: x.qty, unitPrice, discountPct: 0, vatCode: l.vat_code as string }, currency) };
  });
  const t = sumLines(priced, currency);
  if (!(cmp(t.total, 0) > 0)) throw bad('Hoá đơn có tổng bằng 0', 'lines');
  const terms = (await tx.query('SELECT payment_term_days FROM partner WHERE id = $1', [o.partner_id])).rows[0].payment_term_days as number;
  const number = await nextNumber(tx, ctx, 'vendor_bill', day);
  let bid: string;
  try {
    bid = (await tx.query(
      `INSERT INTO vendor_bill (tenant_id, number, vendor_invoice, order_id, partner_id, date, due_date, net, vat, total, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $11) RETURNING id`,
      [ctx.tenantId, number, b.vendorInvoice, id, o.partner_id, day, b.dueDate ?? dueDate(day, terms), t.net, t.vat, t.total, ctx.userId])).rows[0].id as string;
  } catch (e) {
    if ((e as { constraint?: string }).constraint === 'vendor_bill_tenant_id_partner_id_vendor_invoice_key') throw new AppError('conflict', `Hoá đơn ${b.vendorInvoice} của nhà cung cấp này đã được ghi nhận`);
    throw e;
  }
  for (const p of priced) {
    await tx.query('INSERT INTO vendor_bill_line (tenant_id, bill_id, line_no, order_line_no, qty, unit_price, net, vat, total) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)', [ctx.tenantId, bid, p.i + 1, p.lineNo, p.qty, p.unitPrice, p.net, p.vat, p.total]);
    await tx.query('UPDATE purchase_order_line SET billed_qty = billed_qty + $3 WHERE order_id = $1 AND line_no = $2', [id, p.lineNo, p.qty]);
  }
  await postVendorBill(tx, ctx, bid);
  const priceDiff = priced.some((p) => Number(lines.find((l) => l.line_no === p.lineNo)!.unit_price) !== p.unitPrice);
  await audit(tx, ctx, 'procurement', 'bill.recorded', number, { order: o.number, priceDiff });
  return { ...(await getBill(tx, ctx, bid)), priceDiff };
}

export async function getBill(tx: Tx, ctx: Ctx, id: string) {
  need(ctx, 'procurement', 'viewer');
  if (!uuid.safeParse(id).success) throw new AppError('not_found', 'Hoá đơn mua không tồn tại');
  const b = (await tx.query(
    `SELECT b.*, p.name AS partner_name, o.number AS order_number FROM vendor_bill b JOIN partner p ON p.id = b.partner_id JOIN purchase_order o ON o.id = b.order_id WHERE b.id = $1`, [id])).rows[0];
  if (!b) throw new AppError('not_found', 'Hoá đơn mua không tồn tại');
  const lines = (await tx.query(
    `SELECT l.*, o.name, o.unit, coalesce((SELECT sum(r.qty) FROM purchase_return_line r JOIN purchase_return pr ON pr.id = r.return_id WHERE pr.bill_id = l.bill_id AND r.bill_line_no = l.line_no), 0) AS returned_qty
       FROM vendor_bill_line l JOIN vendor_bill b ON b.id = l.bill_id JOIN purchase_order_line o ON o.order_id = b.order_id AND o.line_no = l.order_line_no
      WHERE l.bill_id = $1 ORDER BY l.line_no`, [id])).rows;
  const payments = (await tx.query('SELECT id, number, date, amount, method FROM vendor_payment WHERE bill_id = $1 ORDER BY date, number', [id])).rows;
  const returns = (await tx.query('SELECT id, number, return_date, total, reason FROM purchase_return WHERE bill_id = $1 ORDER BY return_date, number', [id])).rows;
  return { ...b, lines, payments, returns };
}

export async function listBills(tx: Tx, ctx: Ctx, q: { status?: string; overdue?: boolean }) {
  need(ctx, 'procurement', 'viewer');
  const where: string[] = [];
  const params: unknown[] = [];
  if (q.status) where.push(`b.status = $${params.push(q.status)}`);
  if (q.overdue) where.push(`b.status = 'open' AND b.due_date < $${params.push(ctx.today)}`);
  return (await tx.query(
    `SELECT b.id, b.number, b.vendor_invoice, b.date, b.due_date, b.total, b.paid, b.returned, b.total - b.paid - b.returned AS balance, b.status, p.name AS partner_name
       FROM vendor_bill b JOIN partner p ON p.id = b.partner_id ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY b.due_date, b.number LIMIT 500`, params)).rows;
}

/** Trả tiền một hoá đơn (có thể trả từng phần); Nợ 331 / Có 111-112 */
export async function pay(tx: Tx, ctx: Ctx, billId: string, input: z.input<typeof PaymentIn>) {
  need(ctx, 'procurement', 'manager');
  const p = PaymentIn.parse(input);
  const b = await lockRow<{ version: number; number: string; total: string; paid: string; returned: string; partner_id: string }>(tx, 'vendor_bill', billId, 'Hoá đơn mua');
  const balance = Number(b.total) - Number(b.paid) - Number(b.returned);
  if (cmp(p.amount, balance) > 0) throw new AppError('state', `Số trả vượt số còn nợ (${balance})`);
  const day = p.date || ctx.today;
  const number = await nextNumber(tx, ctx, 'vendor_payment', day);
  const pid = (await tx.query(
    'INSERT INTO vendor_payment (tenant_id, number, bill_id, partner_id, date, amount, method, note, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id',
    [ctx.tenantId, number, billId, b.partner_id, day, p.amount, p.method, p.note, ctx.userId])).rows[0].id as string;
  const paid = toNumber(add(b.paid, p.amount));
  await tx.query('UPDATE vendor_bill SET paid = $2, status = $3, version = version + 1, updated_at = now(), updated_by = $4 WHERE id = $1', [billId, paid, cmp(toNumber(add(paid, b.returned)), b.total) === 0 ? 'paid' : 'open', ctx.userId]);
  await postVendorPayment(tx, ctx, pid);
  await audit(tx, ctx, 'procurement', 'bill.paid', b.number, { amount: p.amount });
  return getBill(tx, ctx, billId);
}

/** Công nợ phải trả: hoá đơn còn nợ theo nhà cung cấp, kèm số quá hạn */
export async function payables(tx: Tx, ctx: Ctx) {
  need(ctx, 'procurement', 'viewer');
  return (await tx.query(
    `SELECT p.id AS partner_id, p.code, p.name, count(*)::int AS bills, sum(b.total - b.paid - b.returned) AS balance,
            coalesce(sum(b.total - b.paid - b.returned) FILTER (WHERE b.due_date < $1), 0) AS overdue
       FROM vendor_bill b JOIN partner p ON p.id = b.partner_id WHERE b.status = 'open' GROUP BY p.id, p.code, p.name ORDER BY balance DESC`, [ctx.today])).rows;
}

export async function setApprovalLimit(tx: Tx, ctx: Ctx, limit: number) {
  need(ctx, 'procurement', 'manager');
  if (!(limit >= 0)) throw bad('Hạn mức phải từ 0', 'limit');
  await tx.query('UPDATE business_settings SET po_approval_limit = $1, version = version + 1', [limit]);
  await audit(tx, ctx, 'procurement', 'settings.limit', String(limit));
  return { approvalLimit: limit };
}
