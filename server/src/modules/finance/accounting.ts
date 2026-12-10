// Kế toán sổ cái (màn Kế toán): hệ thống tài khoản, bút toán thủ công (nháp → ghi sổ → đảo), sổ cái, bảng cân đối phát sinh,
// năm tài chính. Báo cáo tài chính do frontend dựng từ bảng cân đối phát sinh (src/platform/accounting/statements.js).
// Số tiền ra vào là số nguyên đơn vị nhỏ nhất của tiền hạch toán (đồng; cent nếu USD), đúng như journal_line.
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { audit, checkVersion, lockRow, need } from '../../platform/core';
import { reverseLines, totals } from '../../../../src/platform/accounting/posting.js';
import { gate } from './approvals';
import { insertEntry } from './ledger';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const code = z.string().regex(/^\d{3,10}$/);

// ───────── Hệ thống tài khoản ─────────
export async function listAccounts(tx: Tx, ctx: Ctx, q: { active?: boolean; q?: string }) {
  need(ctx, 'finance', 'viewer');
  const conds: string[] = [];
  const args: unknown[] = [];
  if (q.active !== undefined) (args.push(q.active), conds.push(`a.active = $${args.length}`));
  if (q.q) (args.push(`%${q.q}%`), conds.push(`(a.code LIKE $${args.length} OR a.name ILIKE $${args.length})`));
  const rows = (await tx.query(
    `SELECT a.code, a.parent_code, a.name, a.name_en, a.type, a.normal, a.level, a.currency, a.active, a.custom, a.chart_id,
            EXISTS (SELECT 1 FROM journal_line l WHERE l.tenant_id = a.tenant_id AND l.account_code = a.code) AS used,
            NOT EXISTS (SELECT 1 FROM gl_account c WHERE c.tenant_id = a.tenant_id AND c.parent_code = a.code) AS leaf
       FROM gl_account a ${conds.length ? `WHERE ${conds.join(' AND ')}` : ''} ORDER BY a.code`, args)).rows;
  const map = (await tx.query('SELECT gl_accounts_map() AS m')).rows[0].m as Record<string, string>;
  const chart = (await tx.query('SELECT accounting_regime AS id FROM business_settings')).rows[0]?.id ?? null;
  return { chart, accounts: rows, postingMap: map };
}

export const AccountIn = z.object({ parentCode: code, code, name: z.string().trim().min(2).max(200), nameEn: z.string().trim().max(200).optional(), currency: z.string().length(3).optional() });
/** Mở tài khoản chi tiết dưới tài khoản cấp trên (tenant tự mở; số hiệu bắt đầu bằng số hiệu cấp trên) */
export async function createAccount(tx: Tx, ctx: Ctx, input: z.input<typeof AccountIn>) {
  need(ctx, 'finance', 'admin');
  const a = AccountIn.parse(input);
  if (!a.code.startsWith(a.parentCode) || a.code === a.parentCode) throw new AppError('invalid', 'Số hiệu phải bắt đầu bằng số hiệu tài khoản cấp trên và dài hơn', { field: 'code' });
  await tx.query(
    `INSERT INTO gl_account (tenant_id, code, chart_id, parent_code, name, name_en, type, normal, level, currency, custom) VALUES ($1, $2, '', $3, $4, $5, '', '', 0, $6, true)`,
    [ctx.tenantId, a.code, a.parentCode, a.name, a.nameEn ?? '', a.currency?.toUpperCase() ?? null],
  );
  await audit(tx, ctx, 'finance', 'account.created', a.code, { parent: a.parentCode });
  return (await listAccounts(tx, ctx, { q: a.code })).accounts.find((x: { code: string }) => x.code === a.code);
}

export const AccountPatch = z.object({ name: z.string().trim().min(2).max(200).optional(), nameEn: z.string().trim().max(200).optional(), active: z.boolean().optional() });
/** Đổi tên hoặc ngừng dùng/dùng lại tài khoản (không xoá; tài khoản đã ngừng không nhận bút toán mới, VV018) */
export async function updateAccount(tx: Tx, ctx: Ctx, accountCode: string, input: z.input<typeof AccountPatch>) {
  need(ctx, 'finance', 'admin');
  const p = AccountPatch.parse(input);
  const cur = (await tx.query('SELECT * FROM gl_account WHERE code = $1 FOR UPDATE', [accountCode])).rows[0];
  if (!cur) throw new AppError('not_found', 'Tài khoản không tồn tại');
  if (p.active === false) {
    const role = Object.entries((await tx.query('SELECT gl_accounts_map() AS m')).rows[0].m as Record<string, string>).find(([, v]) => v === accountCode);
    if (role) throw new AppError('state', `Tài khoản ${accountCode} đang là tài khoản mặc định cho "${role[0]}", đổi ánh xạ trước khi ngừng`);
  }
  await tx.query('UPDATE gl_account SET name = $2, name_en = $3, active = $4 WHERE code = $1', [accountCode, p.name ?? cur.name, p.nameEn ?? cur.name_en, p.active ?? cur.active]);
  await audit(tx, ctx, 'finance', 'account.updated', accountCode, p);
  return (await listAccounts(tx, ctx, { q: accountCode })).accounts.find((x: { code: string }) => x.code === accountCode);
}

// ───────── Bút toán thủ công ─────────
const LineIn = z.object({
  account: code,
  debit: z.number().int().min(0).default(0),
  credit: z.number().int().min(0).default(0),
  partnerId: z.string().uuid().nullish(),
  memo: z.string().max(300).optional(),
}).refine((l) => (l.debit > 0) !== (l.credit > 0), 'Mỗi dòng có Nợ hoặc Có, không cả hai');
export const DraftIn = z.object({ date, memo: z.string().trim().max(500).default(''), lines: z.array(LineIn).max(200).default([]) });
export const DraftPatch = z.object({ version: z.number().int(), date: date.optional(), memo: z.string().trim().max(500).optional(), lines: z.array(LineIn).max(200).optional() });

const draftOut = (d: Record<string, unknown> & { lines: { debit: number; credit: number }[] }) => ({ ...d, ...totals(d.lines.map((l) => ({ debit: l.debit, credit: l.credit }))), editable: d.status === 'draft' });

export async function createDraft(tx: Tx, ctx: Ctx, input: z.input<typeof DraftIn>) {
  need(ctx, 'finance', 'member');
  const d = DraftIn.parse(input);
  const r = (await tx.query('INSERT INTO journal_draft (tenant_id, date, memo, lines, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING *', [ctx.tenantId, d.date, d.memo, JSON.stringify(d.lines), ctx.userId])).rows[0];
  return draftOut(r);
}
export async function updateDraft(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof DraftPatch>) {
  need(ctx, 'finance', 'member');
  const p = DraftPatch.parse(input);
  const cur = await lockRow<{ version: number; status: string; date: string; memo: string; lines: unknown }>(tx, 'journal_draft', id, 'Nháp bút toán');
  checkVersion(cur, p.version);
  if (cur.status !== 'draft') throw new AppError('state', 'Nháp đã ghi sổ hoặc đã bỏ, không sửa được');
  const r = (await tx.query('UPDATE journal_draft SET date = $2, memo = $3, lines = $4, version = version + 1 WHERE id = $1 RETURNING *', [id, p.date ?? cur.date, p.memo ?? cur.memo, JSON.stringify(p.lines ?? cur.lines)])).rows[0];
  return draftOut(r);
}
export async function discardDraft(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  need(ctx, 'finance', 'member');
  const cur = await lockRow<{ version: number; status: string }>(tx, 'journal_draft', id, 'Nháp bút toán');
  checkVersion(cur, version);
  if (cur.status !== 'draft') throw new AppError('state', 'Nháp đã ghi sổ hoặc đã bỏ');
  const r = (await tx.query("UPDATE journal_draft SET status = 'discarded', version = version + 1 WHERE id = $1 RETURNING *", [id])).rows[0];
  return draftOut(r);
}
export async function listDrafts(tx: Tx, ctx: Ctx, status = 'draft') {
  need(ctx, 'finance', 'viewer');
  return (await tx.query('SELECT * FROM journal_draft WHERE status = $1 ORDER BY date DESC, created_at DESC LIMIT 200', [status])).rows.map(draftOut);
}
export async function getDraft(tx: Tx, ctx: Ctx, id: string) {
  need(ctx, 'finance', 'viewer');
  return draftOut(await lockRow(tx, 'journal_draft', id, 'Nháp bút toán').then(async (d) => (await tx.query('SELECT * FROM journal_draft WHERE id = $1', [(d as { id: string }).id])).rows[0]));
}

/** Ghi sổ nháp: phải cân Nợ = Có, ít nhất hai dòng, ngày trong kỳ đang mở; sinh bút toán kind = manual và khoá nháp */
export async function postDraft(tx: Tx, ctx: Ctx, id: string, version: number | undefined) {
  need(ctx, 'finance', 'manager');
  const d = await lockRow<{ id: string; version: number; status: string; date: string; memo: string; lines: { account: string; debit: number; credit: number; partnerId?: string | null; memo?: string }[] }>(tx, 'journal_draft', id, 'Nháp bút toán');
  checkVersion(d, version);
  if (d.status !== 'draft') throw new AppError('state', 'Nháp đã ghi sổ hoặc đã bỏ');
  const t = totals(d.lines);
  if (!t.balanced) throw new AppError('invalid', `Bút toán không cân hoặc thiếu dòng: Nợ ${t.debit} ≠ Có ${t.credit}`);
  const pend = await gate(tx, ctx, 'journal_post', id, t.debit, null);
  if (pend) return pend as never;
  const entry = await insertEntry(tx, ctx, {
    date: d.date, kind: 'manual', sourceType: 'manual', sourceId: d.id, memo: d.memo || 'Bút toán thủ công',
    lines: d.lines.map((l) => ({ account: l.account, debit: l.debit, credit: l.credit, partnerId: l.partnerId ?? null })),
  });
  await tx.query("UPDATE journal_draft SET status = 'posted', entry_id = $2, version = version + 1 WHERE id = $1", [id, entry.id]);
  await audit(tx, ctx, 'finance', 'journal.posted', entry.number, { debit: t.debit });
  return getEntry(tx, ctx, entry.id);
}

export const ReverseIn = z.object({ reason: z.string().trim().min(3), date: date.optional() });
/** Đảo bút toán thủ công (bút toán không sửa, không xoá): sinh bút toán đảo ngày chỉ định, mặc định ngày bút toán gốc nếu muộn hơn hôm nay */
export async function reverseEntry(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof ReverseIn>, today: string) {
  need(ctx, 'finance', 'manager');
  const r = ReverseIn.parse(input);
  const e = (await tx.query('SELECT * FROM journal_entry WHERE id = $1', [id])).rows[0];
  if (!e) throw new AppError('not_found', 'Bút toán không tồn tại');
  if (e.kind !== 'manual' && e.kind !== 'opening') throw new AppError('state', 'Chỉ đảo bút toán thủ công; bút toán tự động đảo bằng cách huỷ/đảo chứng từ gốc');
  if ((await tx.query('SELECT 1 FROM journal_entry WHERE reversal_of = $1', [id])).rows.length) throw new AppError('state', 'Bút toán đã được đảo');
  const lines = (await tx.query('SELECT * FROM journal_line WHERE entry_id = $1 ORDER BY line_no', [id])).rows.map((l) => ({ account: l.account_code, debit: Number(l.debit), credit: Number(l.credit), partnerId: l.partner_id }));
  const when = r.date ?? (e.date > today ? e.date : today);
  const rev = await insertEntry(tx, ctx, { date: when, kind: 'reversal', sourceType: 'manual', sourceId: e.source_id ?? e.id, reversalOf: id, legalEntityId: e.legal_entity_id, branchId: e.branch_id, memo: `Đảo ${e.number}: ${r.reason}`, lines: reverseLines(lines) });
  await audit(tx, ctx, 'finance', 'journal.reversed', e.number, { reason: r.reason, by: rev.number });
  return getEntry(tx, ctx, rev.id);
}

export async function listEntries(tx: Tx, ctx: Ctx, q: { from?: string; to?: string; kind?: string; q?: string; limit?: number }) {
  need(ctx, 'finance', 'viewer');
  const args: unknown[] = [];
  const conds: string[] = [];
  if (q.from) (args.push(q.from), conds.push(`e.date >= $${args.length}`));
  if (q.to) (args.push(q.to), conds.push(`e.date <= $${args.length}`));
  if (q.kind) (args.push(q.kind), conds.push(`e.kind = $${args.length}`));
  if (q.q) (args.push(`%${q.q}%`), conds.push(`(e.number ILIKE $${args.length} OR e.memo ILIKE $${args.length})`));
  args.push(Math.min(q.limit ?? 200, 500));
  return (await tx.query(
    `SELECT e.id, e.number, e.date, e.kind, e.source_type, e.source_id, e.memo, e.reversal_of, e.created_at,
            (SELECT coalesce(sum(debit), 0) FROM journal_line l WHERE l.tenant_id = e.tenant_id AND l.entry_id = e.id) AS total,
            (SELECT r.number FROM journal_entry r WHERE r.tenant_id = e.tenant_id AND r.reversal_of = e.id) AS reversed_by
       FROM journal_entry e ${conds.length ? `WHERE ${conds.join(' AND ')}` : ''} ORDER BY e.date DESC, e.number DESC LIMIT $${args.length}`, args)).rows;
}

export async function getEntry(tx: Tx, ctx: Ctx, id: string) {
  need(ctx, 'finance', 'viewer');
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError('not_found', 'Bút toán không tồn tại');
  const e = (await tx.query(
    `SELECT e.*, (SELECT r.number FROM journal_entry r WHERE r.tenant_id = e.tenant_id AND r.reversal_of = e.id) AS reversed_by,
            (SELECT o.number FROM journal_entry o WHERE o.tenant_id = e.tenant_id AND o.id = e.reversal_of) AS reversal_of_number
       FROM journal_entry e WHERE e.id = $1`, [id])).rows[0];
  if (!e) throw new AppError('not_found', 'Bút toán không tồn tại');
  e.lines = (await tx.query(
    `SELECT l.line_no, l.account_code, a.name AS account_name, l.debit, l.credit, l.partner_id, p.name AS partner_name, l.memo, l.currency, l.amount_cur
       FROM journal_line l JOIN gl_account a ON a.tenant_id = l.tenant_id AND a.code = l.account_code
       LEFT JOIN partner p ON p.tenant_id = l.tenant_id AND p.id = l.partner_id WHERE l.entry_id = $1 ORDER BY l.line_no`, [id])).rows;
  return e;
}

// ───────── Sổ cái và bảng cân đối phát sinh ─────────
/**
 * Sổ chi tiết một tài khoản (gồm các tài khoản con) trong khoảng ngày: dư đầu kỳ, từng dòng với dư lũy kế, dư cuối kỳ.
 * Dư theo chiều Nợ (+) / Có (−). partner lọc theo đối tác.
 */
export async function ledger(tx: Tx, ctx: Ctx, q: { account?: string; partner?: string; from?: string; to?: string }) {
  need(ctx, 'finance', 'viewer');
  if (!q.account || !/^\d{3,10}$/.test(q.account)) throw new AppError('invalid', 'Chọn tài khoản (3–10 chữ số)', { field: 'account' });
  const from = q.from ?? '0001-01-01';
  const to = q.to ?? '9999-12-31';
  const args = [`${q.account}%`, q.partner ?? null];
  const open = (await tx.query(
    `SELECT coalesce(sum(l.debit - l.credit), 0) AS bal FROM journal_line l JOIN journal_entry e ON e.tenant_id = l.tenant_id AND e.id = l.entry_id
      WHERE l.account_code LIKE $1 AND ($2::uuid IS NULL OR l.partner_id = $2) AND e.date < $3`, [...args, from])).rows[0].bal as number;
  const rows = (await tx.query(
    `SELECT e.id AS entry_id, e.number, e.date, e.kind, e.source_type, e.source_id, e.memo AS entry_memo, l.line_no, l.account_code, l.debit, l.credit, l.partner_id, p.name AS partner_name
       FROM journal_line l JOIN journal_entry e ON e.tenant_id = l.tenant_id AND e.id = l.entry_id
       LEFT JOIN partner p ON p.tenant_id = l.tenant_id AND p.id = l.partner_id
      WHERE l.account_code LIKE $1 AND ($2::uuid IS NULL OR l.partner_id = $2) AND e.date >= $3 AND e.date <= $4
      ORDER BY e.date, e.number, l.line_no LIMIT 5000`, [...args, from, to])).rows;
  let run = Number(open);
  const lines = rows.map((r) => ((run += Number(r.debit) - Number(r.credit)), { ...r, balance: run }));
  const acc = (await tx.query('SELECT code, name, normal FROM gl_account WHERE code = $1', [q.account])).rows[0] ?? null;
  return {
    account: acc, from: q.from ?? null, to: q.to ?? null, open: Number(open), lines, close: run,
    debit: lines.reduce((s, l) => s + Number(l.debit), 0), credit: lines.reduce((s, l) => s + Number(l.credit), 0), truncated: rows.length >= 5000,
  };
}

/** Số liệu theo tài khoản chi tiết: dư đầu (trước from), phát sinh Nợ/Có trong from..to. Frontend gộp cấp và dựng báo cáo. */
export async function trialBalance(tx: Tx, ctx: Ctx, q: { from?: string; to?: string }) {
  need(ctx, 'finance', 'viewer');
  if (!q.from || !q.to) throw new AppError('invalid', 'Cần from và to (YYYY-MM-DD)');
  const rows = (await tx.query(
    `SELECT l.account_code AS code,
            coalesce(sum(l.debit - l.credit) FILTER (WHERE e.date < $1), 0)::bigint AS open,
            coalesce(sum(l.debit) FILTER (WHERE e.date >= $1 AND e.date <= $2), 0)::bigint AS debit,
            coalesce(sum(l.credit) FILTER (WHERE e.date >= $1 AND e.date <= $2), 0)::bigint AS credit
       FROM journal_line l JOIN journal_entry e ON e.tenant_id = l.tenant_id AND e.id = l.entry_id
      WHERE e.date <= $2 GROUP BY l.account_code ORDER BY l.account_code`, [q.from, q.to])).rows;
  const accounts = (await tx.query('SELECT code, parent_code, name, name_en, type, normal, level FROM gl_account ORDER BY code')).rows;
  const cur = (await tx.query('SELECT currency FROM tenant')).rows[0]?.currency ?? 'VND';
  return { from: q.from, to: q.to, currency: cur, rows: rows.map((r) => ({ code: r.code, open: Number(r.open), debit: Number(r.debit), credit: Number(r.credit) })), accounts };
}

// ───────── Năm tài chính ─────────
export async function listFiscalYears(tx: Tx, ctx: Ctx) {
  need(ctx, 'finance', 'viewer');
  const years = (await tx.query('SELECT * FROM fiscal_year ORDER BY start_date')).rows;
  const periods = (await tx.query('SELECT * FROM fiscal_period ORDER BY start_date')).rows;
  return years.map((y) => ({ ...y, periods: periods.filter((p) => p.fiscal_year_id === y.id) }));
}
