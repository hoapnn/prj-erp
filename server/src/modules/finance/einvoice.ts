// Hoá đơn điện tử (0010): lập hoá đơn điều chỉnh/thay thế (Q12), gửi qua cấu hình nhà cung cấp (Q11 = C) bằng lớp adapter
// src/platform/einvoice, thông báo sai sót 04/SS-HĐĐT, ca bán lẻ POS (Q13). CSDL giữ quy tắc; ở đây là luồng nghiệp vụ.
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { audit, checkVersion, emit, lockRow, need, needPerm, nextNumber } from '../../platform/core';
import { priceLine, sumLines } from '../../platform/money';
import { draftFromInvoice, idempotencyKey, runEInvoiceJob } from '../../../../src/platform/einvoice/index.js';
import { getInvoice, issueInvoice, recordReceipt } from './service';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const LineIn = z.object({
  productId: z.string().uuid().optional(),
  name: z.string().trim().min(1),
  unit: z.string().default(''),
  qty: z.number().positive(),
  unitPrice: z.number().min(0),
  discountPct: z.number().min(0).max(100).default(0),
  vatCode: z.enum(['exempt', '0', '5', '8', '10']),
});
export const SuccessorIn = z.object({
  kind: z.enum(['replace', 'adjust_up', 'adjust_down', 'adjust_info']),
  reason: z.string().trim().min(3),
  partnerId: z.string().uuid().optional(), // chỉ hoá đơn thay thế được đổi người mua
  lines: z.array(LineIn).optional(),
}).refine((x) => x.kind === 'replace' || x.kind === 'adjust_info' || (x.lines?.length ?? 0) > 0, { message: 'Hoá đơn điều chỉnh tăng/giảm cần dòng số tiền điều chỉnh', path: ['lines'] })
  .refine((x) => x.kind !== 'adjust_info' || !x.lines?.length, { message: 'Điều chỉnh thông tin không có dòng tiền', path: ['lines'] })
  .refine((x) => x.kind === 'replace' || !x.partnerId, { message: 'Chỉ hoá đơn thay thế được đổi người mua', path: ['partnerId'] });

interface Row { [k: string]: unknown }
type LineData = z.output<typeof LineIn>;

async function insertLines(tx: Tx, ctx: Ctx, invoiceId: string, lines: LineData[], currency: string) {
  const priced = lines.map((l, i) => ({ ...l, lineNo: i + 1, ...priceLine(l, currency) }));
  for (const l of priced) {
    await tx.query(
      `INSERT INTO invoice_line (tenant_id, invoice_id, line_no, product_id, name, unit, qty, unit_price, discount_pct, vat_code, vat_rate, net, vat, total)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [ctx.tenantId, invoiceId, l.lineNo, l.productId ?? null, l.name, l.unit, l.qty, l.unitPrice, l.discountPct, l.vatCode, l.vatRate, l.net, l.vat, l.total],
    );
  }
  return sumLines(priced, currency);
}

/**
 * Hoá đơn điều chỉnh/thay thế (nháp) cho hoá đơn đã gửi CQT. Thay thế: mặc định chép dòng của hoá đơn gốc (sửa được);
 * điều chỉnh tăng/giảm: dòng là phần chênh (số dương, chiều do loại quyết định); điều chỉnh thông tin: không có tiền.
 * Phát hành bằng issueInvoice như hoá đơn thường; khi đó hoá đơn gốc bị thay thế hoặc được cấn trừ.
 */
export async function createSuccessor(tx: Tx, ctx: Ctx, originalId: string, input: z.input<typeof SuccessorIn>) {
  need(ctx, 'finance', 'member');
  const v = SuccessorIn.parse(input);
  const o = await lockRow<Row>(tx, 'invoice', originalId, 'Hoá đơn gốc');
  let lines: LineData[] = v.lines ?? [];
  if (v.kind === 'replace' && !v.lines) {
    lines = (await tx.query('SELECT * FROM invoice_line WHERE invoice_id = $1 ORDER BY line_no', [originalId])).rows.map((l) => ({
      productId: l.product_id ?? undefined, name: l.name, unit: l.unit ?? '', qty: Number(l.qty), unitPrice: Number(l.unit_price), discountPct: Number(l.discount_pct), vatCode: l.vat_code,
    }));
  }
  const id = (await tx.query(
    `INSERT INTO invoice (tenant_id, kind, original_invoice_id, reason, order_id, partner_id, payment_term_days, currency, fx_rate, legal_entity_id, branch_id, net, vat, total, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 0, 0, 0, $12, $12) RETURNING id`,
    [ctx.tenantId, v.kind, originalId, v.reason, o.order_id, v.partnerId ?? o.partner_id, o.payment_term_days, o.currency, o.fx_rate, o.legal_entity_id, o.branch_id, ctx.userId],
  )).rows[0].id as string;
  const t = await insertLines(tx, ctx, id, lines, o.currency as string);
  await tx.query('UPDATE invoice SET net = $2, vat = $3, total = $4, version = version + 1 WHERE id = $1', [id, t.net, t.vat, t.total]);
  await audit(tx, ctx, 'finance', `invoice.${v.kind}.drafted`, o.number as string, { reason: v.reason });
  return getInvoice(tx, ctx, id);
}

// ───────── Gửi hoá đơn điện tử ─────────

/** Cấu hình mặc định hợp với hoá đơn: đúng mục đích (POS hay bán thường), pháp nhân, chi nhánh cụ thể trước */
async function configFor(tx: Tx, inv: Row) {
  return (await tx.query(
    `SELECT c.* FROM einvoice_config c
      WHERE c.active AND c.is_default AND c.purpose = $1
        AND (c.legal_entity_id IS NULL OR c.legal_entity_id = coalesce($2, (SELECT id FROM legal_entity WHERE is_default))) AND (c.branch_id IS NULL OR c.branch_id = $3)
      ORDER BY (c.branch_id IS NULL), (c.legal_entity_id IS NULL) LIMIT 1`,
    [inv.pos_session_id ? 'pos' : 'sale', inv.legal_entity_id, inv.branch_id],
  )).rows[0] as Row | undefined;
}

/** Địa chỉ lưu jsonb ({ line, ward, district, province } hoặc chuỗi) → một dòng in trên hoá đơn */
export function addressText(a: unknown): string {
  if (!a) return '';
  if (typeof a === 'string') return a;
  const o = a as Record<string, unknown>;
  const keys = ['line', 'street', 'ward', 'district', 'province', 'country'];
  return [...keys.map((k) => o[k]), ...Object.entries(o).filter(([k]) => !keys.includes(k)).map(([, v]) => v)]
    .filter((v) => typeof v === 'string' && v.trim()).join(', ');
}

/** Bản EInvoiceDraft từ hoá đơn + pháp nhân (người bán) + đối tác (người mua) */
async function buildDraft(tx: Tx, inv: Row, config: Row) {
  const seller = (await tx.query(
    `SELECT l.name, coalesce(b.tax_code, l.tax_code) AS tax_code, coalesce(b.address, l.address) AS address
       FROM legal_entity l LEFT JOIN branch b ON b.id = $2 AND NOT b.is_head WHERE l.id = coalesce($1, (SELECT id FROM legal_entity WHERE is_default))`, [inv.legal_entity_id, inv.branch_id])).rows[0];
  // người mua theo ảnh chụp lúc phát hành (0013); hoá đơn cũ chưa có thì đọc hồ sơ hiện tại
  const buyer = (await tx.query('SELECT buyer FROM invoice_party WHERE invoice_id = $1', [inv.id])).rows[0]?.buyer
    ?? (await tx.query('SELECT name, tax_code, address, email FROM partner WHERE id = $1', [inv.partner_id])).rows[0];
  const lines = (await tx.query('SELECT * FROM invoice_line WHERE invoice_id = $1 ORDER BY line_no', [inv.id])).rows;
  return draftFromInvoice(
    { id: inv.id, number: inv.number, currency: inv.currency, lines: lines.map((l) => ({ product: l.product_id, name: l.name, unit: l.unit, qty: l.qty, price: l.unit_price, discount: l.discount_pct, vat: l.vat_code })) },
    {
      seller: { name: seller.name, taxCode: seller.tax_code ?? '', address: addressText(seller.address) },
      buyer: { name: buyer.name, taxCode: buyer.tax_code ?? undefined, address: addressText(buyer.address), email: buyer.email ?? undefined },
      config: { templateCode: config.template_code, series: config.series },
      issueDate: inv.issue_date as string,
      fxRate: Number(inv.fx_rate),
      paymentMethod: inv.pos_session_id ? 'TM' : 'TM/CK',
    },
  );
}

/**
 * Xếp hoá đơn đã phát hành vào hàng gửi HĐĐT (consumer finance.einvoice nghe finance.invoice.issued).
 * Tenant chưa cấu hình nhà cung cấp thì bỏ qua (trả null). Gọi lại nhiều lần vẫn một lần gửi (khoá idempotency).
 */
export async function queueEinvoice(tx: Tx, ctx: Ctx, invoiceId: string, keySuffix = '') {
  const inv = (await tx.query('SELECT * FROM invoice WHERE id = $1', [invoiceId])).rows[0] as Row | undefined;
  if (!inv || !['issued', 'partial', 'paid'].includes(inv.status as string)) return null;
  const config = await configFor(tx, inv);
  if (!config) return null;
  const kind = inv.kind === 'original' ? 'original' : inv.kind === 'replace' ? 'replace' : 'adjust';
  let related: Row | undefined;
  if (kind !== 'original') {
    related = (await tx.query("SELECT * FROM einvoice_submission WHERE invoice_id = $1 AND status = 'issued'", [inv.original_invoice_id])).rows[0];
    if (!related) throw new AppError('state', 'Hoá đơn gốc chưa có hoá đơn điện tử đã cấp số');
  }
  const key = idempotencyKey({ tenantId: ctx.tenantId, invoiceId, kind, related: (related?.provider_ref as string) ?? '' }) + keySuffix;
  const draft = await buildDraft(tx, inv, config);
  const row = (await tx.query(
    `INSERT INTO einvoice_submission (tenant_id, invoice_id, config_id, kind, related_submission_id, idempotency_key, template_code, series, request, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT (tenant_id, idempotency_key) DO NOTHING RETURNING *`,
    [ctx.tenantId, invoiceId, config.id, kind, related?.id ?? null, key, config.template_code, config.series, JSON.stringify(draft), ctx.userId],
  )).rows[0];
  return row ?? (await tx.query('SELECT * FROM einvoice_submission WHERE idempotency_key = $1', [key])).rows[0];
}

/** Adapter tối thiểu mà lần gửi cần (giao diện đầy đủ ở src/platform/einvoice/adapter.js) */
export interface Adapter {
  issue(draft: unknown, opts: unknown): Promise<unknown>;
  replace(ref: string, draft: unknown, opts: unknown): Promise<unknown>;
  adjust(ref: string, draft: unknown, opts: unknown): Promise<unknown>;
}

/**
 * Gửi một lần (việc nền): gọi adapter, thành công thì ghi số hợp pháp và gắn einvoice_ref lên hoá đơn; lỗi tạm thì hẹn thử lại
 * (1 phút → 6 giờ), lỗi dữ liệu thì 'failed' chờ người xử lý. Ghi chú: lời gọi mạng nằm trong giao dịch; khi chạy thật,
 * worker nên tách thành giao dịch đánh dấu 'sent' → gọi → giao dịch ghi kết quả.
 */
export async function processSubmission(tx: Tx, ctx: Ctx, submissionId: string, adapter: Adapter, now = () => Date.now()) {
  const s = await lockRow<Row & { version: number }>(tx, 'einvoice_submission', submissionId, 'Lần gửi hoá đơn điện tử');
  if (s.status !== 'queued') return s;
  const inv = (await tx.query('SELECT kind, reason FROM invoice WHERE id = $1', [s.invoice_id])).rows[0];
  const related = s.related_submission_id ? (await tx.query('SELECT provider_ref FROM einvoice_submission WHERE id = $1', [s.related_submission_id])).rows[0].provider_ref : '';
  const out = await runEInvoiceJob({ tenantId: ctx.tenantId, invoiceId: s.invoice_id, kind: s.kind, related, draft: s.request, attempts: s.attempts, reason: inv.reason }, adapter, { now });
  if (out.status === 'issued') {
    const r = out.result as { ref: string; number: string; lookupCode: string; taxAuthorityCode: string | null; issuedAt: string };
    await tx.query(
      `UPDATE einvoice_submission SET status = 'issued', attempts = $2, provider_ref = $3, number = $4, lookup_code = $5, tax_authority_code = $6, issued_at = $7,
         response = $8, last_error = NULL, version = version + 1 WHERE id = $1`,
      [submissionId, out.attempts, r.ref, r.number, r.lookupCode, r.taxAuthorityCode, r.issuedAt, JSON.stringify(r)],
    );
    await tx.query('UPDATE invoice SET einvoice_ref = $2, version = version + 1, updated_at = now(), updated_by = $3 WHERE id = $1', [s.invoice_id, r.ref, ctx.userId]);
    await emit(tx, ctx, 'finance.einvoice.issued', { invoiceId: s.invoice_id, submissionId, number: r.number, series: s.series });
  } else if (out.status === 'queued') {
    await tx.query('UPDATE einvoice_submission SET attempts = $2, next_attempt_at = $3, last_error = $4, version = version + 1 WHERE id = $1', [submissionId, out.attempts, out.nextAt, JSON.stringify(out.lastError)]);
  } else {
    await tx.query("UPDATE einvoice_submission SET status = 'failed', attempts = $2, last_error = $3, version = version + 1 WHERE id = $1", [submissionId, out.attempts, JSON.stringify(out.lastError)]);
    await emit(tx, ctx, 'finance.einvoice.failed', { invoiceId: s.invoice_id, submissionId, error: out.lastError });
  }
  return (await tx.query('SELECT * FROM einvoice_submission WHERE id = $1', [submissionId])).rows[0];
}

// ───────── Thông báo sai sót 04/SS-HĐĐT ─────────
export const ErrorNoticeIn = z.object({
  date: date.optional(),
  basis: z.enum(['self', 'tax_authority']).default('self'),
  taxNoticeRef: z.string().trim().min(1).optional(),
  lines: z.array(z.object({ submissionId: z.string().uuid(), action: z.enum(['cancel', 'adjust', 'replace', 'explain']), reason: z.string().trim().min(3) })).min(1),
});

export async function createErrorNotice(tx: Tx, ctx: Ctx, input: z.input<typeof ErrorNoticeIn>) {
  need(ctx, 'finance', 'member');
  const v = ErrorNoticeIn.parse(input);
  const id = (await tx.query(
    'INSERT INTO einvoice_error_notice (tenant_id, notice_date, basis, tax_notice_ref, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id',
    [ctx.tenantId, v.date ?? ctx.today, v.basis, v.taxNoticeRef ?? null, ctx.userId],
  )).rows[0].id;
  for (const [i, l] of v.lines.entries()) {
    await tx.query('INSERT INTO einvoice_error_notice_line (tenant_id, notice_id, line_no, submission_id, action, reason) VALUES ($1, $2, $3, $4, $5, $6)', [ctx.tenantId, id, i + 1, l.submissionId, l.action, l.reason]);
  }
  return (await tx.query('SELECT * FROM einvoice_error_notice WHERE id = $1', [id])).rows[0];
}

/** Gửi thông báo: cấp số TB-SS-, chốt nội dung (gửi CQT qua nhà cung cấp làm ở adapter thật) */
export async function sendErrorNotice(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  needPerm(ctx, 'finance.invoices.void', 'manager');
  const n = await lockRow<Row & { version: number }>(tx, 'einvoice_error_notice', id, 'Thông báo sai sót');
  checkVersion(n, version);
  if (n.status !== 'draft') throw new AppError('state', 'Thông báo đã gửi');
  const number = await nextNumber(tx, ctx, 'einvoice_notice', n.notice_date as string);
  await tx.query("UPDATE einvoice_error_notice SET status = 'sent', number = $2, sent_at = now(), version = version + 1 WHERE id = $1", [id, number]);
  await audit(tx, ctx, 'finance', 'einvoice_notice.sent', number);
  return (await tx.query('SELECT * FROM einvoice_error_notice WHERE id = $1', [id])).rows[0];
}

// ───────── Ca bán lẻ POS ─────────
export const PosOpenIn = z.object({ branchId: z.string().uuid(), registerCode: z.string().regex(/^[A-Za-z0-9_-]{1,20}$/), openingCash: z.number().min(0).default(0) });
export const PosCloseIn = z.object({ closingCash: z.number().min(0), note: z.string().optional(), version: z.number().int() });
export const PosSaleIn = z.object({ partnerId: z.string().uuid(), lines: z.array(LineIn).min(1), method: z.enum(['cash', 'card', 'bank']).default('cash') });

export async function openPosSession(tx: Tx, ctx: Ctx, input: z.input<typeof PosOpenIn>) {
  need(ctx, 'finance', 'member');
  const v = PosOpenIn.parse(input);
  return (await tx.query('INSERT INTO pos_session (tenant_id, branch_id, register_code, opening_cash, opened_by) VALUES ($1, $2, $3, $4, $5) RETURNING *',
    [ctx.tenantId, v.branchId, v.registerCode, v.openingCash, ctx.userId])).rows[0];
}

/** Đóng ca: tiền mặt kỳ vọng = đầu ca + phiếu thu tiền mặt của hoá đơn trong ca; trả kèm chênh lệch */
export async function closePosSession(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof PosCloseIn>) {
  need(ctx, 'finance', 'member');
  const v = PosCloseIn.parse(input);
  const s = await lockRow<Row & { version: number }>(tx, 'pos_session', id, 'Ca bán hàng');
  checkVersion(s, v.version);
  await tx.query("UPDATE pos_session SET status = 'closed', closed_at = now(), closed_by = $2, closing_cash = $3, note = $4, version = version + 1 WHERE id = $1", [id, ctx.userId, v.closingCash, v.note ?? null]);
  const cash = (await tx.query(
    `SELECT coalesce(sum(a.amount), 0) AS cash FROM receipt_allocation a JOIN receipt r ON r.id = a.receipt_id JOIN invoice i ON i.id = a.invoice_id
      WHERE i.pos_session_id = $1 AND r.method = 'cash'`, [id])).rows[0].cash;
  const expected = Number(s.opening_cash) + Number(cash);
  return { ...(await tx.query('SELECT * FROM pos_session WHERE id = $1', [id])).rows[0], expectedCash: expected, difference: v.closingCash - expected };
}

/** Bán lẻ một lần: hoá đơn gắn ca → phát hành (bút toán) → thu đủ ngay */
export async function posSale(tx: Tx, ctx: Ctx, sessionId: string, input: z.input<typeof PosSaleIn>) {
  need(ctx, 'finance', 'member');
  const v = PosSaleIn.parse(input);
  const s = (await tx.query('SELECT * FROM pos_session WHERE id = $1', [sessionId])).rows[0];
  if (!s) throw new AppError('not_found', 'Ca bán hàng không tồn tại');
  const currency = (await tx.query('SELECT currency FROM tenant')).rows[0].currency as string;
  const le = (await tx.query('SELECT legal_entity_id FROM branch WHERE id = $1', [s.branch_id])).rows[0].legal_entity_id;
  const id = (await tx.query(
    `INSERT INTO invoice (tenant_id, partner_id, payment_term_days, currency, fx_rate, legal_entity_id, branch_id, pos_session_id, net, vat, total, created_by, updated_by)
     VALUES ($1, $2, 0, $3, 1, $4, $5, $6, 0, 0, 0, $7, $7) RETURNING id`,
    [ctx.tenantId, v.partnerId, currency, le, s.branch_id, sessionId, ctx.userId],
  )).rows[0].id as string;
  const t = await insertLines(tx, ctx, id, v.lines, currency);
  await tx.query('UPDATE invoice SET net = $2, vat = $3, total = $4, version = version + 1 WHERE id = $1', [id, t.net, t.vat, t.total]);
  await issueInvoice(tx, ctx, id, 2);
  const r = await recordReceipt(tx, ctx, { invoiceId: id, amount: t.total, method: v.method });
  return r.invoice;
}


// ───────── Hộp thông báo HĐĐT (màn Kế toán): danh sách lần gửi, gửi lại, cấu hình nhà cung cấp, thông báo sai sót ─────────
const STATUSES = ['queued', 'sent', 'issued', 'rejected', 'failed', 'cancelled'];

export async function listSubmissions(tx: Tx, ctx: Ctx, q: { status?: string; limit?: number }) {
  need(ctx, 'finance', 'viewer');
  const args: unknown[] = [];
  let where = '';
  if (q.status) {
    if (!STATUSES.includes(q.status) && q.status !== 'replaced') throw new AppError('invalid', 'Trạng thái không hợp lệ', { field: 'status' });
    args.push(q.status);
    where = q.status === 'replaced' ? "WHERE i.status = 'replaced'" : `WHERE s.status = $${args.length}`;
  }
  args.push(Math.min(q.limit ?? 200, 500));
  return (await tx.query(
    `SELECT s.id, s.invoice_id, s.kind, s.status, s.attempts, s.next_attempt_at, s.number, s.series, s.template_code, s.lookup_code, s.tax_authority_code, s.issued_at,
            s.last_error, s.created_at, s.version, s.related_submission_id, c.provider_id, c.environment, i.number AS invoice_number, i.kind AS invoice_kind, i.status AS invoice_status,
            i.total, i.currency, p.name AS partner_name, o.number AS original_number
       FROM einvoice_submission s JOIN einvoice_config c ON c.id = s.config_id JOIN invoice i ON i.id = s.invoice_id JOIN partner p ON p.id = i.partner_id
       LEFT JOIN invoice o ON o.id = i.original_invoice_id ${where} ORDER BY s.created_at DESC LIMIT $${args.length}`, args)).rows;
}

/** Số lần gửi theo trạng thái (đầu hộp thông báo); 'replaced' = hoá đơn gốc đã bị thay thế */
export async function submissionCounts(tx: Tx, ctx: Ctx) {
  need(ctx, 'finance', 'viewer');
  const r = (await tx.query('SELECT status, count(*)::int AS n FROM einvoice_submission GROUP BY status')).rows;
  const out: Record<string, number> = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const x of r) out[x.status] = x.n;
  out.replaced = (await tx.query("SELECT count(*)::int AS n FROM invoice WHERE status = 'replaced'")).rows[0].n;
  return out;
}

/**
 * Gửi lại một lần gửi lỗi/bị từ chối: lần gửi cũ đã kết thúc và không sửa được (nội dung đã chụp), nên lập lần gửi MỚI
 * từ dữ liệu hiện tại của hoá đơn, người bán, người mua và cấu hình (đã sửa thì lần mới đúng). Lần cũ giữ nguyên để tra cứu.
 */
export async function retrySubmission(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  need(ctx, 'finance', 'member');
  const s = await lockRow<Row & { version: number }>(tx, 'einvoice_submission', id, 'Lần gửi hoá đơn điện tử');
  checkVersion(s, version);
  if (!['failed', 'rejected'].includes(s.status as string)) throw new AppError('state', 'Chỉ gửi lại được lần gửi lỗi hoặc bị từ chối; lần đang chờ thì chạy ngay');
  const n = (await tx.query('SELECT count(*)::int AS n FROM einvoice_submission WHERE invoice_id = $1', [s.invoice_id])).rows[0].n;
  const fresh = await queueEinvoice(tx, ctx, s.invoice_id as string, `:r${n}`);
  if (!fresh) throw new AppError('state', 'Chưa có cấu hình nhà cung cấp hoá đơn điện tử đang dùng cho hoá đơn này');
  await audit(tx, ctx, 'finance', 'einvoice.retry', (await tx.query('SELECT number FROM invoice WHERE id = $1', [s.invoice_id])).rows[0].number);
  return fresh;
}

/**
 * Chạy ngay một lần gửi đang chờ. Chỉ nhà cung cấp 'mock' (sandbox) có adapter trong mã nguồn; các nhà cung cấp thật
 * do worker nền gọi khi adapter của họ được nối (DB Plan v2, mục 3.5).
 */
export async function processNow(tx: Tx, ctx: Ctx, id: string, createAdapter: () => Adapter) {
  need(ctx, 'finance', 'manager');
  const s = (await tx.query('SELECT s.id, c.provider_id FROM einvoice_submission s JOIN einvoice_config c ON c.id = s.config_id WHERE s.id = $1', [id])).rows[0];
  if (!s) throw new AppError('not_found', 'Lần gửi hoá đơn điện tử không tồn tại');
  if (s.provider_id !== 'mock') throw new AppError('state', `Nhà cung cấp ${s.provider_id} chưa có adapter kết nối thật; lần gửi do worker nền xử lý khi được nối`);
  return processSubmission(tx, ctx, id, createAdapter());
}

export async function listConfigs(tx: Tx, ctx: Ctx) {
  need(ctx, 'finance', 'viewer');
  return {
    providers: (await tx.query('SELECT id, name, capabilities, real FROM einvoice_provider ORDER BY real, name')).rows,
    configs: (await tx.query('SELECT id, provider_id, legal_entity_id, branch_id, template_code, series, purpose, environment, is_default, active, version FROM einvoice_config ORDER BY created_at')).rows,
  };
}
export const ConfigIn = z.object({
  providerId: z.string().regex(/^[a-z0-9_]+$/),
  templateCode: z.string().regex(/^[1-9]$/),
  series: z.string().regex(/^[CK]\d{2}[TDLMNBGH][A-Z]{2}$/, 'Ký hiệu hoá đơn dạng C26TAA'),
  purpose: z.enum(['sale', 'pos', 'other']).default('sale'),
  environment: z.enum(['sandbox', 'production']).default('sandbox'),
  secretRef: z.string().trim().min(1).optional(),
  isDefault: z.boolean().default(false),
});
export async function createConfig(tx: Tx, ctx: Ctx, input: z.input<typeof ConfigIn>) {
  need(ctx, 'finance', 'admin');
  const v = ConfigIn.parse(input);
  if (v.isDefault) await tx.query('UPDATE einvoice_config SET is_default = false, version = version + 1 WHERE purpose = $1 AND is_default', [v.purpose]);
  const id = (await tx.query(
    `INSERT INTO einvoice_config (tenant_id, provider_id, template_code, series, purpose, environment, secret_ref, is_default) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [ctx.tenantId, v.providerId, v.templateCode, v.series, v.purpose, v.environment, v.secretRef ?? null, v.isDefault],
  )).rows[0].id;
  await audit(tx, ctx, 'finance', 'einvoice_config.created', `${v.providerId}:${v.series}`);
  return (await tx.query('SELECT id, provider_id, template_code, series, purpose, environment, is_default, active, version FROM einvoice_config WHERE id = $1', [id])).rows[0];
}

export async function listNotices(tx: Tx, ctx: Ctx) {
  need(ctx, 'finance', 'viewer');
  const ns = (await tx.query('SELECT * FROM einvoice_error_notice ORDER BY created_at DESC LIMIT 100')).rows;
  for (const n of ns) {
    n.lines = (await tx.query(
      `SELECT l.line_no, l.action, l.reason, s.number AS einvoice_number, i.number AS invoice_number FROM einvoice_error_notice_line l
         JOIN einvoice_submission s ON s.id = l.submission_id JOIN invoice i ON i.id = s.invoice_id WHERE l.notice_id = $1 ORDER BY l.line_no`, [n.id])).rows;
  }
  return ns;
}
