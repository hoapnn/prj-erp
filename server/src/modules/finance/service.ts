// Tài chính (thu): hàng đợi lập hoá đơn, hoá đơn (nháp → phát hành → thu một phần → đã thu, hoặc huỷ), phiếu thu.
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError, fromPg } from '../../errors';
import { audit, checkVersion, emit, lockRow, need, nextNumber } from '../../platform/core';
import { priceLine, roundMoney, sumLines } from '../../platform/money';
import { agingBucket } from '../../../../src/modules/finance/logic.js';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const ReceiptIn = z.object({
  invoiceId: z.string().uuid(),
  date: date.optional(),
  amount: z.number().positive(),
  method: z.enum(['cash', 'bank', 'card', 'other']).default('bank'),
});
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

/** Hoá đơn kèm số còn phải thu, quá hạn hay chưa, số ngày quá hạn và nhóm tuổi nợ (tính khi đọc, không lưu) */
export function withBalance(inv: InvoiceRow, today: string) {
  const balance = roundMoney(inv.total - inv.paid_amount, inv.currency);
  const open = ['issued', 'partial'].includes(inv.status);
  const daysOverdue = open && inv.due_date ? Math.max(0, dayDiff(today, inv.due_date as string)) : 0;
  return { ...inv, balance, overdue: daysOverdue > 0, daysOverdue, aging: open ? (agingBucket(daysOverdue) as string) : null };
}

/** Consumer finance.invoice-queue: đơn giao đủ vào hàng "sẵn sàng lập hoá đơn" (gọi lại nhiều lần vẫn một dòng) */
export async function queueDeliveredOrder(tx: Tx, ctx: Ctx, orderId: string) {
  await tx.query('INSERT INTO invoice_queue (tenant_id, order_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [ctx.tenantId, orderId]);
}

export async function listQueue(tx: Tx, ctx: Ctx) {
  need(ctx, 'finance', 'viewer');
  return (await tx.query(`SELECT q.order_id, q.queued_at, o.number AS order_number, o.partner_id, o.total, o.currency
    FROM invoice_queue q JOIN sales_order o ON o.id = q.order_id WHERE q.invoice_id IS NULL ORDER BY q.queued_at`)).rows;
}

/** Hoá đơn nháp từ đơn đã giao đủ: số lượng là số đã giao, giá và thuế chụp từ dòng đơn. Một đơn một hoá đơn (trừ hoá đơn huỷ). */
export async function invoiceFromOrder(tx: Tx, ctx: Ctx, orderId: string) {
  need(ctx, 'finance', 'member');
  const o = await lockRow<{ id: string; status: string; partner_id: string; currency: string; fx_rate: number; number: string }>(tx, 'sales_order', orderId, 'Đơn bán');
  // chỉ đơn giao đủ: một đơn một hoá đơn, nên lập hoá đơn lúc đang giao dở thì phần giao sau không bao giờ được lập
  if (o.status !== 'delivered') throw new AppError('state', 'Chỉ lập hoá đơn cho đơn đã giao đủ');
  const partner = (await tx.query('SELECT payment_term_days FROM partner WHERE id = $1', [o.partner_id])).rows[0];
  const src = (await tx.query('SELECT * FROM sales_order_line WHERE order_id = $1 AND delivered_qty > 0 ORDER BY line_no', [orderId])).rows;
  const lines = src.map((l, i) => {
    const base = { lineNo: i + 1, orderLineId: l.id, productId: l.product_id, name: l.name, unit: l.unit, qty: l.delivered_qty, unitPrice: l.unit_price, discountPct: l.discount_pct, vatCode: l.vat_code };
    return { ...base, ...priceLine(base, o.currency) };
  });
  const t = sumLines(lines, o.currency);
  let id: string;
  try {
    await tx.query('SAVEPOINT inv');
    id = (await tx.query(
      `INSERT INTO invoice (tenant_id, order_id, partner_id, payment_term_days, currency, fx_rate, net, vat, total, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10) RETURNING id`,
      [ctx.tenantId, orderId, o.partner_id, partner.payment_term_days, o.currency, o.fx_rate, t.net, t.vat, t.total, ctx.userId],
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

export async function getInvoice(tx: Tx, ctx: Ctx, id: string) {
  need(ctx, 'finance', 'viewer');
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError('not_found', 'Hoá đơn không tồn tại');
  const inv = (await tx.query('SELECT * FROM invoice WHERE id = $1', [id])).rows[0];
  if (!inv) throw new AppError('not_found', 'Hoá đơn không tồn tại');
  const lines = (await tx.query('SELECT * FROM invoice_line WHERE invoice_id = $1 ORDER BY line_no', [id])).rows;
  const receipts = (await tx.query('SELECT id, number, date, amount, method FROM receipt WHERE invoice_id = $1 ORDER BY date, number', [id])).rows;
  return { ...withBalance(inv, ctx.today), lines, receipts };
}

export async function listInvoices(tx: Tx, ctx: Ctx, q: { status?: string; overdue?: boolean; partnerId?: string }) {
  need(ctx, 'finance', 'viewer');
  const params: unknown[] = [];
  const where: string[] = [];
  if (q.status) where.push(`status = $${params.push(q.status)}`);
  if (q.partnerId) where.push(`partner_id = $${params.push(q.partnerId)}`);
  if (q.overdue) where.push(`status IN ('issued', 'partial') AND due_date < $${params.push(ctx.today)}::date`);
  const rows = (await tx.query(`SELECT * FROM invoice ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY coalesce(issue_date, created_at::date) DESC, number DESC NULLS FIRST LIMIT 200`, params)).rows;
  return rows.map((r) => withBalance(r, ctx.today));
}

/** Phát hành: cấp số HD-, ngày phát hành, hạn thanh toán theo điều khoản; phát finance.invoice.issued (hoá đơn điện tử nghe sự kiện này) */
export async function issueInvoice(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  need(ctx, 'finance', 'manager');
  const inv = await lockRow<InvoiceRow>(tx, 'invoice', id, 'Hoá đơn');
  checkVersion(inv, version);
  if (inv.status !== 'draft') throw new AppError('state', 'Chỉ phát hành được hoá đơn nháp');
  const issueDate = ctx.today;
  const number = await nextNumber(tx, ctx, 'invoice', issueDate, inv.branch_id as string | null);
  const due = addDays(issueDate, inv.payment_term_days);
  await tx.query("UPDATE invoice SET status = 'issued', number = $2, issue_date = $3, due_date = $4, version = version + 1, updated_at = now(), updated_by = $5 WHERE id = $1", [id, number, issueDate, due, ctx.userId]);
  await emit(tx, ctx, 'finance.invoice.issued', { invoiceId: id, number, orderId: inv.order_id, total: inv.total, currency: inv.currency });
  await audit(tx, ctx, 'finance', 'invoice.issued', number);
  return getInvoice(tx, ctx, id);
}

/**
 * Huỷ hoá đơn chưa thu tiền; đơn được lập hoá đơn lại (chỉ mục duy nhất bỏ qua hoá đơn huỷ).
 * Nháp → 'cancelled' (giữ lại, không số); đã phát hành → 'void' (CSDL chặn nếu đã gửi CQT: phải điều chỉnh/thay thế).
 */
export async function voidInvoice(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof VoidIn>) {
  need(ctx, 'finance', 'manager');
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
  await tx.query("UPDATE invoice SET status = 'void', void_reason = $2, version = version + 1, updated_at = now(), updated_by = $3 WHERE id = $1", [id, v.reason, ctx.userId]);
  if (inv.order_id) await tx.query('UPDATE invoice_queue SET invoice_id = NULL WHERE order_id = $1', [inv.order_id]);
  await emit(tx, ctx, 'finance.invoice.voided', { invoiceId: id, number: inv.number, reason: v.reason });
  await audit(tx, ctx, 'finance', 'invoice.voided', inv.number as string, { reason: v.reason });
  return getInvoice(tx, ctx, id);
}

/** Phiếu thu: không vượt số còn phải thu; cập nhật đã thu và trạng thái; net (chưa VAT) theo tỷ lệ để CRM tính hoa hồng */
export async function recordReceipt(tx: Tx, ctx: Ctx, input: z.input<typeof ReceiptIn>) {
  need(ctx, 'finance', 'member');
  const r = ReceiptIn.parse(input);
  const inv = await lockRow<InvoiceRow>(tx, 'invoice', r.invoiceId, 'Hoá đơn');
  if (!['issued', 'partial'].includes(inv.status)) throw new AppError('state', 'Chỉ thu tiền cho hoá đơn đã phát hành');
  const amount = roundMoney(r.amount, inv.currency);
  const balance = roundMoney(inv.total - inv.paid_amount, inv.currency);
  if (amount <= 0 || amount > balance) throw new AppError('invalid', 'Số tiền vượt số còn phải thu', { field: 'amount', balance });
  const when = r.date || ctx.today;
  if (when < (inv.issue_date as string)) throw new AppError('invalid', 'Ngày thu trước ngày phát hành hoá đơn', { field: 'date', issueDate: inv.issue_date });
  if (when > ctx.today) throw new AppError('invalid', 'Ngày thu ở tương lai', { field: 'date' });
  const number = await nextNumber(tx, ctx, 'receipt', when, inv.branch_id as string | null);
  const net = inv.total > 0 ? roundMoney((amount * inv.net) / inv.total, inv.currency) : 0;
  const rec = (await tx.query(
    'INSERT INTO receipt (tenant_id, number, invoice_id, partner_id, date, amount, net, method, currency, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id',
    [ctx.tenantId, number, inv.id, inv.partner_id, when, amount, net, r.method, inv.currency, ctx.userId],
  )).rows[0];
  const paid = roundMoney(inv.paid_amount + amount, inv.currency);
  const status = paid >= inv.total ? 'paid' : 'partial';
  await tx.query('UPDATE invoice SET paid_amount = $2, status = $3, version = version + 1, updated_at = now(), updated_by = $4 WHERE id = $1', [inv.id, paid, status, ctx.userId]);
  await emit(tx, ctx, 'finance.payment.recorded', { receiptId: rec.id, number, invoiceId: inv.id, invoiceNumber: inv.number, orderId: inv.order_id, amount, net, currency: inv.currency, date: when });
  if (status === 'paid') await emit(tx, ctx, 'finance.invoice.paid', { invoiceId: inv.id, number: inv.number });
  await audit(tx, ctx, 'finance', 'payment.recorded', number, { invoice: inv.number, amount });
  return { receipt: { id: rec.id, number, date: when, amount, net, method: r.method }, invoice: await getInvoice(tx, ctx, inv.id) };
}

/** Công nợ phải thu theo khách hàng và nhóm tuổi nợ */
export async function receivables(tx: Tx, ctx: Ctx) {
  need(ctx, 'finance', 'viewer');
  const rows = (await tx.query(`SELECT i.*, p.name AS partner_name FROM invoice i JOIN partner p ON p.id = i.partner_id WHERE i.status IN ('issued', 'partial')`)).rows.map((r) => withBalance(r, ctx.today));
  const by = new Map<string, { partnerId: string; name: string; currency: string; total: number; buckets: Record<string, number> }>();
  for (const r of rows) {
    const k = `${r.partner_id}|${r.currency}`;
    const x = by.get(k) || { partnerId: r.partner_id, name: (r as unknown as { partner_name: string }).partner_name, currency: r.currency, total: 0, buckets: {} };
    x.total = roundMoney(x.total + r.balance, r.currency);
    x.buckets[r.aging as string] = roundMoney((x.buckets[r.aging as string] || 0) + r.balance, r.currency);
    by.set(k, x);
  }
  return [...by.values()].sort((a, b) => b.total - a.total);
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
  need(ctx, 'finance', 'manager');
  const p = await lockRow<{ version: number; status: string; start_date: string; end_date: string }>(tx, 'fiscal_period', id, 'Kỳ kế toán');
  checkVersion(p, version);
  if (p.status !== 'open') throw new AppError('state', 'Kỳ đã khoá');
  await tx.query("UPDATE fiscal_period SET status = 'closed', closed_at = now(), closed_by = $2, reopen_reason = NULL, version = version + 1 WHERE id = $1", [id, ctx.userId]);
  await audit(tx, ctx, 'finance', 'period.closed', `${p.start_date}..${p.end_date}`);
  return (await tx.query('SELECT * FROM fiscal_period WHERE id = $1', [id])).rows[0];
}

/** Mở lại kỳ: chỉ admin Tài chính (kế toán trưởng), có lý do, kỳ sau phải còn mở */
export async function reopenPeriod(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof ReopenIn>) {
  need(ctx, 'finance', 'admin');
  const r = ReopenIn.parse(input);
  const p = await lockRow<{ version: number; status: string; start_date: string; end_date: string }>(tx, 'fiscal_period', id, 'Kỳ kế toán');
  checkVersion(p, r.version);
  if (p.status !== 'closed') throw new AppError('state', 'Kỳ đang mở');
  await tx.query("UPDATE fiscal_period SET status = 'open', closed_at = NULL, closed_by = NULL, reopen_reason = $2, version = version + 1 WHERE id = $1", [id, r.reason]);
  await audit(tx, ctx, 'finance', 'period.reopened', `${p.start_date}..${p.end_date}`, { reason: r.reason });
  return (await tx.query('SELECT * FROM fiscal_period WHERE id = $1', [id])).rows[0];
}
