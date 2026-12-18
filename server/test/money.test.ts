// 0007 money: tỷ giá VCB + log (Q4), *_base (Q3), thuế suất theo ngày + thuế theo dòng (Q14),
// phân bổ phiếu thu, huỷ phiếu thu bằng phiếu đảo (E4), quan hệ đơn – hoá đơn theo cờ (Q13)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONSUMERS } from '../src/consumers';
import { type Ctx, type Db, type Tx, inTenant } from '../src/db';
import * as finance from '../src/modules/finance/service';
import * as sales from '../src/modules/sales/service';
import { fetchVcbRates } from '../src/platform/fx/job';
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
const as = <T>(tenant: string, fn: (tx: Tx, ctx: Ctx) => Promise<T>, user = 'u-owner') => inTenant(db, ctxOf(tenant, user), (tx) => fn(tx, ctxOf(tenant, user)));
const sql = (tenant: string, text: string, params: unknown[] = []) => as(tenant, (tx) => tx.query(text, params));
const setFlag = (tenant: string, col: string, v: string) => sql(tenant, `UPDATE business_settings SET ${col} = $1, version = version + 1`, [v]);

/** Đơn → giao (một phần hoặc đủ) → hoá đơn phát hành */
async function order(tenant: string, opts: { qty?: number; deliver?: number; price?: number; currency?: string; partner?: string; vat?: string } = {}) {
  const o = await as(tenant, (tx, c) => sales.createOrder(tx, c, {
    partnerId: ids[tenant].partners[opts.partner ?? 'KH-0001'], currency: opts.currency,
    lines: [{ name: 'Hàng', qty: opts.qty ?? 2, unitPrice: opts.price ?? 1000000, vatCode: (opts.vat ?? '10') as '10' }],
  }));
  await as(tenant, (tx, c) => sales.confirmOrder(tx, c, o.id, 1));
  await as(tenant, (tx, c) => sales.deliver(tx, c, o.id, { lines: [{ orderLineId: o.lines[0].id, qty: opts.deliver ?? opts.qty ?? 2 }] }));
  await drainOutbox(db, CONSUMERS, { today: TODAY });
  return o;
}
async function issued(tenant: string, opts: Parameters<typeof order>[1] = {}) {
  const o = await order(tenant, opts);
  const d = await as(tenant, (tx, c) => finance.invoiceFromOrder(tx, c, o.id));
  return as(tenant, (tx, c) => finance.issueInvoice(tx, c, d.id, 1));
}

beforeAll(async () => {
  ({ db, ids } = await freshDb());
});
afterAll(() => db.end());

describe('tỷ giá (Q4)', () => {
  const xml = (usd: string) => `<ExrateList><DateTime>11/20/2026 8:00:00 AM</DateTime><Exrate CurrencyCode="USD" CurrencyName="US DOLLAR" Buy="25,000.00" Transfer="${usd}" Sell="25,400.00" /></ExrateList>`;
  const fake = (body: string, ok = true) => (async () => ({ ok, status: ok ? 200 : 503, text: async () => body })) as unknown as typeof fetch;
  it('job VCB ghi log + tỷ giá chung; cùng nội dung không ghi lại; lỗi cũng có log', async () => {
    const a = await fetchVcbRates(db, { fetchImpl: fake(xml('25,050.00')) });
    expect(a).toMatchObject({ status: 'ok', date: '2026-11-20', rows: 3 });
    expect(await fetchVcbRates(db, { fetchImpl: fake(xml('25,050.00')) })).toMatchObject({ status: 'unchanged', fetchId: a.fetchId });
    expect(await fetchVcbRates(db, { fetchImpl: fake('', false) })).toMatchObject({ status: 'error', error: 'HTTP 503' });
    const log = (await db.query('SELECT status, raw_sha256 IS NOT NULL AS has_sha, error FROM fx_rate_fetch ORDER BY id')).rows;
    expect(log).toEqual([{ status: 'ok', has_sha: true, error: null }, { status: 'error', has_sha: false, error: 'HTTP 503' }]);
  });
  it('tỷ giá không sửa, không xoá; tenant đọc tỷ giá chung, không ghi được dòng chung', async () => {
    await expect(db.query('UPDATE fx_rate SET rate = 1')).rejects.toMatchObject({ code: 'VV005' });
    await expect(db.query('DELETE FROM fx_rate_fetch')).rejects.toMatchObject({ code: 'VV005' });
    expect((await sql('anphu', "SELECT count(*)::int AS n FROM fx_rate WHERE currency = 'USD'")).rows[0].n).toBe(3);
    await expect(sql('anphu', "INSERT INTO fx_rate (currency, date, kind, rate, source, reason, created_by) VALUES ('USD', $1, 'sell', 1, 'manual', 'thử', $2)", [TODAY, ids.anphu.users['u-owner']])).rejects.toMatchObject({ code: '42501' });
    // sửa tay phải có lý do
    await expect(sql('anphu', "INSERT INTO fx_rate (tenant_id, currency, date, kind, rate, source, created_by) VALUES ($1, 'USD', $2, 'sell', 1, 'manual', $3)", [ids.anphu.id, TODAY, ids.anphu.users['u-owner']])).rejects.toMatchObject({ code: '23514' });
  });
  it('tra tỷ giá: ngày gần nhất ≤ ngày chứng từ; cùng ngày thì sửa tay của tenant thắng, tenant khác không thấy', async () => {
    expect((await sql('anphu', "SELECT rate FROM fx_rate_at('USD', $1, 'buy_transfer')", [TODAY])).rows[0].rate).toBe(25050);
    await sql('anphu', "INSERT INTO fx_rate (tenant_id, currency, date, kind, rate, source, reason, created_by) VALUES ($1, 'USD', '2026-11-20', 'buy_transfer', 25060, 'manual', 'Theo giấy báo có ngân hàng', $2)", [ids.anphu.id, ids.anphu.users['u-owner']]);
    expect((await sql('anphu', "SELECT rate FROM fx_rate_at('USD', $1, 'buy_transfer')", [TODAY])).rows[0].rate).toBe(25060);
    expect((await sql('minhlong', "SELECT rate FROM fx_rate_at('USD', $1, 'buy_transfer')", [TODAY])).rows[0].rate).toBe(25050);
    expect((await sql('anphu', "SELECT id FROM fx_rate_at('USD', '2026-11-19', 'buy_transfer')")).rows[0].id).toBeNull();
  });
});

describe('ngoại tệ và *_base (Q3)', () => {
  it('fx_mode = vnd_only chặn chứng từ ngoại tệ', async () => {
    await expect(order('anphu', { currency: 'USD' })).rejects.toMatchObject({ code: 'VV011' });
  });
  it('bật multi: đơn tra tỷ giá mua chuyển khoản (E2); *_base = net, VAT quy đổi riêng; tiền hạch toán phải tỷ giá 1', async () => {
    await setFlag('anphu', 'fx_mode', 'multi');
    const inv = await issued('anphu', { currency: 'USD', qty: 3, price: 333.33 });
    expect(inv).toMatchObject({ currency: 'USD', net: 999.99, vat: 100, total: 1099.99, fx_rate: 25060, net_base: 25059749, vat_base: 2506000, total_base: 27565749 });
    expect((inv as Record<string, unknown>).fx_rate_id).toBeTruthy();
    const o = (await sql('anphu', 'SELECT * FROM sales_order WHERE id = $1', [inv.order_id])).rows[0];
    expect(o).toMatchObject({ fx_rate: 25060, total_base: 27565749 });
    await expect(sql('anphu', "INSERT INTO sales_order (tenant_id, partner_id, owner_id, order_date, currency, fx_rate, created_by, updated_by) VALUES ($1, $2, $3, $4, 'VND', 2, $3, $3)", [ids.anphu.id, ids.anphu.partners['KH-0001'], ids.anphu.users['u-owner'], TODAY])).rejects.toMatchObject({ code: 'VV012' });
  });
  it('phiếu thu ngoại tệ theo tỷ giá ngày thu, phân bổ quy đổi theo tỷ giá phiếu', async () => {
    const inv = await issued('anphu', { currency: 'USD', qty: 1, price: 100 });
    const r = await as('anphu', (tx, c) => finance.recordReceipt(tx, c, { invoiceId: inv.id, amount: 50, fxRate: 25100 }));
    const row = (await sql('anphu', 'SELECT fx_rate, amount_base FROM receipt WHERE id = $1', [r.receipt.id])).rows[0];
    expect(row).toEqual({ fx_rate: 25100, amount_base: 1255000 });
    expect((await sql('anphu', 'SELECT amount_base FROM receipt_allocation WHERE receipt_id = $1', [r.receipt.id])).rows[0].amount_base).toBe(1255000);
  });
});

describe('thuế suất theo ngày (Q14)', () => {
  it('dòng chứng từ tự có dòng thuế VAT khớp danh mục', async () => {
    const inv = await issued('minhlong', { vat: '8' });
    const lt = (await sql('minhlong', "SELECT tax_code, kind, rate, base, amount FROM line_tax WHERE doc_type = 'invoice_line' AND line_id = $1", [inv.lines[0].id])).rows;
    expect(lt).toEqual([{ tax_code: 'VAT8', kind: 'vat', rate: 8, base: 2000000, amount: 160000 }]);
  });
  it('VAT 8% hết hiệu lực sau 31/12/2026; thuế suất dòng khác danh mục bị chặn', async () => {
    await expect(as('minhlong', (tx, c) => sales.createOrder(tx, c, { partnerId: ids.minhlong.partners['KH-0001'], orderDate: '2027-01-04', lines: [{ name: 'x', qty: 1, unitPrice: 100, vatCode: '8' }] })))
      .rejects.toMatchObject({ code: 'VV014' });
    const o = await as('minhlong', (tx, c) => sales.createOrder(tx, c, { partnerId: ids.minhlong.partners['KH-0001'], lines: [{ name: 'x', qty: 1, unitPrice: 100, vatCode: '10' }] }));
    await expect(sql('minhlong', 'UPDATE sales_order_line SET vat_rate = 8 WHERE id = $1', [o.lines[0].id])).rejects.toMatchObject({ code: 'VV012' });
  });
  it('danh mục thuế suất: không chồng hiệu lực, không xoá, chỉ đóng bằng valid_to', async () => {
    await expect(db.query("INSERT INTO tax_rate (code, kind, name, rate, valid_from) VALUES ('VAT10', 'vat', 'x', 10, '2026-01-01')")).rejects.toMatchObject({ code: 'VV001' });
    await expect(db.query("DELETE FROM tax_rate WHERE code = 'VAT5'")).rejects.toMatchObject({ code: 'VV005' });
    await expect(db.query("UPDATE tax_rate SET rate = 6 WHERE code = 'VAT5'")).rejects.toMatchObject({ code: 'VV001' });
    await expect(sql('minhlong', "UPDATE tax_rate SET valid_to = '2030-01-01' WHERE code = 'VAT5'")).resolves.toMatchObject({ rowCount: 0 }); // danh mục chung: tenant không sửa được
  });
});

describe('phân bổ phiếu thu và phiếu đảo (P0 #6, E4)', () => {
  it('một phiếu thu trả hai hoá đơn của cùng khách, phần dư là trả trước', async () => {
    const a = await issued('minhlong', { price: 500000 }); // 1.100.000
    const b = await issued('minhlong', { price: 250000 }); //   550.000
    const r = await as('minhlong', (tx, c) => finance.recordReceipt(tx, c, { partnerId: a.partner_id, amount: 2000000, allocations: [{ invoiceId: a.id, amount: 1100000 }, { invoiceId: b.id, amount: 300000 }] }));
    expect(r.receipt).toMatchObject({ amount: 2000000, unallocated: 600000, net: 1000000 + 272727 });
    const [ia, ib] = await Promise.all([a.id, b.id].map((id) => as('minhlong', (tx, c) => finance.getInvoice(tx, c, id))));
    expect(ia).toMatchObject({ status: 'paid', paid_amount: 1100000, balance: 0 });
    expect(ib).toMatchObject({ status: 'partial', paid_amount: 300000, balance: 250000 });
  });
  it('phân bổ vào hoá đơn khách khác hoặc vượt số còn phải thu bị chặn', async () => {
    const a = await issued('minhlong');
    const b = await issued('minhlong', { partner: 'KH-0002' });
    await expect(as('minhlong', (tx, c) => finance.recordReceipt(tx, c, { amount: 100, allocations: [{ invoiceId: a.id, amount: 50 }, { invoiceId: b.id, amount: 50 }] }))).rejects.toMatchObject({ code: 'invalid' });
    await expect(as('minhlong', (tx, c) => finance.recordReceipt(tx, c, { amount: 9e6, allocations: [{ invoiceId: a.id, amount: 3e6 }] }))).rejects.toMatchObject({ code: 'invalid' });
    await expect(as('minhlong', (tx, c) => finance.recordReceipt(tx, c, { amount: 100, allocations: [{ invoiceId: a.id, amount: 200 }] }))).rejects.toMatchObject({ code: 'invalid' });
  });
  it('đảo phiếu thu: hoá đơn lùi đã thu → thu một phần → chưa thu; không đảo hai lần, không đảo phiếu đảo', async () => {
    const inv = await issued('minhlong'); // 2.200.000
    const r1 = await as('minhlong', (tx, c) => finance.recordReceipt(tx, c, { invoiceId: inv.id, amount: 1200000 }));
    const r2 = await as('minhlong', (tx, c) => finance.recordReceipt(tx, c, { invoiceId: inv.id, amount: 1000000 }));
    expect(r2.invoice.status).toBe('paid');
    const v2 = await as('minhlong', (tx, c) => finance.reverseReceipt(tx, c, r2.receipt.id, { reason: 'Khách chuyển nhầm, ngân hàng hoàn' }));
    expect(v2.receipt).toMatchObject({ kind: 'reversal', amount: -1000000, reversal_of: r2.receipt.id });
    expect(v2.invoices[0]).toMatchObject({ status: 'partial', paid_amount: 1200000 });
    const v1 = await as('minhlong', (tx, c) => finance.reverseReceipt(tx, c, r1.receipt.id, { reason: 'Séc bị trả lại' }));
    expect(v1.invoices[0]).toMatchObject({ status: 'issued', paid_amount: 0 });
    await expect(as('minhlong', (tx, c) => finance.reverseReceipt(tx, c, r1.receipt.id, { reason: 'lần hai' }))).rejects.toMatchObject({ code: 'conflict' });
    await expect(as('minhlong', (tx, c) => finance.reverseReceipt(tx, c, v1.receipt.id, { reason: 'đảo của đảo' }))).rejects.toMatchObject({ code: 'state' });
    // chưa thu đồng nào sau khi đảo hết: huỷ được hoá đơn (chưa gửi CQT)
    const voided = await as('minhlong', (tx, c) => finance.voidInvoice(tx, c, inv.id, { reason: 'Khách huỷ', version: v1.invoices[0].version }));
    expect(voided.status).toBe('void');
  });
  it('CSDL: số đã thu không giảm nếu không có phiếu đảo; phiếu đảo phải đúng âm phiếu gốc', async () => {
    const inv = await issued('minhlong');
    const r = await as('minhlong', (tx, c) => finance.recordReceipt(tx, c, { invoiceId: inv.id, amount: 500000 }));
    await expect(sql('minhlong', "UPDATE invoice SET paid_amount = 0, status = 'issued', version = version + 1 WHERE id = $1", [inv.id])).rejects.toMatchObject({ code: 'VV002' });
    await expect(sql('minhlong', `INSERT INTO receipt (tenant_id, number, partner_id, date, amount, net, method, currency, kind, reversal_of, reason, created_by)
      VALUES ($1, 'PT-Z', $2, $3, -400000, 0, 'bank', 'VND', 'reversal', $4, 'sai số', $5)`, [ids.minhlong.id, inv.partner_id, TODAY, r.receipt.id, ids.minhlong.users['u-owner']])).rejects.toMatchObject({ code: 'VV001' });
    await expect(sql('minhlong', 'DELETE FROM receipt_allocation')).rejects.toMatchObject({ code: '42501' });
  });
});

describe('quan hệ đơn – hoá đơn theo cờ (Q13)', () => {
  it('one_per_order: hoá đơn thứ hai cho cùng đơn bị chặn kể cả bằng SQL', async () => {
    const inv = await issued('anphu');
    await expect(sql('anphu', `INSERT INTO invoice (tenant_id, order_id, partner_id, payment_term_days, currency, net, vat, total, created_by, updated_by)
      VALUES ($1, $2, $3, 0, 'VND', 0, 0, 0, $4, $4)`, [ids.anphu.id, inv.order_id, inv.partner_id, ids.anphu.users['u-owner']])).rejects.toMatchObject({ code: 'VV013' });
    await expect(as('anphu', (tx, c) => finance.invoiceFromOrder(tx, c, inv.order_id as string))).rejects.toMatchObject({ code: 'conflict' });
  });
  it('many_to_many: lập hoá đơn từng phần đã giao; tổng đã lập không vượt đã giao', async () => {
    await setFlag('anphu', 'invoice_order_mode', 'many_to_many');
    const o = await order('anphu', { qty: 5, deliver: 2 });
    const i1 = await as('anphu', (tx, c) => finance.invoiceFromOrder(tx, c, o.id));
    expect(i1.lines[0].qty).toBe(2);
    await expect(as('anphu', (tx, c) => finance.invoiceFromOrder(tx, c, o.id))).rejects.toMatchObject({ code: 'conflict' });
    await as('anphu', (tx, c) => sales.deliver(tx, c, o.id, { lines: [{ orderLineId: o.lines[0].id, qty: 3 }] }));
    const i2 = await as('anphu', (tx, c) => finance.invoiceFromOrder(tx, c, o.id));
    expect(i2.lines[0].qty).toBe(3);
    // chèn tay thêm dòng vượt số đã giao: chặn lúc COMMIT
    await expect(sql('anphu', `INSERT INTO invoice_line (tenant_id, invoice_id, line_no, order_line_id, name, qty, unit_price, vat_code, vat_rate, net, vat, total)
      VALUES ($1, $2, 9, $3, 'thêm', 1, 0, '10', 10, 0, 0, 0)`, [ids.anphu.id, i2.id, o.lines[0].id])).rejects.toMatchObject({ code: 'VV003' });
  });
});
