// Nhập dữ liệu (Q25 = C, migration 0011): tải lên → kiểm tra từng dòng → chạy thử → ghi. Danh mục (đối tác) ghi thẳng theo
// external_ref; chứng từ lịch sử (hoá đơn, phiếu thu, bút toán) đi qua hàm import_* của CSDL (cờ imported, kỳ đã khoá).
// Nhập lại cùng mã nguồn không tạo trùng (import_row_map).
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError, fromPg } from '../../errors';
import { audit, checkVersion, lockRow, need } from '../../platform/core';
import { isZero, mul, precision, round, sumOf, toNumber } from '../../platform/decimal.js';
import { priceLine } from '../../platform/money';
import { isTaxCode } from '../../../../src/platform/einvoice/index.js';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const BatchIn = z.object({
  source: z.enum(['misa', 'fast', 'kiotviet', 'excel', 'other']),
  kind: z.enum(['partner', 'product', 'invoice', 'receipt', 'journal']),
  fileName: z.string().trim().min(1),
  fileSha256: z.string().regex(/^[0-9a-f]{64}$/),
  rows: z.array(z.object({ sourceKey: z.string().trim().min(1), data: z.record(z.string(), z.unknown()) })).min(1).max(5000),
});

const PartnerRow = z.object({
  code: z.string().trim().min(1), name: z.string().trim().min(1), taxCode: z.string().optional(), email: z.string().email().optional(),
  province: z.string().optional(), paymentTermDays: z.number().int().min(0).max(365).default(0), roles: z.array(z.enum(['customer', 'supplier'])).default(['customer']),
}).refine((p) => !p.taxCode || isTaxCode(p.taxCode), { message: 'Mã số thuế không hợp lệ', path: ['taxCode'] });
const ProductRow = z.object({
  code: z.string().trim().min(1), name: z.string().trim().min(1), unit: z.string().trim().min(1).default('cái'), unitPrice: z.number().min(0).default(0),
  vatCode: z.enum(['exempt', '0', '5', '8', '10']).default('10'), kind: z.enum(['goods', 'service']).default('goods'),
});
const InvoiceRow = z.object({
  number: z.string().trim().min(1), issueDate: date, dueDate: date.optional(), partnerCode: z.string().trim().min(1), currency: z.string().length(3).optional(),
  einvoiceRef: z.string().optional(),
  lines: z.array(z.object({ name: z.string().trim().min(1), unit: z.string().default(''), qty: z.number().positive(), unitPrice: z.number().min(0), discountPct: z.number().min(0).max(100).default(0), vatCode: z.enum(['exempt', '0', '5', '8', '10']) })).min(1),
});
const ReceiptRow = z.object({
  number: z.string().trim().min(1), date, amount: z.number().positive(), method: z.enum(['cash', 'bank', 'card', 'other']).default('bank'),
  invoiceSourceKey: z.string().optional(), invoiceNumber: z.string().optional(),
}).refine((r) => !!r.invoiceSourceKey !== !!r.invoiceNumber, { message: 'Cần invoiceSourceKey hoặc invoiceNumber', path: ['invoiceSourceKey'] });
const JournalRow = z.object({
  number: z.string().trim().min(1), date, kind: z.enum(['opening', 'manual']).default('opening'), memo: z.string().default(''),
  lines: z.array(z.object({ account: z.string().regex(/^\d{3,10}$/), debit: z.number().min(0).default(0), credit: z.number().min(0).default(0), partnerCode: z.string().optional() })).min(2),
});
const SCHEMA = { partner: PartnerRow, product: ProductRow, invoice: InvoiceRow, receipt: ReceiptRow, journal: JournalRow } as const;
type Kind = keyof typeof SCHEMA;
const TARGET: Record<Kind, string> = { partner: 'partner', product: 'product', invoice: 'invoice', receipt: 'receipt', journal: 'journal_entry' };

interface Batch { id: string; kind: Kind; status: string; version: number; [k: string]: unknown }

export async function createBatch(tx: Tx, ctx: Ctx, input: z.input<typeof BatchIn>) {
  need(ctx, 'finance', 'admin');
  const v = BatchIn.parse(input);
  const keys = new Set<string>();
  for (const r of v.rows) {
    if (keys.has(r.sourceKey)) throw new AppError('invalid', `Mã nguồn ${r.sourceKey} trùng trong tệp`, { field: 'rows' });
    keys.add(r.sourceKey);
  }
  const id = (await tx.query('INSERT INTO import_batch (tenant_id, source, kind, file_name, file_sha256, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
    [ctx.tenantId, v.source, v.kind, v.fileName, v.fileSha256, ctx.userId])).rows[0].id as string;
  for (const [i, r] of v.rows.entries()) {
    await tx.query('INSERT INTO import_row (tenant_id, batch_id, row_no, source_key, data) VALUES ($1, $2, $3, $4, $5)', [ctx.tenantId, id, i + 1, r.sourceKey, JSON.stringify(r.data)]);
  }
  return getBatch(tx, ctx, id);
}

export async function getBatch(tx: Tx, ctx: Ctx, id: string) {
  need(ctx, 'finance', 'viewer');
  const b = (await tx.query('SELECT * FROM import_batch WHERE id = $1', [id])).rows[0];
  if (!b) throw new AppError('not_found', 'Lô nhập không tồn tại');
  const rows = (await tx.query('SELECT row_no, source_key, status, errors, target_id FROM import_row WHERE batch_id = $1 ORDER BY row_no', [id])).rows;
  return { ...b, rows };
}

/** Các lô nhập gần đây (đầu Trung tâm Import) */
export async function listBatches(tx: Tx, ctx: Ctx) {
  need(ctx, 'finance', 'viewer');
  return (await tx.query('SELECT id, source, kind, file_name, status, counts, created_at, committed_at, version FROM import_batch ORDER BY created_at DESC LIMIT 50')).rows;
}

const partnerByCode = async (tx: Tx, code: string) => (await tx.query('SELECT id FROM partner WHERE code = $1 OR external_ref = $1 ORDER BY (code = $1) DESC LIMIT 1', [code])).rows[0]?.id as string | undefined;
const zodErrors = (e: z.ZodError) => e.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));

/** Kiểm tra từng dòng: đúng dạng, tham chiếu có thật, đã nhập trước đó thì bỏ qua. Lô chuyển 'validated' (ghi được các dòng ok). */
export async function validateBatch(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  need(ctx, 'finance', 'admin');
  const b = await lockRow<Batch>(tx, 'import_batch', id, 'Lô nhập');
  checkVersion(b, version);
  if (!['uploaded', 'validated'].includes(b.status)) throw new AppError('state', 'Lô đã ghi hoặc đã huỷ');
  const rows = (await tx.query('SELECT * FROM import_row WHERE batch_id = $1 ORDER BY row_no', [id])).rows;
  const counts = { total: rows.length, ok: 0, error: 0, skipped: 0 };
  for (const r of rows) {
    let status = 'ok';
    let errors: unknown = null;
    const parsed = SCHEMA[b.kind].safeParse(r.data);
    if ((await tx.query('SELECT 1 FROM import_row_map WHERE target_table = $1 AND source_key = $2', [TARGET[b.kind], r.source_key])).rowCount) status = 'skipped';
    else if (!parsed.success) { status = 'error'; errors = zodErrors(parsed.error); } else {
      const d = parsed.data as Record<string, unknown>;
      const problems: { field: string; message: string }[] = [];
      if (b.kind === 'invoice' && !(await partnerByCode(tx, d.partnerCode as string))) problems.push({ field: 'partnerCode', message: 'Không tìm thấy đối tác' });
      if (b.kind === 'receipt' && d.invoiceNumber && !(await tx.query('SELECT 1 FROM invoice WHERE number = $1', [d.invoiceNumber])).rowCount) problems.push({ field: 'invoiceNumber', message: 'Không tìm thấy hoá đơn' });
      if (b.kind === 'journal') {
        const lines = d.lines as { debit: number; credit: number; account: string }[];
        const dr = sumOf(lines, 'debit');
        const cr = sumOf(lines, 'credit');
        if (toNumber(dr) !== toNumber(cr) || isZero(dr)) problems.push({ field: 'lines', message: `Nợ ${toNumber(dr)} ≠ Có ${toNumber(cr)}` });
        for (const [i, l] of lines.entries()) {
          if ((l.debit > 0) === (l.credit > 0)) problems.push({ field: `lines.${i}`, message: 'Mỗi dòng ghi Nợ hoặc Có' });
          if (!(await tx.query('SELECT 1 FROM gl_account a WHERE a.code = $1 AND a.active AND NOT EXISTS (SELECT 1 FROM gl_account c WHERE c.parent_code = a.code)', [l.account])).rowCount) {
            problems.push({ field: `lines.${i}.account`, message: `Tài khoản ${l.account} không có hoặc không phải tài khoản chi tiết` });
          }
        }
      }
      if (problems.length) { status = 'error'; errors = problems; }
    }
    counts[status as 'ok' | 'error' | 'skipped'] += 1;
    await tx.query('UPDATE import_row SET status = $3, errors = $4 WHERE batch_id = $1 AND row_no = $2', [id, r.row_no, status, errors ? JSON.stringify(errors) : null]);
  }
  await tx.query("UPDATE import_batch SET status = 'validated', counts = $2, version = version + 1 WHERE id = $1", [id, JSON.stringify(counts)]);
  return getBatch(tx, ctx, id);
}

/** Ghi một dòng đã kiểm tra; trả về id bản ghi đích */
async function importRow(tx: Tx, ctx: Ctx, b: Batch, sourceKey: string, data: Record<string, unknown>): Promise<string> {
  const d: unknown = SCHEMA[b.kind].parse(data);
  if (b.kind === 'partner') {
    const p = d as z.output<typeof PartnerRow>;
    const id = (await tx.query(
      'INSERT INTO partner (tenant_id, code, name, tax_code, email, address, payment_term_days, roles, external_ref) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id',
      [ctx.tenantId, p.code, p.name, p.taxCode ?? null, p.email ?? null, JSON.stringify(p.province ? { province: p.province } : {}), p.paymentTermDays, p.roles, sourceKey],
    )).rows[0].id;
    await tx.query("INSERT INTO import_row_map (tenant_id, batch_id, source_key, target_table, target_id) VALUES ($1, $2, $3, 'partner', $4)", [ctx.tenantId, b.id, sourceKey, id]);
    return id;
  }
  if (b.kind === 'product') {
    const p = d as z.output<typeof ProductRow>;
    const id = (await tx.query(
      'INSERT INTO product (tenant_id, code, name, kind, unit, unit_price, vat_code, external_ref, created_by, updated_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9) RETURNING id',
      [ctx.tenantId, p.code, p.name, p.kind, p.unit, p.unitPrice, p.vatCode, sourceKey, ctx.userId],
    )).rows[0].id;
    await tx.query("INSERT INTO import_row_map (tenant_id, batch_id, source_key, target_table, target_id) VALUES ($1, $2, $3, 'product', $4)", [ctx.tenantId, b.id, sourceKey, id]);
    return id;
  }
  if (b.kind === 'invoice') {
    const inv = d as z.output<typeof InvoiceRow>;
    const currency = inv.currency ?? (await tx.query('SELECT currency FROM tenant')).rows[0].currency;
    // số tiền dòng: cùng logic tiền với hoá đơn thường (decimal, làm tròn theo tiền tệ)
    const lines = inv.lines.map((l) => {
      const p = priceLine(l, currency);
      return { name: l.name, unit: l.unit, qty: l.qty, unit_price: l.unitPrice, discount_pct: l.discountPct, vat_code: l.vatCode, vat_rate: p.vatRate, net: p.net, vat: p.vat, total: p.total };
    });
    const payload = { source_key: sourceKey, number: inv.number, issue_date: inv.issueDate, due_date: inv.dueDate, partner_id: await partnerByCode(tx, inv.partnerCode), currency, einvoice_ref: inv.einvoiceRef, lines };
    return (await tx.query('SELECT import_invoice($1, $2, $3) AS id', [b.id, JSON.stringify(payload), ctx.userId])).rows[0].id;
  }
  if (b.kind === 'receipt') {
    const r = d as z.output<typeof ReceiptRow>;
    const invoiceId = r.invoiceNumber ? (await tx.query('SELECT id FROM invoice WHERE number = $1', [r.invoiceNumber])).rows[0]?.id : undefined;
    const payload = { source_key: sourceKey, number: r.number, date: r.date, amount: r.amount, method: r.method, invoice_id: invoiceId, invoice_source_key: r.invoiceSourceKey };
    return (await tx.query('SELECT import_receipt($1, $2, $3) AS id', [b.id, JSON.stringify(payload), ctx.userId])).rows[0].id;
  }
  const j = d as z.output<typeof JournalRow>;
  const prec = precision((await tx.query('SELECT currency FROM tenant')).rows[0].currency);
  const minor = (x: number) => toNumber(round(mul(x, 10 ** prec), 0));
  const lines = [];
  for (const l of j.lines) lines.push({ account: l.account, debit: minor(l.debit), credit: minor(l.credit), partner_id: l.partnerCode ? await partnerByCode(tx, l.partnerCode) : null });
  const payload = { source_key: sourceKey, number: j.number, date: j.date, kind: j.kind, memo: j.memo, lines };
  return (await tx.query('SELECT import_journal($1, $2, $3) AS id', [b.id, JSON.stringify(payload), ctx.userId])).rows[0].id;
}

/**
 * Ghi lô (hoặc chạy thử: ghi rồi lùi lại toàn bộ, trả báo cáo). Mỗi dòng trong SAVEPOINT riêng: dòng lỗi (ví dụ kỳ chưa khoá)
 * được ghi lỗi, dòng khác vẫn vào. Ghi thật: lô 'committed', một tệp chỉ ghi một lần.
 */
export async function commitBatch(tx: Tx, ctx: Ctx, id: string, opts: { version: number; dryRun?: boolean }) {
  need(ctx, 'finance', 'admin');
  const b = await lockRow<Batch>(tx, 'import_batch', id, 'Lô nhập');
  checkVersion(b, opts.version);
  if (b.status !== 'validated') throw new AppError('state', 'Lô chưa kiểm tra hoặc đã ghi');
  const rows = (await tx.query("SELECT * FROM import_row WHERE batch_id = $1 AND status = 'ok' ORDER BY row_no", [id])).rows;
  const results: { rowNo: number; sourceKey: string; targetId?: string; error?: { code: string; message: string } }[] = [];
  if (opts.dryRun) await tx.query('SAVEPOINT import_dry');
  for (const r of rows) {
    await tx.query('SAVEPOINT import_row');
    try {
      const targetId = await importRow(tx, ctx, b, r.source_key, r.data);
      await tx.query('RELEASE SAVEPOINT import_row');
      results.push({ rowNo: r.row_no, sourceKey: r.source_key, targetId });
    } catch (e) {
      await tx.query('ROLLBACK TO SAVEPOINT import_row');
      const err = fromPg(e) ?? (e instanceof AppError ? e : null);
      results.push({ rowNo: r.row_no, sourceKey: r.source_key, error: { code: (e as { code?: string }).code ?? err?.code ?? 'error', message: (e as Error).message } });
    }
  }
  const counts = { ...(b.counts as object), imported: results.filter((x) => x.targetId).length, failed: results.filter((x) => x.error).length };
  if (opts.dryRun) {
    // kiểm các ràng buộc lúc COMMIT ngay (bút toán cân, tổng hoá đơn…) rồi lùi lại hết
    let deferredError: string | null = null;
    try { await tx.query('SET CONSTRAINTS ALL IMMEDIATE'); } catch (e) { deferredError = (e as Error).message; }
    await tx.query('ROLLBACK TO SAVEPOINT import_dry');
    await tx.query('SET CONSTRAINTS ALL DEFERRED');
    return { dryRun: true, counts, results, deferredError };
  }
  for (const x of results) {
    await tx.query('UPDATE import_row SET status = $3, target_id = $4, errors = $5 WHERE batch_id = $1 AND row_no = $2',
      [id, x.rowNo, x.error ? 'error' : 'imported', x.targetId ?? null, x.error ? JSON.stringify([x.error]) : null]);
  }
  await tx.query("UPDATE import_batch SET status = 'committed', committed_at = now(), counts = $2, version = version + 1 WHERE id = $1", [id, JSON.stringify(counts)]);
  await audit(tx, ctx, 'finance', 'import.completed', `${b.kind}:${b.file_name}`, counts);
  return { dryRun: false, counts, results, batch: await getBatch(tx, ctx, id) };
}
