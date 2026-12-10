// Ngân hàng (danh sách, đối soát nhìn từ phía sao kê), tỷ giá (xem, nhập tay, nhật ký lấy tỷ giá), pháp nhân và chi nhánh.
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { audit, checkVersion, lockRow, need } from '../../platform/core';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// ───────── Ngân hàng ─────────
export async function listBankAccounts(tx: Tx, ctx: Ctx) {
  need(ctx, 'finance', 'viewer');
  return (await tx.query(
    `SELECT a.id, a.bank_code, a.bank_name, a.account_no, a.account_name, a.currency, a.gl_account_code, a.is_default, a.active, a.version, a.legal_entity_id,
            (SELECT count(*)::int FROM bank_statement_line l WHERE l.bank_account_id = a.id
               AND abs(l.amount) > coalesce((SELECT sum(r.amount) FROM reconciliation r WHERE r.statement_line_id = l.id), 0)) AS open_lines
       FROM bank_account a ORDER BY a.active DESC, a.bank_code, a.account_no`)).rows;
}
export const BankPatch = z.object({ version: z.number().int(), accountName: z.string().trim().min(1).optional(), active: z.boolean().optional(), isDefault: z.boolean().optional() });
export async function updateBankAccount(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof BankPatch>) {
  need(ctx, 'finance', 'admin');
  const v = BankPatch.parse(input);
  const a = await lockRow<{ version: number; currency: string }>(tx, 'bank_account', id, 'Tài khoản ngân hàng');
  checkVersion(a, v.version);
  if (v.isDefault) await tx.query('UPDATE bank_account SET is_default = false, version = version + 1 WHERE currency = $1 AND is_default AND id <> $2', [a.currency, id]);
  const r = (await tx.query(
    'UPDATE bank_account SET account_name = coalesce($2, account_name), active = coalesce($3, active), is_default = coalesce($4, is_default) AND coalesce($3, active), version = version + 1 WHERE id = $1 RETURNING *',
    [id, v.accountName ?? null, v.active ?? null, v.isDefault ?? null])).rows[0];
  await audit(tx, ctx, 'finance', 'bank_account.updated', `${r.bank_code}:${r.account_no}`, v);
  return r;
}
export async function listStatements(tx: Tx, ctx: Ctx, bankAccountId?: string) {
  need(ctx, 'finance', 'viewer');
  return (await tx.query(
    `SELECT s.id, s.bank_account_id, s.period_from, s.period_to, s.opening_balance, s.closing_balance, s.created_at,
            count(l.id)::int AS lines,
            count(l.id) FILTER (WHERE abs(l.amount) <= coalesce((SELECT sum(r.amount) FROM reconciliation r WHERE r.statement_line_id = l.id), 0))::int AS matched
       FROM bank_statement s LEFT JOIN bank_statement_line l ON l.statement_id = s.id
      WHERE ($1::uuid IS NULL OR s.bank_account_id = $1) GROUP BY s.tenant_id, s.id ORDER BY s.period_to DESC, s.created_at DESC LIMIT 100`, [bankAccountId ?? null])).rows;
}
/** Các đối soát còn hiệu lực của một dòng (chưa bị đảo), để gỡ */
export async function lineReconciliations(tx: Tx, ctx: Ctx, lineId: string) {
  need(ctx, 'finance', 'viewer');
  return (await tx.query(
    `SELECT r.id, r.amount, r.receipt_id, r.journal_entry_id, rc.number AS receipt_number, j.number AS entry_number
       FROM reconciliation r LEFT JOIN receipt rc ON rc.id = r.receipt_id LEFT JOIN journal_entry j ON j.id = r.journal_entry_id
      WHERE r.statement_line_id = $1 AND r.reversal_of IS NULL
        AND NOT EXISTS (SELECT 1 FROM reconciliation x WHERE x.reversal_of = r.id) ORDER BY r.created_at`, [lineId])).rows;
}

// ───────── Tỷ giá ─────────
export async function listFxRates(tx: Tx, ctx: Ctx, q: { currency?: string; from?: string; to?: string }) {
  need(ctx, 'finance', 'viewer');
  return (await tx.query(
    `SELECT id, currency, date, kind, rate::float AS rate, source, reason, tenant_id IS NULL AS shared, created_at FROM fx_rate
      WHERE ($1::text IS NULL OR currency = $1) AND ($2::date IS NULL OR date >= $2) AND ($3::date IS NULL OR date <= $3)
      ORDER BY date DESC, currency, kind, (source = 'manual') DESC, created_at DESC LIMIT 400`, [q.currency ?? null, q.from ?? null, q.to ?? null])).rows;
}
export async function listFxFetches(tx: Tx, ctx: Ctx) {
  need(ctx, 'finance', 'viewer');
  return (await tx.query('SELECT id, source, fetched_at, rate_date, status, error, row_count FROM fx_rate_fetch ORDER BY fetched_at DESC LIMIT 30')).rows;
}
export const FxIn = z.object({
  currency: z.string().regex(/^[A-Z]{3}$/), date, kind: z.enum(['buy_cash', 'buy_transfer', 'sell']), rate: z.number().positive(), reason: z.string().trim().min(3, 'Cần lý do (ít nhất 3 ký tự)'),
});
/** Tỷ giá sửa tay của tenant: thêm dòng mới (không sửa dòng cũ); trong cùng ngày thắng tỷ giá ngân hàng */
export async function addManualFxRate(tx: Tx, ctx: Ctx, input: z.input<typeof FxIn>) {
  need(ctx, 'finance', 'manager');
  const v = FxIn.parse(input);
  const base = (await tx.query('SELECT currency FROM tenant WHERE id = $1', [ctx.tenantId])).rows[0]?.currency;
  if (v.currency === base) throw new AppError('invalid', 'Không đặt tỷ giá cho tiền tệ hạch toán', { field: 'currency' });
  const r = (await tx.query(
    `INSERT INTO fx_rate (tenant_id, currency, date, kind, rate, source, reason, created_by) VALUES ($1, $2, $3, $4, $5, 'manual', $6, $7)
     RETURNING id, currency, date, kind, rate::float AS rate, source, reason`, [ctx.tenantId, v.currency, v.date, v.kind, v.rate, v.reason, ctx.userId])).rows[0];
  await audit(tx, ctx, 'finance', 'fx_rate.manual', `${v.currency}@${v.date}`, { kind: v.kind, rate: v.rate });
  return r;
}

// ───────── Pháp nhân và chi nhánh ─────────
export async function listOrg(tx: Tx, ctx: Ctx) {
  need(ctx, 'finance', 'viewer');
  return {
    legalEntities: (await tx.query('SELECT id, code, name, tax_code, address, is_default, active FROM legal_entity ORDER BY is_default DESC, code')).rows,
    branches: (await tx.query('SELECT id, legal_entity_id, code, name, tax_code, address, is_head, active FROM branch ORDER BY legal_entity_id, is_head DESC, code')).rows,
  };
}
const taxCode = z.string().regex(/^(\d{10}|\d{12})$/, 'Mã số thuế gồm 10 hoặc 12 số');
const addr = z.object({ line: z.string().optional(), district: z.string().optional(), province: z.string().optional() }).default({});
export const EntityIn = z.object({ code: z.string().regex(/^[A-Z0-9_-]{2,20}$/, 'Mã gồm chữ hoa, số, - _ (2-20 ký tự)'), name: z.string().trim().min(2), taxCode: taxCode.optional(), address: addr });
export async function createLegalEntity(tx: Tx, ctx: Ctx, input: z.input<typeof EntityIn>) {
  need(ctx, 'finance', 'admin');
  const v = EntityIn.parse(input);
  const r = (await tx.query('INSERT INTO legal_entity (tenant_id, code, name, tax_code, address) VALUES ($1, $2, $3, $4, $5) RETURNING id, code, name, tax_code, address, is_default, active',
    [ctx.tenantId, v.code, v.name, v.taxCode ?? null, JSON.stringify(v.address)])).rows[0];
  await audit(tx, ctx, 'finance', 'legal_entity.created', v.code);
  return r;
}
export const OrgPatch = z.object({ name: z.string().trim().min(2).optional(), address: addr.optional(), active: z.boolean().optional() });
export async function updateLegalEntity(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof OrgPatch>) {
  need(ctx, 'finance', 'admin');
  const v = OrgPatch.parse(input);
  const cur = (await tx.query('SELECT * FROM legal_entity WHERE id = $1', [id])).rows[0];
  if (!cur) throw new AppError('not_found', 'Pháp nhân không tồn tại');
  if (cur.is_default && v.active === false) throw new AppError('state', 'Không ngừng pháp nhân mặc định');
  const r = (await tx.query('UPDATE legal_entity SET name = coalesce($2, name), address = coalesce($3, address), active = coalesce($4, active) WHERE id = $1 RETURNING id, code, name, tax_code, address, is_default, active',
    [id, v.name ?? null, v.address ? JSON.stringify(v.address) : null, v.active ?? null])).rows[0];
  await audit(tx, ctx, 'finance', 'legal_entity.updated', cur.code, v);
  return r;
}
export const BranchIn = z.object({ legalEntityId: z.string().uuid(), code: z.string().regex(/^[A-Z0-9_-]{2,20}$/), name: z.string().trim().min(2), taxCode: z.string().regex(/^\d{10}-\d{3}$/, 'MST chi nhánh dạng 0312345678-001').optional(), address: addr });
export async function createBranch(tx: Tx, ctx: Ctx, input: z.input<typeof BranchIn>) {
  need(ctx, 'finance', 'admin');
  const v = BranchIn.parse(input);
  const r = (await tx.query('INSERT INTO branch (tenant_id, legal_entity_id, code, name, tax_code, address) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, legal_entity_id, code, name, tax_code, address, is_head, active',
    [ctx.tenantId, v.legalEntityId, v.code, v.name, v.taxCode ?? null, JSON.stringify(v.address)])).rows[0];
  await audit(tx, ctx, 'finance', 'branch.created', v.code);
  return r;
}
export async function updateBranch(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof OrgPatch>) {
  need(ctx, 'finance', 'admin');
  const v = OrgPatch.parse(input);
  const cur = (await tx.query('SELECT * FROM branch WHERE id = $1', [id])).rows[0];
  if (!cur) throw new AppError('not_found', 'Chi nhánh không tồn tại');
  if (cur.is_head && v.active === false) throw new AppError('state', 'Không ngừng trụ sở');
  const r = (await tx.query('UPDATE branch SET name = coalesce($2, name), address = coalesce($3, address), active = coalesce($4, active) WHERE id = $1 RETURNING id, legal_entity_id, code, name, tax_code, address, is_head, active',
    [id, v.name ?? null, v.address ? JSON.stringify(v.address) : null, v.active ?? null])).rows[0];
  await audit(tx, ctx, 'finance', 'branch.updated', cur.code, v);
  return r;
}
