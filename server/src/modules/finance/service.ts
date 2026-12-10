// Tài chính (thu): hàng đợi lập hoá đơn, hoá đơn (nháp → phát hành → thu một phần → đã thu, hoặc huỷ), phiếu thu.
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError, fromPg } from '../../errors';
import { audit, checkVersion, emit, lockRow, need, needPerm, nextNumber } from '../../platform/core';
import { add, cmp, money, prorate, sign, sub, sumOf, toNumber } from '../../platform/decimal.js';
import { priceLine, sumLines } from '../../platform/money';
import { agingBucket } from '../../../../src/modules/finance/logic.js';
import { snapshotBuyer } from '../master/partner';
import { priceFor } from '../master/product';
import { gate } from './approvals';
import { postInvoice, postInvoiceVoid, postReceipt, postReceiptReversal } from './ledger';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const amount = z.union([z.number().positive(), z.string().regex(/^\d+(\.\d{1,2})?$/)]);
/**
 * Phiếu thu: một hoá đơn (invoiceId + amount, như API cũ) hoặc phân bổ vào nhiều hoá đơn của cùng khách
 * (partnerId + amount + allocations). Phần chưa phân bổ là khách trả trước (Report P0 #6).
 */
export const ReceiptIn = z.object({
  invoiceId: z.string().uuid().optional(),
  partnerId: z.string().uuid().optional(),
  currency: z.string().length(3).optional(),
  date: date.optional(),
  amount,
  method: z.enum(['cash', 'bank', 'card', 'other']).default('bank'),
  fxRate: z.number().positive().optional(),
  ref: z.string().max(100).default(''), // 0012: số tham chiếu ngân hàng / chứng từ của khách
  externalRef: z.string().trim().min(1).max(64).optional(),
  allocations: z.array(z.object({ invoiceId: z.string().uuid(), amount })).min(1).optional(),
}).refine((r) => !!r.invoiceId !== !!r.allocations, { message: 'Cần invoiceId hoặc allocations (một trong hai)' });
/** Hoá đơn lập tay (0012): không từ đơn bán (dịch vụ, phí, bán lẻ ngoài luồng) */
const InvoiceLineIn = z.object({
  productId: z.string().uuid().optional(),
  name: z.string().trim().min(1).optional(),
  unit: z.string().optional(),
  qty: z.number().positive(),
  unitPrice: z.number().min(0).optional(),
  discountPct: z.number().min(0).max(100).default(0),
  vatCode: z.enum(['exempt', '0', '5', '8', '10']).optional(),
});
export const InvoiceIn = z.object({
  partnerId: z.string().uuid(),
  currency: z.string().length(3).optional(),
  ownerId: z.string().uuid().nullish(),
  contactName: z.string().max(200).default(''),
  dealRef: z.string().max(64).nullish(),
  externalRef: z.string().trim().min(1).max(64).optional(),
  lines: z.array(InvoiceLineIn).min(1),
});
export const InvoicePatch = z.object({ version: z.number().int(), contactName: z.string().max(200).optional(), lines: z.array(InvoiceLineIn).min(1).optional() });
export const ReverseIn = z.object({ reason: z.string().trim().min(3), date: date.optional() });
export const VoidIn = z.object({ reason: z.string().trim().min(3), version: z.number().int() });

interface InvoiceRow {
  id: string;
  number: string | null;
  status: string;
  order_id: string | null;
  partner_id: string;
  currency: string;
  net: number;
  total: number;
  paid_amount: number;
  payment_term_days: number;
  version: number;
  [k: string]: unknown;
}

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 864e5);

/** Số còn phải thu = tổng − đã thu − đã cấn trừ; hoá đơn điều chỉnh giảm: số chưa cấn trừ, mang dấu âm (khách được trừ) */
export function openAmount(inv: InvoiceRow) {
  const left = sub(sub(inv.total, inv.paid_amount), (inv.credited_amount as number | undefined) ?? 0);
  return money(inv.kind === 'adjust_down' ? sub(0, left) : left, inv.currency);
}
/** Trạng thái thu theo (đã thu + đã cấn trừ) */
export const settleStatus = (settled: Parameters<typeof cmp>[0], total: Parameters<typeof cmp>[0]) => (cmp(settled, 0) === 0 ? 'issued' : cmp(settled, total) >= 0 ? 'paid' : 'partial');

/** Hoá đơn kèm số còn phải thu, quá hạn hay chưa, số ngày quá hạn và nhóm tuổi nợ (tính khi đọc, không lưu) */
export function withBalance(inv: InvoiceRow, today: string) {
  const balance = openAmount(inv);
  const open = ['issued', 'partial'].includes(inv.status) && inv.kind !== 'adjust_info';
  const daysOverdue = open && inv.due_date ? Math.max(0, dayDiff(today, inv.due_date as string)) : 0;
  return { ...inv, balance, overdue: daysOverdue > 0, daysOverdue, aging: open ? (agingBucket(daysOverdue) as string) : null };
}

/** Consumer finance.invoice-queue: đơn giao đủ vào hàng "sẵn sàng lập hoá đơn" (gọi lại nhiều lần vẫn một dòng) */
export async function queueDeliveredOrder(tx: Tx, ctx: Ctx, orderId: string) {
  await tx.query('INSERT INTO invoice_queue (tenant_id, order_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [ctx.tenantId, orderId]);
}

export async function listQueue(tx: Tx, ctx: Ctx) {
  need(ctx, 'finance', 'viewer');
  const rows = (await tx.query(`SELECT q.order_id, q.queued_at, o.number AS order_number, o.partner_id, o.total, o.currency,
      coalesce(o.external_ref, o.id::text) AS order_ref, p.name AS partner_name, coalesce(p.external_ref, p.code) AS partner_ref, u.code AS owner_code, o.contact_name, o.deal_ref
    FROM invoice_queue q JOIN sales_order o ON o.id = q.order_id JOIN partner p ON p.id = o.partner_id LEFT JOIN app_user u ON u.id = o.owner_id
    WHERE q.invoice_id IS NULL ORDER BY q.queued_at`)).rows;
  // dòng đơn (số đã giao) để giao diện dựng hoá đơn nháp trước khi server trả về
  const lines = rows.length ? (await tx.query(`SELECT l.order_id, l.line_no, l.name, l.unit, l.qty, l.delivered_qty, l.unit_price, l.discount_pct, l.vat_code, coalesce(pr.external_ref, pr.code) AS product_ref
    FROM sales_order_line l LEFT JOIN product pr ON pr.id = l.product_id WHERE l.order_id = ANY($1) ORDER BY l.line_no`, [rows.map((r) => r.order_id)])).rows : [];
  return rows.map((r) => ({ ...r, lines: lines.filter((l) => l.order_id === r.order_id) }));
}

/**
 * Hoá đơn nháp từ đơn: số lượng là số đã giao chưa lập hoá đơn, giá và thuế chụp từ dòng đơn.
 * Chế độ one_per_order (mặc định): chỉ đơn đã giao đủ, một đơn một hoá đơn (CSDL chặn bằng VV013).
 * Chế độ many_to_many / pos (Q13): lập hoá đơn nhiều lần cho phần đã giao; CSDL giữ tổng đã lập ≤ đã giao.
 */
export async function invoiceFromOrder(tx: Tx, ctx: Ctx, orderId: string, opts: { externalRef?: string } = {}) {
  need(ctx, 'finance', 'member');
  const o = await lockRow<{ id: string; status: string; partner_id: string; currency: string; fx_rate: number; number: string; owner_id: string; contact_name: string; deal_ref: string | null }>(tx, 'sales_order', orderId, 'Đơn bán');
  const mode = (await tx.query('SELECT invoice_order_mode FROM business_settings')).rows[0].invoice_order_mode as string;
  if (mode === 'one_per_order' && o.status !== 'delivered') throw new AppError('state', 'Chỉ lập hoá đơn cho đơn đã giao đủ');
  if (mode !== 'one_per_order' && !['delivering', 'delivered'].includes(o.status)) throw new AppError('state', 'Chỉ lập hoá đơn cho phần đã giao');
  const partner = (await tx.query('SELECT payment_term_days FROM partner WHERE id = $1', [o.partner_id])).rows[0];
  const src = (await tx.query(`SELECT l.*, l.delivered_qty - coalesce((SELECT sum(il.qty) FROM invoice_line il JOIN invoice i ON i.id = il.invoice_id
       WHERE il.order_line_id = l.id AND i.kind = 'original' AND i.status NOT IN ('void', 'cancelled')), 0) AS to_invoice
    FROM sales_order_line l WHERE l.order_id = $1 ORDER BY l.line_no`, [orderId])).rows.filter((l) => cmp(l.to_invoice, 0) > 0);
  if (!src.length) throw new AppError('conflict', `Đơn ${o.number} đã có hoá đơn cho toàn bộ số đã giao`);
  const lines = src.map((l, i) => {
    const base = { lineNo: i + 1, orderLineId: l.id, productId: l.product_id, name: l.name, unit: l.unit, qty: l.to_invoice, unitPrice: l.unit_price, discountPct: l.discount_pct, vatCode: l.vat_code };
    return { ...base, ...priceLine(base, o.currency) };
  });
  const t = sumLines(lines, o.currency);
  let id: string;
  try {
    await tx.query('SAVEPOINT inv');
    id = (await tx.query(
      `INSERT INTO invoice (tenant_id, order_id, partner_id, payment_term_days, currency, fx_rate, net, vat, total, created_by, updated_by, owner_id, contact_name, deal_ref, external_ref)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10, $11, $12, $13, $14) RETURNING id`,
      [ctx.tenantId, orderId, o.partner_id, partner.payment_term_days, o.currency, o.fx_rate, t.net, t.vat, t.total, ctx.userId, o.owner_id, o.contact_name ?? '', o.deal_ref ?? null, opts.externalRef ?? null],
    )).rows[0].id;
    await tx.query('RELEASE SAVEPOINT inv');
  } catch (e) {
    await tx.query('ROLLBACK TO SAVEPOINT inv');
    const err = fromPg(e);
    if (err?.code === 'conflict') throw new AppError('conflict', `Đơn ${o.number} đã có hoá đơn`);
    throw err || e;
  }
  for (const l of lines) {
    await tx.query(
      `INSERT INTO invoice_line (tenant_id, invoice_id, line_no, order_line_id, product_id, name, unit, qty, unit_price, discount_pct, vat_code, vat_rate, net, vat, total)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [ctx.tenantId, id, l.lineNo, l.orderLineId, l.productId, l.name, l.unit, l.qty, l.unitPrice, l.discountPct, l.vatCode, l.vatRate, l.net, l.vat, l.total],
    );
  }
  await tx.query('UPDATE invoice_queue SET invoice_id = $2 WHERE order_id = $1', [orderId, id]);
  await audit(tx, ctx, 'finance', 'invoice.drafted', o.number);
  return getInvoice(tx, ctx, id);
}

/** Dòng hoá đơn lập tay: sản phẩm cho tên, đơn vị, giá, thuế suất mặc định */
async function priceInvoiceLines(tx: Tx, ctx: Ctx, input: z.output<typeof InvoiceLineIn>[], currency: string, partnerId: string, date: string) {
  const lines = [];
  for (const [i, l] of input.entries()) {
    const p = l.productId ? (await tx.query('SELECT * FROM product WHERE id = $1', [l.productId])).rows[0] : null;
    if (l.productId && !p) throw new AppError('invalid', 'Sản phẩm không tồn tại', { field: `lines.${i}.productId` });
    const name = l.name ?? p?.name;
    const unitPrice = l.unitPrice ?? (p ? (await priceFor(tx, ctx, { productId: p.id, partnerId, qty: l.qty, currency, date })).unitPrice ?? p.unit_price : undefined);
    if (!name || unitPrice === undefined) throw new AppError('invalid', 'Dòng thiếu tên hoặc đơn giá', { field: `lines.${i}` });
    const base = { lineNo: i + 1, orderLineId: null, productId: l.productId ?? null, name, unit: l.unit ?? p?.unit ?? '', qty: l.qty, unitPrice, discountPct: l.discountPct, vatCode: l.vatCode ?? p?.vat_code ?? '10' };
    lines.push({ ...base, ...priceLine(base, currency) });
  }
  return lines;
}
async function insertInvoiceLines(tx: Tx, ctx: Ctx, id: string, lines: Awaited<ReturnType<typeof priceInvoiceLines>>) {
  for (const l of lines) {
    await tx.query(
      `INSERT INTO invoice_line (tenant_id, invoice_id, line_no, order_line_id, product_id, name, unit, qty, unit_price, discount_pct, vat_code, vat_rate, net, vat, total)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [ctx.tenantId, id, l.lineNo, l.orderLineId, l.productId, l.name, l.unit, l.qty, l.unitPrice, l.discountPct, l.vatCode, l.vatRate, l.net, l.vat, l.total],
    );
  }
}

/** Hoá đơn nháp lập tay (0012): không gắn đơn bán; người bán (ownerId) để CRM tính hoa hồng */
export async function createInvoice(tx: Tx, ctx: Ctx, input: z.input<typeof InvoiceIn>) {
  need(ctx, 'finance', 'member');
  const v = InvoiceIn.parse(input);
  const partner = (await tx.query('SELECT payment_term_days FROM partner WHERE id = $1', [v.partnerId])).rows[0];
  if (!partner) throw new AppError('invalid', 'Khách hàng không tồn tại', { field: 'partnerId' });
  const tenant = (await tx.query('SELECT currency FROM tenant WHERE id = $1', [ctx.tenantId])).rows[0];
  const currency = v.currency || tenant.currency;
  const fx = await resolveFx(tx, ctx, currency, ctx.today, 'receivable');
  const lines = await priceInvoiceLines(tx, ctx, v.lines, currency, v.partnerId, ctx.today);
  const t = sumLines(lines, currency);
  const id = (await tx.query(
    `INSERT INTO invoice (tenant_id, partner_id, payment_term_days, currency, fx_rate, net, vat, total, created_by, updated_by, owner_id, contact_name, deal_ref, external_ref)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9, $10, $11, $12, $13) RETURNING id`,
    [ctx.tenantId, v.partnerId, partner.payment_term_days, currency, fx.fxRate, t.net, t.vat, t.total, ctx.userId, v.ownerId ?? null, v.contactName, v.dealRef ?? null, v.externalRef ?? null],
  )).rows[0].id;
  await insertInvoiceLines(tx, ctx, id, lines);
  await audit(tx, ctx, 'finance', 'invoice.drafted', id);
  return getInvoice(tx, ctx, id);
}

/** Sửa hoá đơn nháp (0012): người liên hệ, thay toàn bộ dòng */
export async function updateInvoice(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof InvoicePatch>) {
  need(ctx, 'finance', 'member');
  const v = InvoicePatch.parse(input);
  const inv = await lockRow<InvoiceRow>(tx, 'invoice', id, 'Hoá đơn');
  checkVersion(inv, v.version);
  if (inv.status !== 'draft') throw new AppError('state', 'Chỉ sửa được hoá đơn nháp');
  let t = { net: inv.net, vat: inv.vat, total: inv.total } as Record<string, unknown>;
  if (v.lines) {
    if (inv.order_id) throw new AppError('state', 'Hoá đơn lập từ đơn bán: dòng theo số đã giao, không sửa tay');
    const lines = await priceInvoiceLines(tx, ctx, v.lines, inv.currency, inv.partner_id, ctx.today);
    t = sumLines(lines, inv.currency);
    await tx.query('SELECT draft_invoice_lines_delete($1)', [id]);
    await insertInvoiceLines(tx, ctx, id, lines);
  }
  await tx.query('UPDATE invoice SET contact_name = $2, net = $3, vat = $4, total = $5, version = version + 1, updated_at = now(), updated_by = $6 WHERE id = $1',
    [id, v.contactName ?? inv.contact_name, t.net, t.vat, t.total, ctx.userId]);
  await audit(tx, ctx, 'finance', 'invoice.updated', id);
  return getInvoice(tx, ctx, id);
}

export async function getInvoice(tx: Tx, ctx: Ctx, id: string) {
  need(ctx, 'finance', 'viewer');
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError('not_found', 'Hoá đơn không tồn tại');
  const inv = (await tx.query(`${INVOICE_SELECT} WHERE i.id = $1`, [id])).rows[0];
  if (!inv) throw new AppError('not_found', 'Hoá đơn không tồn tại');
  return (await invoiceDetails(tx, ctx, [inv]))[0];
}

/** Hoá đơn kèm mã/tên khách, mã người bán, mã và số đơn nguồn (giao diện dùng mã, không dùng uuid) */
const INVOICE_SELECT = `SELECT i.*, p.code AS partner_code, coalesce(p.external_ref, p.code) AS partner_ref, p.name AS partner_name, u.code AS owner_code,
    o.number AS order_number, coalesce(o.external_ref, o.id::text) AS order_ref
  FROM invoice i JOIN partner p ON p.id = i.partner_id LEFT JOIN app_user u ON u.id = i.owner_id LEFT JOIN sales_order o ON o.id = i.order_id`;

/** Dòng và phiếu thu (kể cả phiếu đảo) của một loạt hoá đơn */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- dòng CSDL, như getInvoice cũ
async function invoiceDetails(tx: Tx, ctx: Ctx, rows: InvoiceRow[]): Promise<any[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const lines = (await tx.query('SELECT l.*, p.code AS product_code, coalesce(p.external_ref, p.code) AS product_ref FROM invoice_line l LEFT JOIN product p ON p.id = l.product_id WHERE l.invoice_id = ANY($1) ORDER BY l.line_no', [ids])).rows;
  const receipts = (await tx.query(`SELECT r.id, r.number, r.date, r.amount, r.method, r.ref, r.kind, r.reversal_of, r.external_ref, r.currency, r.invoice_id, u.code AS created_by_code
    FROM receipt r LEFT JOIN app_user u ON u.id = r.created_by WHERE r.invoice_id = ANY($1) ORDER BY r.date, r.number`, [ids])).rows;
  return rows.map((r) => ({ ...withBalance(r, ctx.today), lines: lines.filter((l) => l.invoice_id === r.id), receipts: receipts.filter((x) => x.invoice_id === r.id) }));
}

export async function listInvoices(tx: Tx, ctx: Ctx, q: { status?: string; overdue?: boolean; partnerId?: string; full?: boolean }) {
  need(ctx, 'finance', 'viewer');
  const params: unknown[] = [];
  const where: string[] = [];
  if (q.status) where.push(`i.status = $${params.push(q.status)}`);
  if (q.partnerId) where.push(`i.partner_id = $${params.push(q.partnerId)}`);
  if (q.overdue) where.push(`i.status IN ('issued', 'partial') AND i.due_date < $${params.push(ctx.today)}::date`);
  const rows = (await tx.query(`${INVOICE_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY coalesce(i.issue_date, i.created_at::date) DESC, i.number DESC NULLS FIRST LIMIT ${q.full ? 1000 : 200}`, params)).rows;
  return q.full ? invoiceDetails(tx, ctx, rows) : rows.map((r) => withBalance(r, ctx.today));
}

/** Phát hành: cấp số HD-, ngày phát hành, hạn thanh toán theo điều khoản; phát finance.invoice.issued (hoá đơn điện tử nghe sự kiện này) */
export async function issueInvoice(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  needPerm(ctx, 'finance.invoices.issue', 'manager');
  const inv = await lockRow<InvoiceRow>(tx, 'invoice', id, 'Hoá đơn');
  checkVersion(inv, version);
  if (inv.status !== 'draft') throw new AppError('state', 'Chỉ phát hành được hoá đơn nháp');
  const issueDate = ctx.today;
  if (inv.kind !== 'original') needPerm(ctx, 'finance.invoices.void', 'manager'); // điều chỉnh/thay thế: quyền như huỷ
  const pend = await gate(tx, ctx, 'invoice_issue', id, Number(inv.total_base ?? inv.total), (inv.number as string | null) ?? null, { branchId: inv.branch_id as string | null });
  if (pend) return pend as never; // chờ duyệt: trả dấu hiệu, không ném lỗi (ném lỗi sẽ huỷ yêu cầu vừa tạo)
  const number = await nextNumber(tx, ctx, 'invoice', issueDate, inv.branch_id as string | null);
  const due = addDays(issueDate, inv.payment_term_days);
  // ngoại tệ: tỷ giá ngày phát hành (Q4: phải thu dùng loại mặc định của tenant); CSDL tính *_base
  // chưa có tỷ giá ngày phát hành trong bảng thì giữ tỷ giá đã chụp từ đơn
  const rate = await resolveFx(tx, ctx, inv.currency, issueDate, 'receivable').catch(() => ({ fxRate: inv.fx_rate as number, fxRateId: null }));
  await tx.query("UPDATE invoice SET status = 'issued', number = $2, issue_date = $3, due_date = $4, fx_rate = $6, fx_rate_id = $7, version = version + 1, updated_at = now(), updated_by = $5 WHERE id = $1", [id, number, issueDate, due, ctx.userId, rate.fxRate, rate.fxRateId]);
  await postInvoice(tx, ctx, id);
  await snapshotBuyer(tx, ctx, id, inv.partner_id, (inv.contact_name as string) || '');
  if (inv.kind === 'replace') await replaceOriginal(tx, ctx, inv.original_invoice_id as string, number);
  if (inv.kind === 'adjust_down') await creditOriginal(tx, ctx, id, inv.original_invoice_id as string);
  await emit(tx, ctx, 'finance.invoice.issued', { invoiceId: id, number, orderId: inv.order_id, total: inv.total, currency: inv.currency });
  await audit(tx, ctx, 'finance', 'invoice.issued', number);
  return getInvoice(tx, ctx, id);
}

/**
 * Huỷ hoá đơn chưa thu tiền; đơn được lập hoá đơn lại (chỉ mục duy nhất bỏ qua hoá đơn huỷ).
 * Nháp → 'cancelled' (giữ lại, không số); đã phát hành → 'void' (CSDL chặn nếu đã gửi CQT: phải điều chỉnh/thay thế).
 */
export async function voidInvoice(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof VoidIn>) {
  needPerm(ctx, 'finance.invoices.void', 'manager');
  const v = VoidIn.parse(input);
  const inv = await lockRow<InvoiceRow>(tx, 'invoice', id, 'Hoá đơn');
  checkVersion(inv, v.version);
  if (!['draft', 'issued'].includes(inv.status) || inv.paid_amount > 0) throw new AppError('state', 'Hoá đơn đã thu tiền không huỷ được');
  if (inv.status === 'draft') {
    await tx.query("UPDATE invoice SET status = 'cancelled', void_reason = $2, version = version + 1, updated_at = now(), updated_by = $3 WHERE id = $1", [id, v.reason, ctx.userId]);
    if (inv.order_id) await tx.query('UPDATE invoice_queue SET invoice_id = NULL WHERE order_id = $1', [inv.order_id]);
    await audit(tx, ctx, 'finance', 'invoice.cancelled', inv.order_id || id, { reason: v.reason });
    return getInvoice(tx, ctx, id);
  }
  if (inv.einvoice_ref) throw new AppError('state', 'Hoá đơn đã gửi CQT: lập hoá đơn điều chỉnh hoặc thay thế, không huỷ');
  const pend = await gate(tx, ctx, 'invoice_void', id, Number(inv.total_base ?? inv.total), inv.number as string | null, { branchId: inv.branch_id as string | null });
  if (pend) return pend as never;
  await tx.query("UPDATE invoice SET status = 'void', void_reason = $2, version = version + 1, updated_at = now(), updated_by = $3 WHERE id = $1", [id, v.reason, ctx.userId]);
  await postInvoiceVoid(tx, ctx, id, ctx.today);
  if (inv.order_id) await tx.query('UPDATE invoice_queue SET invoice_id = NULL WHERE order_id = $1', [inv.order_id]);
  await emit(tx, ctx, 'finance.invoice.voided', { invoiceId: id, number: inv.number, reason: v.reason });
  await audit(tx, ctx, 'finance', 'invoice.voided', inv.number as string, { reason: v.reason });
  return getInvoice(tx, ctx, id);
}

/** Tỷ giá cho chứng từ ngoại tệ: client đưa thì dùng, không thì tra bảng tỷ giá (VCB/sửa tay) theo loại mặc định của tenant (Q4, E2) */
export async function resolveFx(tx: Tx, ctx: Ctx, currency: string, when: string, side: 'receivable' | 'payable', given?: number) {
  const t = (await tx.query('SELECT t.currency, s.fx_kind_receivable, s.fx_kind_payable FROM tenant t JOIN business_settings s ON s.tenant_id = t.id')).rows[0];
  if (currency === t.currency) return { fxRate: 1, fxRateId: null as number | null };
  if (given) return { fxRate: given, fxRateId: null };
  const kind = side === 'receivable' ? t.fx_kind_receivable : t.fx_kind_payable;
  const r = (await tx.query('SELECT id, rate FROM fx_rate_at($1, $2, $3)', [currency, when, kind])).rows[0];
  if (!r?.id) throw new AppError('invalid', `Chưa có tỷ giá ${currency} (${kind}) ngày ${when}`, { field: 'fxRate' });
  return { fxRate: r.rate as number, fxRateId: Number(r.id) };
}

/** Hoá đơn thay thế phát hành: hoá đơn gốc → 'replaced', đảo bút toán của hoá đơn gốc (CSDL chặn nếu gốc đã thu) */
async function replaceOriginal(tx: Tx, ctx: Ctx, originalId: string, by: string) {
  const o = await lockRow<InvoiceRow>(tx, 'invoice', originalId, 'Hoá đơn gốc');
  if (o.status !== 'issued') throw new AppError('state', `Hoá đơn ${o.number} đã thu tiền: đảo phiếu thu trước khi thay thế`);
  await tx.query("UPDATE invoice SET status = 'replaced', version = version + 1, updated_at = now(), updated_by = $2 WHERE id = $1", [originalId, ctx.userId]);
  await postInvoiceVoid(tx, ctx, originalId, ctx.today, `Bị thay thế bởi ${by}`);
  await emit(tx, ctx, 'finance.invoice.replaced', { invoiceId: originalId, number: o.number, by });
}

/** Hoá đơn điều chỉnh giảm phát hành: cấn trừ ngay vào số còn phải thu của hoá đơn gốc; phần dư chờ cấn trừ/hoàn tiền */
async function creditOriginal(tx: Tx, ctx: Ctx, creditId: string, originalId: string) {
  const o = await lockRow<InvoiceRow>(tx, 'invoice', originalId, 'Hoá đơn gốc');
  const c = (await tx.query('SELECT * FROM invoice WHERE id = $1', [creditId])).rows[0] as InvoiceRow;
  if (!['issued', 'partial'].includes(o.status)) return;
  const open = openAmount(o);
  const amt = cmp(open, c.total) < 0 ? open : money(c.total, c.currency);
  if (cmp(amt, 0) <= 0) return;
  await tx.query('INSERT INTO invoice_credit (tenant_id, credit_invoice_id, invoice_id, amount, created_by) VALUES ($1, $2, $3, $4, $5)', [ctx.tenantId, creditId, originalId, amt, ctx.userId]);
  for (const x of [o, c]) {
    const credited = money(add((x.credited_amount as number) ?? 0, amt), x.currency);
    await tx.query('UPDATE invoice SET credited_amount = $2, status = $3, version = version + 1, updated_at = now(), updated_by = $4 WHERE id = $1',
      [x.id, credited, settleStatus(add(x.paid_amount, credited), x.total), ctx.userId]);
  }
}

/** Cộng/trừ số đã thu của một hoá đơn, đặt lại trạng thái thu, phát sự kiện */
async function applyToInvoice(tx: Tx, ctx: Ctx, inv: InvoiceRow, delta: number | string, ev: Record<string, unknown>) {
  const paid = money(add(inv.paid_amount, delta), inv.currency);
  const status = settleStatus(add(paid, (inv.credited_amount as number | undefined) ?? 0), inv.total);
  await tx.query('UPDATE invoice SET paid_amount = $2, status = $3, version = version + 1, updated_at = now(), updated_by = $4 WHERE id = $1', [inv.id, paid, status, ctx.userId]);
  if (status === 'paid' && inv.status !== 'paid') await emit(tx, ctx, 'finance.invoice.paid', { invoiceId: inv.id, number: inv.number });
  if (sign(delta) < 0) await emit(tx, ctx, 'finance.payment.reversed', { ...ev, invoiceId: inv.id, invoiceNumber: inv.number, amount: toNumber(delta) });
  return status;
}

/**
 * Phiếu thu: một hoá đơn hoặc phân bổ nhiều hoá đơn của cùng khách; mỗi phần không vượt số còn phải thu của hoá đơn đó.
 * net (phần chưa VAT, CRM tính hoa hồng) theo tỷ lệ net/total của từng hoá đơn. Ngoại tệ: tỷ giá ngày thu (CSDL tính *_base).
 */
export async function recordReceipt(tx: Tx, ctx: Ctx, input: z.input<typeof ReceiptIn>) {
  need(ctx, 'finance', 'member');
  const r = ReceiptIn.parse(input);
  const wanted = r.allocations ?? [{ invoiceId: r.invoiceId as string, amount: r.amount }];
  const invoices: InvoiceRow[] = [];
  // khoá hoá đơn theo thứ tự id để hai phiếu thu đồng thời không khoá chéo
  for (const id of [...new Set(wanted.map((a) => a.invoiceId))].sort()) invoices.push(await lockRow<InvoiceRow>(tx, 'invoice', id, 'Hoá đơn'));
  if (invoices.length !== wanted.length) throw new AppError('invalid', 'Một hoá đơn xuất hiện hai lần trong phân bổ', { field: 'allocations' });
  const first = invoices[0];
  const partnerId = r.partnerId ?? first.partner_id;
  const currency = r.currency ?? first.currency;
  const when = r.date || ctx.today;
  if (when > ctx.today) throw new AppError('invalid', 'Ngày thu ở tương lai', { field: 'date' });
  const total = money(r.amount, currency);
  const allocs = wanted.map((a, i) => {
    const inv = invoices.find((x) => x.id === a.invoiceId) as InvoiceRow;
    const field = r.allocations ? `allocations.${i}` : 'invoiceId';
    if (inv.partner_id !== partnerId || inv.currency !== currency) throw new AppError('invalid', 'Hoá đơn khác khách hàng hoặc khác tiền tệ của phiếu thu', { field });
    if (!['issued', 'partial'].includes(inv.status)) throw new AppError('state', 'Chỉ thu tiền cho hoá đơn đã phát hành');
    const amt = money(a.amount, currency);
    const balance = openAmount(inv);
    if (amt <= 0 || cmp(amt, balance) > 0) throw new AppError('invalid', 'Số tiền vượt số còn phải thu', { field: r.allocations ? `${field}.amount` : 'amount', balance });
    if (when < (inv.issue_date as string)) throw new AppError('invalid', 'Ngày thu trước ngày phát hành hoá đơn', { field: 'date', issueDate: inv.issue_date });
    return { inv, amount: amt, net: prorate(amt, inv.net, inv.total, currency) };
  });
  if (cmp(sumOf(allocs, 'amount'), total) > 0) throw new AppError('invalid', 'Tổng phân bổ vượt số tiền phiếu thu', { field: 'allocations' });
  const fx = await resolveFx(tx, ctx, currency, when, 'receivable', r.fxRate);
  const net = money(sumOf(allocs, 'net'), currency);
  const number = await nextNumber(tx, ctx, 'receipt', when, first.branch_id as string | null);
  const rec = (await tx.query(
    `INSERT INTO receipt (tenant_id, number, invoice_id, partner_id, date, amount, net, method, currency, fx_rate, fx_rate_id, created_by, ref, external_ref)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id, amount_base`,
    [ctx.tenantId, number, r.invoiceId ?? null, partnerId, when, total, net, r.method, currency, fx.fxRate, fx.fxRateId, ctx.userId, r.ref, r.externalRef ?? null],
  )).rows[0];
  for (const a of allocs) {
    await tx.query('INSERT INTO receipt_allocation (tenant_id, receipt_id, invoice_id, amount) VALUES ($1, $2, $3, $4)', [ctx.tenantId, rec.id, a.inv.id, a.amount]);
    await emit(tx, ctx, 'finance.payment.recorded', { receiptId: rec.id, number, invoiceId: a.inv.id, invoiceNumber: a.inv.number, orderId: a.inv.order_id, amount: a.amount, net: a.net, currency, date: when });
    await applyToInvoice(tx, ctx, a.inv, a.amount, {});
  }
  await postReceipt(tx, ctx, rec.id);
  await audit(tx, ctx, 'finance', 'payment.recorded', number, { invoices: allocs.map((a) => a.inv.number), amount: total });
  const receipt = { id: rec.id, number, date: when, amount: total, net, method: r.method, ref: r.ref, external_ref: r.externalRef ?? null, unallocated: money(sub(total, sumOf(allocs, 'amount')), currency) };
  return { receipt, invoice: await getInvoice(tx, ctx, first.id) };
}

/**
 * Huỷ phiếu thu (E4): không sửa phiếu cũ, lập phiếu đảo số âm trỏ phiếu gốc, đảo đúng từng dòng phân bổ;
 * hoá đơn lùi trạng thái thu (đã thu → thu một phần → chưa thu). Ngày phiếu đảo phải trong kỳ mở.
 */
export async function reverseReceipt(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof ReverseIn>) {
  needPerm(ctx, 'finance.payments.reverse', 'manager');
  const v = ReverseIn.parse(input);
  // phiếu thu chỉ đọc (erp_app không có quyền khoá dòng); hai lần đảo đồng thời bị chỉ mục duy nhất receipt_reversed_once chặn
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError('not_found', 'Phiếu thu không tồn tại');
  const orig = (await tx.query('SELECT * FROM receipt WHERE id = $1', [id])).rows[0] as { id: string; number: string; kind: string; date: string; branch_id: string | null } | undefined;
  if (!orig) throw new AppError('not_found', 'Phiếu thu không tồn tại');
  if (orig.kind !== 'normal') throw new AppError('state', 'Không đảo một phiếu đảo');
  if ((await tx.query('SELECT 1 FROM receipt WHERE reversal_of = $1', [id])).rowCount) throw new AppError('conflict', `Phiếu ${orig.number} đã được đảo`);
  const when = v.date || ctx.today;
  if (when < orig.date || when > ctx.today) throw new AppError('invalid', 'Ngày phiếu đảo phải từ ngày phiếu gốc đến hôm nay', { field: 'date' });
  const allocs = (await tx.query('SELECT invoice_id, amount FROM receipt_allocation WHERE receipt_id = $1 ORDER BY invoice_id', [id])).rows;
  const invoices: InvoiceRow[] = [];
  for (const a of allocs) invoices.push(await lockRow<InvoiceRow>(tx, 'invoice', a.invoice_id, 'Hoá đơn'));
  const number = await nextNumber(tx, ctx, 'receipt', when, orig.branch_id);
  const rec = (await tx.query(
    `INSERT INTO receipt (tenant_id, number, invoice_id, partner_id, date, amount, net, method, currency, fx_rate, fx_rate_id, kind, reversal_of, reason, created_by)
     SELECT tenant_id, $2, invoice_id, partner_id, $3, -amount, -net, method, currency, fx_rate, fx_rate_id, 'reversal', id, $4, $5 FROM receipt WHERE id = $1 RETURNING id`,
    [id, number, when, v.reason, ctx.userId],
  )).rows[0];
  for (const [i, a] of allocs.entries()) {
    const neg = toNumber(sub(0, a.amount));
    await tx.query('INSERT INTO receipt_allocation (tenant_id, receipt_id, invoice_id, amount) VALUES ($1, $2, $3, $4)', [ctx.tenantId, rec.id, a.invoice_id, neg]);
    await applyToInvoice(tx, ctx, invoices[i], neg, { receiptId: rec.id, number, reversalOf: orig.number });
  }
  await postReceiptReversal(tx, ctx, rec.id);
  await audit(tx, ctx, 'finance', 'payment.reversed', number, { original: orig.number, reason: v.reason });
  return { receipt: (await tx.query('SELECT * FROM receipt WHERE id = $1', [rec.id])).rows[0], invoices: await Promise.all(invoices.map((x) => getInvoice(tx, ctx, x.id))) };
}

/** Công nợ phải thu theo khách hàng và nhóm tuổi nợ */
export async function receivables(tx: Tx, ctx: Ctx) {
  need(ctx, 'finance', 'viewer');
  const rows = (await tx.query(`SELECT i.*, p.name AS partner_name FROM invoice i JOIN partner p ON p.id = i.partner_id WHERE i.status IN ('issued', 'partial')`)).rows.map((r) => withBalance(r, ctx.today));
  const by = new Map<string, { partnerId: string; name: string; currency: string; total: number; buckets: Record<string, number> }>();
  for (const r of rows) {
    const k = `${r.partner_id}|${r.currency}`;
    const x = by.get(k) || { partnerId: r.partner_id, name: (r as unknown as { partner_name: string }).partner_name, currency: r.currency, total: 0, buckets: {} };
    x.total = money(add(x.total, r.balance), r.currency);
    x.buckets[r.aging as string] = money(add(x.buckets[r.aging as string] || 0, r.balance), r.currency);
    by.set(k, x);
  }
  return [...by.values()].sort((a, b) => cmp(b.total, a.total));
}

// ───────── Kỳ kế toán (Q9). CSDL giữ thứ tự khoá/mở và chặn chứng từ rơi vào kỳ đã khoá (0005_lockdown.sql). ─────────
export const FiscalYearIn = z.object({
  code: z.string().trim().min(2).max(30),
  startDate: date,
  months: z.number().int().min(1).max(15).default(12),
});
export const ReopenIn = z.object({ reason: z.string().trim().min(3), version: z.number().int() });

export async function listPeriods(tx: Tx, ctx: Ctx) {
  need(ctx, 'finance', 'viewer');
  return (await tx.query(`SELECT p.*, y.code AS fiscal_year FROM fiscal_period p JOIN fiscal_year y ON y.id = p.fiscal_year_id ORDER BY p.start_date`)).rows;
}

/** Năm tài chính mới: bắt đầu ngày bất kỳ (doanh nghiệp đăng ký năm tài chính khác năm dương lịch), 1–15 tháng */
export async function createFiscalYear(tx: Tx, ctx: Ctx, input: z.input<typeof FiscalYearIn>) {
  need(ctx, 'finance', 'admin');
  const y = FiscalYearIn.parse(input);
  const id = (await tx.query('SELECT create_fiscal_year($1, $2, $3, $4, $5) AS id', [ctx.tenantId, y.code, y.startDate, y.months, ctx.userId])).rows[0].id;
  await audit(tx, ctx, 'finance', 'fiscal_year.created', y.code, { startDate: y.startDate, months: y.months });
  return { id, ...y, periods: (await tx.query('SELECT * FROM fiscal_period WHERE fiscal_year_id = $1 ORDER BY period_no', [id])).rows };
}

/** Khoá kỳ: chứng từ có ngày trong kỳ không phát hành, huỷ, thu, giao được nữa. Kỳ trước phải khoá trước. */
export async function closePeriod(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  needPerm(ctx, 'finance.periods.close', 'manager');
  const p = await lockRow<{ version: number; status: string; start_date: string; end_date: string }>(tx, 'fiscal_period', id, 'Kỳ kế toán');
  checkVersion(p, version);
  if (p.status !== 'open') throw new AppError('state', 'Kỳ đã khoá');
  const pending = (await tx.query("SELECT count(*)::int AS n FROM journal_draft WHERE status = 'draft' AND date BETWEEN $1 AND $2", [p.start_date, p.end_date])).rows[0].n;
  if (pending) throw new AppError('state', `Còn ${pending} bút toán nháp trong kỳ: ghi sổ hoặc bỏ trước khi khoá kỳ`);
  await tx.query("UPDATE fiscal_period SET status = 'closed', closed_at = now(), closed_by = $2, reopen_reason = NULL, version = version + 1 WHERE id = $1", [id, ctx.userId]);
  await audit(tx, ctx, 'finance', 'period.closed', `${p.start_date}..${p.end_date}`);
  return (await tx.query('SELECT * FROM fiscal_period WHERE id = $1', [id])).rows[0];
}

/** Mở lại kỳ: chỉ admin Tài chính (kế toán trưởng), có lý do, kỳ sau phải còn mở */
export async function reopenPeriod(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof ReopenIn>) {
  needPerm(ctx, 'finance.periods.reopen', 'admin');
  const r = ReopenIn.parse(input);
  const p = await lockRow<{ version: number; status: string; start_date: string; end_date: string }>(tx, 'fiscal_period', id, 'Kỳ kế toán');
  checkVersion(p, r.version);
  if (p.status !== 'closed') throw new AppError('state', 'Kỳ đang mở');
  const pend = await gate(tx, ctx, 'period_reopen', id, 0, `${p.start_date}..${p.end_date}`);
  if (pend) return pend as never;
  await tx.query("UPDATE fiscal_period SET status = 'open', closed_at = NULL, closed_by = NULL, reopen_reason = $2, version = version + 1 WHERE id = $1", [id, r.reason]);
  await audit(tx, ctx, 'finance', 'period.reopened', `${p.start_date}..${p.end_date}`, { reason: r.reason });
  return (await tx.query('SELECT * FROM fiscal_period WHERE id = $1', [id])).rows[0];
}
