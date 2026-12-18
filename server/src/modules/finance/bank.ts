// Ngân hàng (Q26 = C thiết kế, làm B trước; migration 0011): tài khoản, nạp sao kê (tệp đã đọc thành dòng), gợi ý và ghi đối soát.
// Phân tích số tiền, ngày, nội dung chuyển khoản là hàm thuần ở src/platform/bank/match.js (có unit test).
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { audit, need } from '../../platform/core';
import { cmp, sub, toNumber } from '../../platform/decimal.js';
import { parseStatementRows, suggestMatches } from '../../../../src/platform/bank/match.js';
import { openAmount, recordReceipt } from './service';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const BankAccountIn = z.object({
  bankCode: z.string().regex(/^[A-Z0-9]{2,12}$/), bankName: z.string().trim().min(1), accountNo: z.string().regex(/^[0-9A-Za-z]{4,30}$/),
  accountName: z.string().trim().min(1), currency: z.string().length(3).default('VND'), glAccountCode: z.string().default('112'), isDefault: z.boolean().default(false),
});
export const StatementIn = z.object({
  bankAccountId: z.string().uuid(), periodFrom: date, periodTo: date, openingBalance: z.union([z.number(), z.string()]), closingBalance: z.union([z.number(), z.string()]),
  fileSha256: z.string().regex(/^[0-9a-f]{64}$/),
  mapping: z.object({ date: z.string(), amount: z.string().optional(), credit: z.string().optional(), debit: z.string().optional(), description: z.string(), ref: z.string().optional(), counterpartyName: z.string().optional(), counterpartyAccount: z.string().optional() })
    .refine((m) => !!m.amount !== !!(m.credit && m.debit), { message: 'Ánh xạ cột số tiền: amount hoặc credit + debit' }),
  rows: z.array(z.record(z.string(), z.unknown())).min(1).max(20000),
});

export async function createBankAccount(tx: Tx, ctx: Ctx, input: z.input<typeof BankAccountIn>) {
  need(ctx, 'finance', 'admin');
  const v = BankAccountIn.parse(input);
  return (await tx.query(
    'INSERT INTO bank_account (tenant_id, bank_code, bank_name, account_no, account_name, currency, gl_account_code, is_default) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *',
    [ctx.tenantId, v.bankCode, v.bankName, v.accountNo, v.accountName, v.currency, v.glAccountCode, v.isDefault],
  )).rows[0];
}

/** Nạp sao kê: mọi dòng phải đọc được (lỗi trả về theo số dòng, không nạp phần nào); CSDL kiểm số dư và trùng mã giao dịch */
export async function importStatement(tx: Tx, ctx: Ctx, input: z.input<typeof StatementIn>) {
  need(ctx, 'finance', 'member');
  const v = StatementIn.parse(input);
  const lines = parseStatementRows(v.rows, v.mapping);
  const bad = lines.filter((l: { error?: string }) => l.error);
  if (bad.length) throw new AppError('invalid', `Sao kê có ${bad.length} dòng không đọc được`, bad);
  const id = (await tx.query(
    `INSERT INTO bank_statement (tenant_id, bank_account_id, period_from, period_to, opening_balance, closing_balance, source, file_sha256, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, 'file', $7, $8) RETURNING id`,
    [ctx.tenantId, v.bankAccountId, v.periodFrom, v.periodTo, String(v.openingBalance), String(v.closingBalance), v.fileSha256, ctx.userId],
  )).rows[0].id as string;
  for (const l of lines) {
    await tx.query(
      `INSERT INTO bank_statement_line (tenant_id, statement_id, bank_account_id, line_no, txn_date, amount, description, bank_ref, counterparty_name, counterparty_account)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [ctx.tenantId, id, v.bankAccountId, l.lineNo, l.date, l.amount, l.description, l.bankRef, l.counterpartyName, l.counterpartyAccount],
    );
  }
  await audit(tx, ctx, 'finance', 'bank_statement.imported', `${v.periodFrom}..${v.periodTo}`, { lines: lines.length });
  return getStatement(tx, ctx, id);
}

/** Sao kê kèm từng dòng: đã đối soát bao nhiêu, còn lại bao nhiêu */
export async function getStatement(tx: Tx, ctx: Ctx, id: string) {
  need(ctx, 'finance', 'viewer');
  const s = (await tx.query('SELECT * FROM bank_statement WHERE id = $1', [id])).rows[0];
  if (!s) throw new AppError('not_found', 'Sao kê không tồn tại');
  const lines = (await tx.query(
    `SELECT l.*, coalesce((SELECT sum(r.amount) FROM reconciliation r WHERE r.statement_line_id = l.id), 0) AS matched
       FROM bank_statement_line l WHERE l.statement_id = $1 ORDER BY l.line_no`, [id])).rows
    .map((l) => ({ ...l, open: toNumber(sub(l.amount < 0 ? -l.amount : l.amount, l.matched)) }));
  return { ...s, lines };
}

const lineOf = async (tx: Tx, id: string) => {
  const l = (await tx.query(
    `SELECT l.*, a.currency, coalesce((SELECT sum(r.amount) FROM reconciliation r WHERE r.statement_line_id = l.id), 0) AS matched
       FROM bank_statement_line l JOIN bank_account a ON a.id = l.bank_account_id WHERE l.id = $1`, [id])).rows[0];
  if (!l) throw new AppError('not_found', 'Dòng sao kê không tồn tại');
  return l;
};

/** Gợi ý đối soát cho một dòng tiền vào: phiếu thu chuyển khoản còn chưa đối soát hết, hoá đơn còn phải thu */
export async function suggestFor(tx: Tx, ctx: Ctx, lineId: string) {
  need(ctx, 'finance', 'viewer');
  const l = await lineOf(tx, lineId);
  const receipts = (await tx.query(
    `SELECT r.id, r.number, r.date, r.amount - coalesce((SELECT sum(x.amount) FROM reconciliation x WHERE x.receipt_id = r.id), 0) AS amount,
            coalesce((SELECT array_agg(i.number) FROM receipt_allocation a JOIN invoice i ON i.id = a.invoice_id WHERE a.receipt_id = r.id), '{}') AS invoice_numbers
       FROM receipt r WHERE r.kind = 'normal' AND r.method IN ('bank', 'card') AND r.currency = $1
        AND NOT EXISTS (SELECT 1 FROM receipt v WHERE v.reversal_of = r.id)`, [l.currency])).rows
    .filter((r) => cmp(r.amount, 0) > 0)
    .map((r) => ({ id: r.id, number: r.number, date: r.date, amount: r.amount, invoiceNumbers: r.invoice_numbers }));
  const invoices = (await tx.query("SELECT * FROM invoice WHERE status IN ('issued', 'partial') AND kind NOT IN ('adjust_down', 'adjust_info') AND currency = $1", [l.currency])).rows
    .map((i) => ({ id: i.id, number: i.number, balance: openAmount(i) }));
  return suggestMatches({ date: l.txn_date, amount: String(l.amount), description: l.description }, { receipts, invoices });
}

export const MatchIn = z.object({ receiptId: z.string().uuid().optional(), journalEntryId: z.string().uuid().optional(), amount: z.number().positive().optional() })
  .refine((m) => !!m.receiptId !== !!m.journalEntryId, { message: 'Cần receiptId hoặc journalEntryId' });

/** Ghi đối soát dòng sao kê ↔ phiếu thu/bút toán; mặc định số tiền = phần còn lại của dòng */
export async function reconcile(tx: Tx, ctx: Ctx, lineId: string, input: z.input<typeof MatchIn>) {
  need(ctx, 'finance', 'member');
  const v = MatchIn.parse(input);
  const l = await lineOf(tx, lineId);
  const amount = v.amount ?? toNumber(sub(l.amount < 0 ? -l.amount : l.amount, l.matched));
  return (await tx.query('INSERT INTO reconciliation (tenant_id, statement_line_id, receipt_id, journal_entry_id, amount, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
    [ctx.tenantId, lineId, v.receiptId ?? null, v.journalEntryId ?? null, amount, ctx.userId])).rows[0];
}

/** Gỡ đối soát: dòng đảo số âm (không xoá) */
export async function unreconcile(tx: Tx, ctx: Ctx, id: string, reason: string) {
  need(ctx, 'finance', 'member');
  if (String(reason || '').trim().length < 3) throw new AppError('invalid', 'Cần lý do', { field: 'reason' });
  const r = (await tx.query('SELECT * FROM reconciliation WHERE id = $1', [id])).rows[0];
  if (!r) throw new AppError('not_found', 'Đối soát không tồn tại');
  return (await tx.query(
    'INSERT INTO reconciliation (tenant_id, statement_line_id, receipt_id, journal_entry_id, amount, reversal_of, reason, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *',
    [ctx.tenantId, r.statement_line_id, r.receipt_id, r.journal_entry_id, -r.amount, id, reason, ctx.userId])).rows[0];
}

/** Tiền vào chưa có phiếu thu: lập phiếu thu chuyển khoản (ngày giao dịch) cho hoá đơn rồi đối soát ngay */
export async function receiptFromLine(tx: Tx, ctx: Ctx, lineId: string, invoiceId: string) {
  const l = await lineOf(tx, lineId);
  if (cmp(l.amount, 0) <= 0) throw new AppError('invalid', 'Dòng tiền ra không lập phiếu thu');
  const open = toNumber(sub(l.amount, l.matched));
  const r = await recordReceipt(tx, ctx, { invoiceId, amount: open, method: 'bank', date: l.txn_date });
  const rec = await reconcile(tx, ctx, lineId, { receiptId: r.receipt.id, amount: open });
  return { ...r, reconciliation: rec };
}
