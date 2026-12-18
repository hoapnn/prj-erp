// Hợp đồng bán (0028): nháp → hiệu lực → chấm dứt/hết hạn; mỗi kỳ đến hạn lập một hoá đơn nháp (người có quyền tài chính phát hành sau).
// Lịch kỳ là hàm thuần src/platform/contracts/schedule.js; CSDL chặn lập trùng một kỳ.
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { audit, checkVersion, lockRow, need, nextNumber } from '../../platform/core';
import { addMonths, billingPeriod, duePeriods, isExhausted } from '../../../../src/platform/contracts/schedule.js';
import { createInvoice } from '../finance/service';

const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const bad = (message: string, field?: string) => new AppError('invalid', message, field ? { field } : undefined);

export const ContractIn = z.object({
  partnerId: uuid,
  title: z.string().trim().min(2).max(200),
  terms: z.string().max(4000).default(''),
  startDate: date,
  endDate: date.optional(),
  cycle: z.enum(['month', 'quarter', 'year']),
  autoRenew: z.boolean().default(false),
  dealRef: z.string().max(64).optional(),
  lines: z.array(z.object({
    productId: uuid.optional(),
    name: z.string().trim().min(1).max(200),
    unit: z.string().max(30).default(''),
    qty: z.number().positive(),
    unitPrice: z.number().min(0),
    vatCode: z.enum(['exempt', '0', '5', '8', '10']).optional(),
  })).min(1).max(100),
});

interface ContractRow { id: string; version: number; number: string; status: string; partner_id: string; start_date: string; end_date: string | null; cycle: string; billed_periods: number; auto_renew: boolean; title: string }
const d10 = (x: unknown) => String(x).slice(0, 10);

export async function createContract(tx: Tx, ctx: Ctx, input: z.input<typeof ContractIn>) {
  need(ctx, 'sales', 'member');
  const v = ContractIn.parse(input);
  if (v.endDate && v.endDate < v.startDate) throw bad('Ngày kết thúc trước ngày bắt đầu', 'endDate');
  const p = (await tx.query('SELECT roles, active FROM partner WHERE id = $1', [v.partnerId])).rows[0];
  if (!p) throw bad('Khách hàng không tồn tại', 'partnerId');
  if (!p.active) throw new AppError('state', 'Khách hàng đã ngừng hoạt động');
  const number = await nextNumber(tx, ctx, 'sales_contract', v.startDate);
  const id = (await tx.query(
    `INSERT INTO sales_contract (tenant_id, number, partner_id, title, terms, start_date, end_date, cycle, auto_renew, deal_ref, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $11) RETURNING id`,
    [ctx.tenantId, number, v.partnerId, v.title, v.terms, v.startDate, v.endDate ?? null, v.cycle, v.autoRenew, v.dealRef ?? null, ctx.userId])).rows[0].id as string;
  for (const [i, l] of v.lines.entries()) {
    await tx.query('INSERT INTO sales_contract_line (tenant_id, contract_id, line_no, product_id, name, unit, qty, unit_price, vat_code) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)', [ctx.tenantId, id, i + 1, l.productId ?? null, l.name, l.unit, l.qty, l.unitPrice, l.vatCode ?? null]);
  }
  await audit(tx, ctx, 'sales', 'contract.created', number);
  return getContract(tx, ctx, id);
}

const SELECT = `SELECT c.*, p.name AS partner_name,
  (SELECT coalesce(sum(round(l.qty * l.unit_price, 2)), 0) FROM sales_contract_line l WHERE l.contract_id = c.id) AS period_net
  FROM sales_contract c JOIN partner p ON p.id = c.partner_id`;

function nextBilling(c: Pick<ContractRow, 'start_date' | 'end_date' | 'cycle' | 'billed_periods' | 'status'>) {
  if (c.status !== 'active') return null;
  const p = billingPeriod(d10(c.start_date), c.cycle, c.billed_periods, c.end_date ? d10(c.end_date) : null);
  return isExhausted({ start: d10(c.start_date), endDate: c.end_date ? d10(c.end_date) : null, cycle: c.cycle }, c.billed_periods) ? null : p.start;
}

export async function getContract(tx: Tx, ctx: Ctx, id: string) {
  need(ctx, 'sales', 'viewer');
  if (!uuid.safeParse(id).success) throw new AppError('not_found', 'Hợp đồng không tồn tại');
  const c = (await tx.query(`${SELECT} WHERE c.id = $1`, [id])).rows[0];
  if (!c) throw new AppError('not_found', 'Hợp đồng không tồn tại');
  const lines = (await tx.query('SELECT * FROM sales_contract_line WHERE contract_id = $1 ORDER BY line_no', [id])).rows;
  const billings = (await tx.query(
    `SELECT b.period_index, b.period_start, b.period_end, b.invoice_id, i.number AS invoice_number, i.status AS invoice_status, i.total
       FROM sales_contract_billing b JOIN invoice i ON i.id = b.invoice_id WHERE b.contract_id = $1 ORDER BY b.period_index`, [id])).rows;
  return { ...c, lines, billings, next_billing: nextBilling(c) };
}

export async function listContracts(tx: Tx, ctx: Ctx, q: { status?: string; partnerId?: string }) {
  need(ctx, 'sales', 'viewer');
  const where: string[] = [];
  const params: unknown[] = [];
  if (q.status) where.push(`c.status = $${params.push(q.status)}`);
  if (q.partnerId && uuid.safeParse(q.partnerId).success) where.push(`c.partner_id = $${params.push(q.partnerId)}`);
  const rows = (await tx.query(`${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY c.start_date DESC, c.number DESC LIMIT 500`, params)).rows;
  return rows.map((c) => { const nb = nextBilling(c); return { ...c, next_billing: nb, due: !!nb && nb <= ctx.today }; });
}

export async function activateContract(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  need(ctx, 'sales', 'manager');
  const c = await lockRow<ContractRow>(tx, 'sales_contract', id, 'Hợp đồng');
  checkVersion(c, version);
  if (c.status !== 'draft') throw new AppError('state', 'Chỉ hợp đồng nháp mới đưa vào hiệu lực');
  await tx.query("UPDATE sales_contract SET status = 'active', version = version + 1, updated_at = now(), updated_by = $2 WHERE id = $1", [id, ctx.userId]);
  await audit(tx, ctx, 'sales', 'contract.activated', c.number);
  return getContract(tx, ctx, id);
}

/** Lập hoá đơn nháp cho mọi kỳ đã đến hạn của một hợp đồng (đã khoá hàng); hết kỳ thì hết hạn hoặc tự gia hạn một năm */
async function billLocked(tx: Tx, ctx: Ctx, c: ContractRow) {
  if (c.status !== 'active') throw new AppError('state', 'Hợp đồng chưa có hiệu lực hoặc đã đóng');
  const start = d10(c.start_date);
  const endDate = c.end_date ? d10(c.end_date) : null;
  const periods = duePeriods({ start, endDate, cycle: c.cycle }, c.billed_periods, ctx.today);
  const lines = (await tx.query('SELECT * FROM sales_contract_line WHERE contract_id = $1 ORDER BY line_no', [c.id])).rows;
  // người quản lý bán hàng cho phép lập hoá đơn NHÁP theo hợp đồng mà không cần quyền tài chính; phát hành vẫn do tài chính (có phê duyệt)
  const draftCtx: Ctx = { ...ctx, access: { ...ctx.access, finance: ctx.access.finance === 'manager' || ctx.access.finance === 'admin' ? ctx.access.finance : 'member' } };
  const invoices: { id: string; number: string | null; period: string }[] = [];
  for (const p of periods) {
    const inv = await createInvoice(tx, draftCtx, {
      partnerId: c.partner_id, dealRef: undefined, contactName: '',
      lines: lines.map((l) => ({ productId: l.product_id ?? undefined, name: `${l.name} (${p.start} → ${p.end})`, unit: l.unit || undefined, qty: Number(l.qty), unitPrice: Number(l.unit_price), discountPct: 0, vatCode: l.vat_code ?? undefined })),
    }) as unknown as { id: string; number: string | null };
    await tx.query('INSERT INTO sales_contract_billing (tenant_id, contract_id, period_index, period_start, period_end, invoice_id, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7)', [ctx.tenantId, c.id, p.index, p.start, p.end, inv.id, ctx.userId]);
    invoices.push({ id: inv.id, number: inv.number, period: `${p.start}..${p.end}` });
  }
  const billed = c.billed_periods + periods.length;
  let status = 'active';
  let end = endDate;
  if (endDate && isExhausted({ start, endDate, cycle: c.cycle }, billed)) {
    if (c.auto_renew) end = addMonths(endDate, 12);
    else status = 'expired';
  }
  if (periods.length || status !== 'active' || end !== endDate) {
    await tx.query('UPDATE sales_contract SET billed_periods = $2, status = $3, end_date = $4, version = version + 1, updated_at = now(), updated_by = $5 WHERE id = $1', [c.id, billed, status, end, ctx.userId]);
  }
  if (periods.length) await audit(tx, ctx, 'sales', 'contract.billed', c.number, { periods: periods.length });
  return invoices;
}

export async function billContract(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  need(ctx, 'sales', 'manager');
  const c = await lockRow<ContractRow>(tx, 'sales_contract', id, 'Hợp đồng');
  checkVersion(c, version);
  const invoices = await billLocked(tx, ctx, c);
  return { contract: await getContract(tx, ctx, id), invoices };
}

/** Lập hoá đơn cho tất cả hợp đồng đang hiệu lực đã đến hạn (chạy tay hoặc theo lịch) */
export async function runDueContracts(tx: Tx, ctx: Ctx) {
  need(ctx, 'sales', 'manager');
  const ids = (await tx.query("SELECT id FROM sales_contract WHERE status = 'active' ORDER BY start_date, number")).rows.map((r) => r.id as string);
  const out: { contract: string; invoices: number }[] = [];
  for (const id of ids) {
    const c = await lockRow<ContractRow>(tx, 'sales_contract', id, 'Hợp đồng');
    const inv = await billLocked(tx, ctx, c);
    if (inv.length) out.push({ contract: c.number, invoices: inv.length });
  }
  return { billed: out, invoices: out.reduce((s, x) => s + x.invoices, 0) };
}

export async function renewContract(tx: Tx, ctx: Ctx, id: string, input: { endDate?: string; version?: number }) {
  need(ctx, 'sales', 'manager');
  const end = date.safeParse(input.endDate);
  if (!end.success) throw bad('Ngày kết thúc mới không hợp lệ', 'endDate');
  const c = await lockRow<ContractRow>(tx, 'sales_contract', id, 'Hợp đồng');
  checkVersion(c, input.version);
  if (c.status !== 'active') throw new AppError('state', 'Chỉ gia hạn hợp đồng đang hiệu lực');
  if (c.end_date && end.data <= d10(c.end_date)) throw bad('Ngày kết thúc mới phải sau ngày hiện tại của hợp đồng', 'endDate');
  await tx.query('UPDATE sales_contract SET end_date = $2, version = version + 1, updated_at = now(), updated_by = $3 WHERE id = $1', [id, end.data, ctx.userId]);
  await audit(tx, ctx, 'sales', 'contract.renewed', c.number, { endDate: end.data });
  return getContract(tx, ctx, id);
}

export async function terminateContract(tx: Tx, ctx: Ctx, id: string, input: { reason?: string; date?: string; version?: number }) {
  need(ctx, 'sales', 'manager');
  const reason = String(input.reason ?? '').trim();
  if (reason.length < 3) throw bad('Chấm dứt hợp đồng cần lý do', 'reason');
  const c = await lockRow<ContractRow>(tx, 'sales_contract', id, 'Hợp đồng');
  checkVersion(c, input.version);
  if (c.status !== 'active') throw new AppError('state', 'Chỉ chấm dứt hợp đồng đang hiệu lực');
  const day = input.date && date.safeParse(input.date).success ? input.date : ctx.today;
  await tx.query("UPDATE sales_contract SET status = 'terminated', terminated_on = $2, termination_reason = $3, version = version + 1, updated_at = now(), updated_by = $4 WHERE id = $1", [id, day, reason, ctx.userId]);
  await audit(tx, ctx, 'sales', 'contract.terminated', c.number, { reason });
  return getContract(tx, ctx, id);
}
