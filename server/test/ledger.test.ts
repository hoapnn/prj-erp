// 0009 ledger: hệ thống tài khoản TT99 mặc định (E1), sổ cái kép (Q7 = B), bút toán tự động từ hoá đơn/phiếu thu,
// chỉ thêm, chỉ hạch toán tài khoản chi tiết, chứng từ thiếu bút toán bị chặn lúc COMMIT, chênh lệch tỷ giá 515/635
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONSUMERS } from '../src/consumers';
import { type Ctx, type Db, type Tx, inTenant } from '../src/db';
import * as ledger from '../src/modules/finance/ledger';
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
const entries = (tenant: string, type: string, id: string) => as(tenant, (tx) => ledger.entriesFor(tx, type, id));
/** Dòng bút toán gọn: [tài khoản, Nợ, Có] */
const brief = (e: { lines: { account_code: string; debit: number | string; credit: number | string }[] }) =>
  e.lines.map((l) => [l.account_code, Number(l.debit), Number(l.credit)]);

async function issued(tenant: string, opts: { qty?: number; price?: number; currency?: string } = {}) {
  const o = await as(tenant, (tx, c) => sales.createOrder(tx, c, {
    partnerId: ids[tenant].partners['KH-0001'], currency: opts.currency,
    lines: [{ name: 'Hàng', qty: opts.qty ?? 2, unitPrice: opts.price ?? 1000000, vatCode: '10' }],
  }));
  await as(tenant, (tx, c) => sales.confirmOrder(tx, c, o.id, 1));
  await as(tenant, (tx, c) => sales.deliver(tx, c, o.id, { lines: [{ orderLineId: o.lines[0].id, qty: opts.qty ?? 2 }] }));
  await drainOutbox(db, CONSUMERS, { today: TODAY });
  const d = await as(tenant, (tx, c) => finance.invoiceFromOrder(tx, c, o.id));
  return as(tenant, (tx, c) => finance.issueInvoice(tx, c, d.id, 1));
}

beforeAll(async () => {
  ({ db, ids } = await freshDb());
});
afterAll(() => db.end());

describe('hệ thống tài khoản (E1)', () => {
  it('tenant mới dùng TT99: đủ tài khoản của chế độ, quy tắc hạch toán theo TT99', async () => {
    const n = (await db.query("SELECT count(*)::int AS n FROM gl_chart_account WHERE chart_id = 'tt99'")).rows[0].n;
    expect((await sql('anphu', 'SELECT count(*)::int AS n FROM gl_account')).rows[0].n).toBe(n);
    expect((await sql('anphu', 'SELECT gl_accounts_map() AS m')).rows[0].m).toMatchObject({ receivable: '131', revenue: '511', vat_out: '33311', bank: '112', fx_gain: '515', fx_loss: '635' });
  });
  it('đổi chế độ khi chưa có chứng từ dựng lại bản tài khoản (TT200: doanh thu 5111)', async () => {
    const t = (await db.query("SELECT create_tenant('regco', 'Đổi chế độ', '2026-01-01') AS id")).rows[0].id;
    const c = await db.connect();
    try {
      await c.query('BEGIN');
      await c.query('SET LOCAL ROLE erp_app');
      await c.query("SELECT set_config('app.tenant_id', $1, true)", [t]);
      await c.query("UPDATE business_settings SET accounting_regime = 'tt200', version = version + 1");
      expect((await c.query('SELECT gl_accounts_map() AS m')).rows[0].m).toMatchObject({ revenue: '5111', bank: '1121', bank_fx: '1122' });
      expect((await c.query("SELECT DISTINCT chart_id FROM gl_account")).rows).toEqual([{ chart_id: 'tt200' }]);
      await c.query('COMMIT');
    } finally {
      c.release();
    }
  });
});

describe('bút toán tự động (Q7 = B)', () => {
  let invoiceId: string;
  let receiptId: string;
  it('phát hành hoá đơn: Nợ 131 / Có 511 / Có 33311, số BT- theo năm', async () => {
    const inv = await issued('anphu');
    invoiceId = inv.id;
    const [e] = await entries('anphu', 'invoice', inv.id);
    expect(e).toMatchObject({ kind: 'auto', date: TODAY });
    expect(e.number).toMatch(/^BT-2026-\d{5}$/);
    expect(brief(e)).toEqual([['131', 2200000, 0], ['511', 0, 2000000], ['33311', 0, 200000]]);
    expect(e.lines[0].partner_id).toBe(ids.anphu.partners['KH-0001']);
  });
  it('thu tiền: Nợ 112 / Có 131; đảo phiếu thu: bút toán đảo trỏ bút toán gốc', async () => {
    const r = await as('anphu', (tx, c) => finance.recordReceipt(tx, c, { invoiceId, amount: 700000 }));
    receiptId = r.receipt.id;
    const [e] = await entries('anphu', 'receipt', receiptId);
    expect(brief(e)).toEqual([['112', 700000, 0], ['131', 0, 700000]]);
    const rev = await as('anphu', (tx, c) => finance.reverseReceipt(tx, c, receiptId, { reason: 'Nhầm khách' }));
    const [re] = await entries('anphu', 'receipt', rev.receipt.id);
    expect(re).toMatchObject({ kind: 'reversal', reversal_of: e.id });
    expect(brief(re)).toEqual([['112', 0, 700000], ['131', 700000, 0]]);
  });
  it('phiếu thu tiền mặt có trả trước: phần dư vẫn vào Có 131', async () => {
    const inv = await issued('anphu', { qty: 1 });
    const r = await as('anphu', (tx, c) => finance.recordReceipt(tx, c, { partnerId: ids.anphu.partners['KH-0001'], amount: 1500000, method: 'cash', allocations: [{ invoiceId: inv.id, amount: 1100000 }] }));
    expect(brief((await entries('anphu', 'receipt', r.receipt.id))[0])).toEqual([['111', 1500000, 0], ['131', 0, 1500000]]);
  });
  it('huỷ hoá đơn đã phát hành: đảo bút toán phát hành vào ngày huỷ', async () => {
    const inv = await issued('anphu', { qty: 1 });
    await as('anphu', (tx, c) => finance.voidInvoice(tx, c, inv.id, { reason: 'Khách huỷ', version: inv.version }));
    const es = await entries('anphu', 'invoice', inv.id);
    expect(es.map((e) => e.kind)).toEqual(['auto', 'reversal']);
    expect(brief(es[1])).toEqual([['131', 0, 1100000], ['511', 1100000 - 100000, 0], ['33311', 100000, 0]]);
  });
});

describe('khoá sổ cái trong CSDL', () => {
  it('bút toán và dòng không sửa, không xoá', async () => {
    await expect(sql('anphu', "UPDATE journal_entry SET memo = 'x'")).rejects.toMatchObject({ code: '42501' });
    await expect(sql('anphu', 'DELETE FROM journal_line')).rejects.toMatchObject({ code: '42501' });
    await expect(db.query("UPDATE journal_entry SET memo = 'x'")).rejects.toMatchObject({ code: 'VV005' });
  });
  const manual = (tenant: string, lines: [string, number, number][]) => as(tenant, async (tx, c) => {
    const id = (await tx.query("INSERT INTO journal_entry (tenant_id, number, date, kind, created_by) VALUES ($1, $2, $3, 'manual', $4) RETURNING id", [c.tenantId, `BT-T-${Math.random()}`, TODAY, c.userId])).rows[0].id;
    for (const [i, [acc, dr, cr]] of lines.entries()) {
      await tx.query('INSERT INTO journal_line (tenant_id, entry_id, line_no, account_code, debit, credit) VALUES ($1, $2, $3, $4, $5, $6)', [c.tenantId, id, i + 1, acc, dr, cr]);
    }
  });
  it('bút toán không cân hoặc một dòng bị từ chối lúc COMMIT', async () => {
    await expect(manual('anphu', [['111', 1000, 0], ['112', 0, 900]])).rejects.toMatchObject({ code: 'VV017' });
    await expect(manual('anphu', [['111', 1000, 0]])).rejects.toMatchObject({ code: 'VV017' });
    await expect(manual('anphu', [['111', 1000, 0], ['112', 0, 1000]])).resolves.toBeUndefined();
  });
  it('chỉ hạch toán tài khoản chi tiết', async () => {
    await expect(manual('anphu', [['3331', 1000, 0], ['112', 0, 1000]])).rejects.toMatchObject({ code: 'VV018' });
  });
  it('hoá đơn phát hành không có bút toán bị chặn lúc COMMIT', async () => {
    const o = await as('anphu', (tx, c) => sales.createOrder(tx, c, { partnerId: ids.anphu.partners['KH-0001'], lines: [{ name: 'X', qty: 1, unitPrice: 1000, vatCode: '10' }] }));
    await as('anphu', (tx, c) => sales.confirmOrder(tx, c, o.id, 1));
    await as('anphu', (tx, c) => sales.deliver(tx, c, o.id, { lines: [{ orderLineId: o.lines[0].id, qty: 1 }] }));
    const d = await as('anphu', (tx, c) => finance.invoiceFromOrder(tx, c, o.id));
    await expect(sql('anphu', "UPDATE invoice SET status = 'issued', number = 'HD-X', issue_date = $2, due_date = $2, version = version + 1 WHERE id = $1", [d.id, TODAY])).rejects.toMatchObject({ code: 'VV017' });
  });
  it('mở tài khoản chi tiết: tài khoản cấp trên thôi nhận hạch toán, quy tắc hạch toán của tenant trỏ tài khoản mới', async () => {
    await sql('minhlong', "INSERT INTO gl_account (tenant_id, code, parent_code, name, custom, chart_id, type, normal, level) VALUES ($1, '1121', '112', 'TGNH Vietcombank', true, 'tt99', 'x', 'x', 0)", [ids.minhlong.id]);
    const acc = (await sql('minhlong', "SELECT * FROM gl_account WHERE code = '1121'")).rows[0];
    expect(acc).toMatchObject({ type: 'asset', level: 2, custom: true });
    const inv = await issued('minhlong', { qty: 1 });
    await expect(as('minhlong', (tx, c) => finance.recordReceipt(tx, c, { invoiceId: inv.id, amount: 100000 }))).rejects.toMatchObject({ code: 'VV018' });
    await sql('minhlong', "INSERT INTO gl_posting_rule (tenant_id, chart_id, role, account_code) VALUES ($1, 'tt99', 'bank', '1121')", [ids.minhlong.id]);
    const r = await as('minhlong', (tx, c) => finance.recordReceipt(tx, c, { invoiceId: inv.id, amount: 100000 }));
    expect(brief((await entries('minhlong', 'receipt', r.receipt.id))[0])).toEqual([['1121', 100000, 0], ['131', 0, 100000]]);
    // 131 đã có phát sinh: không mở chi tiết được nữa
    await expect(sql('minhlong', "INSERT INTO gl_account (tenant_id, code, parent_code, name, custom, chart_id, type, normal, level) VALUES ($1, '1311', '131', 'Phải thu A', true, 'tt99', 'x', 'x', 0)", [ids.minhlong.id])).rejects.toMatchObject({ code: 'VV018' });
  });
  it('đã có bút toán: không đổi được chế độ kế toán', async () => {
    await expect(sql('anphu', "UPDATE business_settings SET accounting_regime = 'tt200', version = version + 1")).rejects.toMatchObject({ code: 'VV008' });
  });
});

describe('ngoại tệ', () => {
  it('hoá đơn USD ghi nguyên tệ trên dòng phải thu; thu theo tỷ giá cao hơn → lãi tỷ giá Có 515', async () => {
    await sql('anphu', "UPDATE business_settings SET fx_mode = 'multi', version = version + 1");
    await sql('anphu', "INSERT INTO fx_rate (tenant_id, currency, date, kind, rate, source, reason, created_by) VALUES ($1, 'USD', $2, 'buy_transfer', 25000, 'manual', 'Theo ngân hàng', $3)", [ids.anphu.id, TODAY, ids.anphu.users['u-owner']]);
    const inv = await issued('anphu', { currency: 'USD', qty: 1, price: 100 });
    const [e] = await entries('anphu', 'invoice', inv.id);
    expect(brief(e)).toEqual([['131', 2750000, 0], ['511', 0, 2500000], ['33311', 0, 250000]]);
    expect(e.lines[0]).toMatchObject({ currency: 'USD', amount_cur: 110 });
    const r = await as('anphu', (tx, c) => finance.recordReceipt(tx, c, { invoiceId: inv.id, amount: 110, fxRate: 25100 }));
    expect(brief((await entries('anphu', 'receipt', r.receipt.id))[0])).toEqual([['112', 2761000, 0], ['131', 0, 2750000], ['515', 0, 11000]]);
    const r2inv = await issued('anphu', { currency: 'USD', qty: 1, price: 100 });
    const r2 = await as('anphu', (tx, c) => finance.recordReceipt(tx, c, { invoiceId: r2inv.id, amount: 110, fxRate: 24900, method: 'cash' }));
    expect(brief((await entries('anphu', 'receipt', r2.receipt.id))[0])).toEqual([['111', 2739000, 0], ['131', 0, 2750000], ['635', 11000, 0]]);
  });
});
