// 0011 import-bank: nhập dữ liệu (Q25), chứng từ lịch sử chỉ vào kỳ đã khoá, sao kê + đối soát (Q26), lưu trữ và phân vùng (Q29, Q30)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONSUMERS } from '../src/consumers';
import { type Ctx, type Db, type Tx, inTenant } from '../src/db';
import * as bank from '../src/modules/finance/bank';
import * as importer from '../src/modules/finance/importer';
import * as finance from '../src/modules/finance/service';
import * as sales from '../src/modules/sales/service';
import { drainOutbox } from '../src/platform/outbox';
import { DEMO } from '../src/seed';
import { TODAY, freshDb } from './setup';

let db: Db;
let ids: Awaited<ReturnType<typeof freshDb>>['ids'];
const ctxOf = (tenant: string, user = 'u-owner'): Ctx => ({
  tenantId: ids[tenant].id,
  userId: ids[tenant].users[user],
  access: Object.fromEntries(Object.entries(DEMO.users.find((u) => u.code === user)!.access)) as Ctx['access'],
  today: TODAY,
});
const as = <T>(tenant: string, fn: (tx: Tx, ctx: Ctx) => Promise<T>) => inTenant(db, ctxOf(tenant), (tx) => fn(tx, ctxOf(tenant)));
const sql = (tenant: string, text: string, params: unknown[] = []) => as(tenant, (tx) => tx.query(text, params));
let seq = 0;
const sha = () => (++seq).toString(16).padStart(64, 'a');

/** Tạo lô, kiểm tra, ghi (hoặc chạy thử) */
async function run(tenant: string, kind: 'partner' | 'invoice' | 'receipt' | 'journal', rows: { sourceKey: string; data: Record<string, unknown> }[], opts: { dryRun?: boolean; file?: string } = {}) {
  const b = await as(tenant, (tx, c) => importer.createBatch(tx, c, { source: 'misa', kind, fileName: `${kind}.xlsx`, fileSha256: opts.file ?? sha(), rows }));
  const v = await as(tenant, (tx, c) => importer.validateBatch(tx, c, b.id, 1));
  const out = await as(tenant, (tx, c) => importer.commitBatch(tx, c, b.id, { version: 2, dryRun: opts.dryRun }));
  return { validated: v, out };
}

beforeAll(async () => {
  ({ db, ids } = await freshDb());
  // khoá kỳ 01/2026 để nhập chứng từ lịch sử
  const p = (await sql('anphu', "SELECT id, version FROM fiscal_period WHERE start_date = '2026-01-01'")).rows[0];
  await as('anphu', (tx, c) => finance.closePeriod(tx, c, p.id, p.version));
});
afterAll(() => db.end());

describe('nhập dữ liệu (Q25)', () => {
  it('đối tác: kiểm tra từng dòng, ghi theo mã ngoài; nhập lại cùng mã bỏ qua', async () => {
    const rows = [
      { sourceKey: 'MISA-KH-01', data: { code: 'KH-M01', name: 'Công ty Cũ 1', taxCode: '0101234567' } },
      { sourceKey: 'MISA-KH-02', data: { code: 'KH-M02', name: 'Công ty Cũ 2', taxCode: '12345' } },
    ];
    const { validated, out } = await run('anphu', 'partner', rows);
    expect(validated.counts).toEqual({ total: 2, ok: 1, error: 1, skipped: 0 });
    expect(validated.rows[1]).toMatchObject({ status: 'error', errors: [{ field: 'taxCode' }] });
    expect(out.counts).toMatchObject({ imported: 1, failed: 0 });
    const again = await run('anphu', 'partner', rows.slice(0, 1));
    expect(again.validated.counts).toMatchObject({ skipped: 1, ok: 0 });
  });
  it('một tệp chỉ ghi một lần', async () => {
    const file = sha();
    await run('anphu', 'partner', [{ sourceKey: 'MISA-KH-03', data: { code: 'KH-M03', name: 'Công ty Cũ 3' } }], { file });
    await expect(run('anphu', 'partner', [{ sourceKey: 'MISA-KH-04', data: { code: 'KH-M04', name: 'Công ty Cũ 4' } }], { file })).rejects.toMatchObject({ code: '23505' });
  });
  it('hoá đơn và phiếu thu lịch sử: cờ imported, không bút toán tự động, chỉ trong kỳ đã khoá', async () => {
    const inv = [
      { sourceKey: 'MISA-HD-01', data: { number: 'MISA-0001', issueDate: '2026-01-15', partnerCode: 'KH-M01', lines: [{ name: 'Hàng cũ', qty: 2, unitPrice: 500000, vatCode: '10' }] } },
      { sourceKey: 'MISA-HD-02', data: { number: 'MISA-0002', issueDate: '2026-03-15', partnerCode: 'KH-M01', lines: [{ name: 'Hàng cũ', qty: 1, unitPrice: 1000, vatCode: '10' }] } },
    ];
    const { out } = await run('anphu', 'invoice', inv);
    expect(out.counts).toMatchObject({ imported: 1, failed: 1 });
    expect(out.results[1].error).toMatchObject({ code: 'VV021' });
    const h = (await sql('anphu', "SELECT * FROM invoice WHERE number = 'MISA-0001'")).rows[0];
    expect(h).toMatchObject({ imported: true, status: 'issued', total: 1100000, external_ref: 'MISA-HD-01' });
    expect((await sql('anphu', "SELECT count(*)::int AS n FROM journal_entry WHERE source_id = $1", [h.id])).rows[0].n).toBe(0);
    const { out: r } = await run('anphu', 'receipt', [{ sourceKey: 'MISA-PT-01', data: { number: 'MISA-PT-0001', date: '2026-01-20', amount: 600000, invoiceSourceKey: 'MISA-HD-01' } }]);
    expect(r.counts).toMatchObject({ imported: 1 });
    expect((await sql('anphu', 'SELECT status, paid_amount FROM invoice WHERE id = $1', [h.id])).rows[0]).toEqual({ status: 'partial', paid_amount: 600000 });
  });
  it('erp_app không tự đặt cờ imported (chỉ qua hàm import_*)', async () => {
    await expect(sql('anphu', "INSERT INTO invoice (tenant_id, partner_id, payment_term_days, currency, net, vat, total, imported, created_by, updated_by) VALUES ($1, $2, 0, 'VND', 0, 0, 0, true, $3, $3)",
      [ids.anphu.id, ids.anphu.partners['KH-0001'], ids.anphu.users['u-owner']])).rejects.toMatchObject({ code: '42501' });
  });
  it('bút toán số dư đầu kỳ: cân Nợ/Có, tài khoản chi tiết; chạy thử không ghi gì', async () => {
    const rows = [{ sourceKey: 'OB-2026', data: { number: 'SD-2026', date: '2026-01-01', lines: [{ account: '1111', debit: 50000000 }, { account: '4111', credit: 50000000 }] } }];
    const leaf = async (prefix: string) => (await sql('anphu', "SELECT code FROM gl_account a WHERE code LIKE $1 || '%' AND NOT EXISTS (SELECT 1 FROM gl_account c WHERE c.parent_code = a.code) ORDER BY code LIMIT 1", [prefix])).rows[0].code as string;
    const cash = await leaf('111');
    const equity = await leaf('411');
    await expect(run('anphu', 'journal', [{ sourceKey: 'OB-P', data: { number: 'SD-P', date: '2026-01-01', lines: [{ account: '411', debit: 1 }, { account: cash, credit: 1 }] } }]).then((x) => x.validated.rows[0].errors)).resolves.toEqual([{ field: 'lines.0.account', message: 'Tài khoản 411 không có hoặc không phải tài khoản chi tiết' }]);
    rows[0].data.lines = [{ account: cash, debit: 50000000 }, { account: equity, credit: 50000000 }];
    const dry = await run('anphu', 'journal', rows, { dryRun: true });
    expect(dry.out).toMatchObject({ dryRun: true, counts: { imported: 1 }, deferredError: null });
    expect((await sql('anphu', "SELECT count(*)::int AS n FROM journal_entry WHERE number = 'SD-2026'")).rows[0].n).toBe(0);
    const { out } = await run('anphu', 'journal', [{ ...rows[0], sourceKey: 'OB-2026b' }]);
    expect(out.counts).toMatchObject({ imported: 1 });
    expect((await sql('anphu', "SELECT imported, kind FROM journal_entry WHERE number = 'SD-2026'")).rows[0]).toEqual({ imported: true, kind: 'opening' });
    const unbalanced = await run('anphu', 'journal', [{ sourceKey: 'OB-X', data: { number: 'SD-X', date: '2026-01-01', lines: [{ account: cash, debit: 1 }, { account: equity, credit: 2 }] } }]);
    expect(unbalanced.validated.rows[0]).toMatchObject({ status: 'error' });
  });
});

describe('ngân hàng và đối soát (Q26)', () => {
  let accountId: string;
  let invoice: { id: string; number: string | null; total: number };
  let statement: Awaited<ReturnType<typeof bank.getStatement>>;
  const mapping = { date: 'Ngày', credit: 'Ghi có', debit: 'Ghi nợ', description: 'Nội dung', ref: 'Số GD' };
  it('tài khoản ngân hàng hạch toán vào 112', async () => {
    await expect(as('anphu', (tx, c) => bank.createBankAccount(tx, c, { bankCode: 'VCB', bankName: 'Vietcombank', accountNo: '0071000123456', accountName: 'CTY AN PHU', glAccountCode: '131' }))).rejects.toMatchObject({ code: 'VV018' });
    accountId = (await as('anphu', (tx, c) => bank.createBankAccount(tx, c, { bankCode: 'VCB', bankName: 'Vietcombank', accountNo: '0071000123456', accountName: 'CTY AN PHU', isDefault: true }))).id;
  });
  it('sao kê: số dư đầu + phát sinh = số dư cuối; dòng lỗi báo theo số dòng', async () => {
    const o = await as('anphu', (tx, c) => sales.createOrder(tx, c, { partnerId: ids.anphu.partners['KH-0001'], lines: [{ name: 'Hàng', qty: 1, unitPrice: 2000000, vatCode: '10' }] }));
    await as('anphu', (tx, c) => sales.confirmOrder(tx, c, o.id, 1));
    await as('anphu', (tx, c) => sales.deliver(tx, c, o.id, { lines: [{ orderLineId: o.lines[0].id, qty: 1 }] }));
    await drainOutbox(db, CONSUMERS, { today: TODAY });
    const d = await as('anphu', (tx, c) => finance.invoiceFromOrder(tx, c, o.id));
    invoice = await as('anphu', (tx, c) => finance.issueInvoice(tx, c, d.id, 1));
    const rows = [
      { 'Ngày': '23/11/2026', 'Ghi có': '2.200.000', 'Ghi nợ': '', 'Nội dung': `CTY KH TT ${invoice.number!.replace(/-/g, '')}`, 'Số GD': 'FT001' },
      { 'Ngày': '23/11/2026', 'Ghi có': '', 'Ghi nợ': '11.000', 'Nội dung': 'Phi SMS Banking', 'Số GD': 'FT002' },
    ];
    const base = { bankAccountId: accountId, periodFrom: '2026-11-01', periodTo: '2026-11-30', openingBalance: 1000000, mapping };
    await expect(as('anphu', (tx, c) => bank.importStatement(tx, c, { ...base, closingBalance: 1, fileSha256: sha(), rows }))).rejects.toMatchObject({ code: 'VV003' });
    await expect(as('anphu', (tx, c) => bank.importStatement(tx, c, { ...base, closingBalance: 3189000, fileSha256: sha(), rows: [...rows, { 'Ngày': 'x', 'Ghi có': '1' }] }))).rejects.toMatchObject({ code: 'invalid' });
    statement = await as('anphu', (tx, c) => bank.importStatement(tx, c, { ...base, closingBalance: 3189000, fileSha256: sha(), rows }));
    expect(statement.lines.map((l: { amount: number; open: number }) => [l.amount, l.open])).toEqual([[2200000, 2200000], [-11000, 11000]]);
    // cùng mã giao dịch ở sao kê khác: trùng
    await expect(as('anphu', (tx, c) => bank.importStatement(tx, c, { ...base, openingBalance: 0, closingBalance: 2200000, fileSha256: sha(), rows: rows.slice(0, 1) }))).rejects.toMatchObject({ code: '23505' });
  });
  it('gợi ý theo số hoá đơn trong nội dung; lập phiếu thu từ dòng và đối soát ngay', async () => {
    const line = statement.lines[0];
    const s = await as('anphu', (tx, c) => bank.suggestFor(tx, c, line.id));
    expect(s[0]).toMatchObject({ kind: 'invoice', id: invoice.id, score: 90 });
    const r = await as('anphu', (tx, c) => bank.receiptFromLine(tx, c, line.id, invoice.id));
    expect(r.invoice).toMatchObject({ status: 'paid' });
    const after = await as('anphu', (tx, c) => bank.getStatement(tx, c, statement.id));
    expect(after.lines[0].open).toBe(0);
    await expect(as('anphu', (tx, c) => bank.reconcile(tx, c, line.id, { receiptId: r.receipt.id, amount: 1 }))).rejects.toMatchObject({ code: 'VV022' });
  });
  it('phiếu thu đã đối soát không đảo được; gỡ đối soát bằng dòng đảo rồi đảo phiếu', async () => {
    const rec = (await sql('anphu', 'SELECT * FROM reconciliation WHERE statement_line_id = $1', [statement.lines[0].id])).rows[0];
    await expect(as('anphu', (tx, c) => finance.reverseReceipt(tx, c, rec.receipt_id, { reason: 'Nhầm' }))).rejects.toMatchObject({ code: 'VV022' });
    await expect(sql('anphu', 'DELETE FROM reconciliation WHERE id = $1', [rec.id])).rejects.toMatchObject({ code: '42501' });
    await as('anphu', (tx, c) => bank.unreconcile(tx, c, rec.id, 'Khớp nhầm'));
    await expect(as('anphu', (tx, c) => bank.unreconcile(tx, c, rec.id, 'Lần hai'))).rejects.toMatchObject({ code: '23505' });
    await as('anphu', (tx, c) => finance.reverseReceipt(tx, c, rec.receipt_id, { reason: 'Nhầm' }));
  });
  it('dòng tiền ra không đối soát với phiếu thu; sao kê, dòng không sửa', async () => {
    const r = (await sql('anphu', "SELECT id FROM receipt WHERE kind = 'normal' AND method = 'bank' LIMIT 1")).rows[0];
    await expect(as('anphu', (tx, c) => bank.reconcile(tx, c, statement.lines[1].id, { receiptId: r.id, amount: 1 }))).rejects.toMatchObject({ code: 'VV022' });
    await expect(db.query('UPDATE bank_statement_line SET amount = 1 WHERE id = $1', [statement.lines[1].id])).rejects.toMatchObject({ code: 'VV005' });
  });
});

describe('lưu trữ và phân vùng (Q29, Q30)', () => {
  it('audit_log, event_outbox phân vùng theo tháng; RLS vẫn tách tenant', async () => {
    const parts = (await db.query("SELECT inhrelid::regclass::text AS p FROM pg_inherits WHERE inhparent = 'audit_log'::regclass")).rows.map((r) => r.p);
    expect(parts).toContain('audit_log_default');
    expect(parts.some((p: string) => /^audit_log_\d{6}$/.test(p))).toBe(true);
    expect((await db.query("SELECT relkind FROM pg_class WHERE relname = 'event_outbox'")).rows[0].relkind).toBe('p');
    const mine = (await sql('anphu', 'SELECT DISTINCT tenant_id FROM audit_log')).rows;
    expect(mine).toEqual([{ tenant_id: ids.anphu.id }]);
    expect((await db.query("SELECT ensure_month_partitions('audit_log', '2027-06-01', 0) AS n")).rows[0].n).toBe(1);
  });
  it('chính sách lưu: chứng từ kế toán 10 năm; dọn sự kiện đã phát', async () => {
    expect((await db.query("SELECT online_months FROM retention_policy WHERE class = 'accounting'")).rows[0].online_months).toBe(120);
    expect((await sql('anphu', 'SELECT DISTINCT retention_class FROM invoice')).rows).toEqual([{ retention_class: 'accounting' }]);
    const n = (await db.query("SELECT purge_published_events(now() + interval '1 day') AS n")).rows[0].n;
    expect(Number(n)).toBeGreaterThan(0);
    expect((await db.query('SELECT count(*)::int AS n FROM event_outbox WHERE published_at IS NOT NULL')).rows[0].n).toBe(0);
  });
});

describe('bảo trì hằng ngày', () => {
  it('chạy bằng vai trò relay: tạo phân vùng tháng tới, dọn outbox cũ', async () => {
    const { dailyMaintenance } = await import('../src/platform/maintenance');
    const r = await dailyMaintenance(db, { monthsAhead: 4, keepEventsDays: 0 });
    expect(r.partitions.audit_log).toBeGreaterThanOrEqual(0);
    expect(typeof r.purgedEvents).toBe('number');
  });
});

describe('Report P1: outbox hàng chết, processed_event theo tenant, nhật ký thay đổi', () => {
  it('consumer lỗi mãi: thử tối đa MAX_ATTEMPTS lần rồi chuyển hàng chết, không chặn sự kiện khác', async () => {
    const { MAX_ATTEMPTS } = await import('../src/platform/outbox');
    await sql('anphu', "INSERT INTO event_outbox (tenant_id, type, payload) VALUES ($1, 'test.broken', '{}')", [ids.anphu.id]);
    const broken = { name: 'test.broken', on: ['test.broken'], handle: async () => { throw new Error('hỏng'); } };
    for (let i = 0; i < MAX_ATTEMPTS; i++) await drainOutbox(db, [broken], { today: TODAY });
    const e = (await db.query("SELECT attempts, last_error, dead_at FROM event_outbox WHERE type = 'test.broken'")).rows[0];
    expect(e).toMatchObject({ attempts: MAX_ATTEMPTS, last_error: 'test.broken: hỏng' });
    expect(e.dead_at).not.toBeNull();
    // lần sau không lấy lại sự kiện chết
    const r = await drainOutbox(db, [broken], { today: TODAY });
    expect(r.failed).toEqual([]);
  });
  it('processed_event có tenant_id và RLS: tenant khác không thấy', async () => {
    await sql('anphu', "INSERT INTO event_outbox (tenant_id, type, payload) VALUES ($1, 'test.ok', '{}')", [ids.anphu.id]);
    await drainOutbox(db, [{ name: 'test.ok', on: ['test.ok'], handle: async () => {} }], { today: TODAY });
    expect((await sql('anphu', "SELECT count(*)::int AS n FROM processed_event WHERE consumer = 'test.ok'")).rows[0].n).toBe(1);
    expect((await sql('minhlong', "SELECT count(*)::int AS n FROM processed_event WHERE consumer = 'test.ok'")).rows[0].n).toBe(0);
  });
  it('sửa cấu hình ghi nhật ký cột đổi [trước, sau], không cần code nhớ ghi', async () => {
    const b = (await sql('anphu', 'SELECT id, bank_name, version FROM bank_account LIMIT 1')).rows[0];
    await sql('anphu', 'UPDATE bank_account SET bank_name = $2, version = version + 1 WHERE id = $1', [b.id, 'NH Đổi Tên']);
    const log = (await sql('anphu', "SELECT actor, meta FROM audit_log WHERE action = 'bank_account.changed' ORDER BY at DESC LIMIT 1")).rows[0];
    expect(log.meta.diff).toEqual({ bank_name: [b.bank_name, 'NH Đổi Tên'] });
    expect(log.actor).toBe(ids.anphu.users['u-owner']);
  });
});
