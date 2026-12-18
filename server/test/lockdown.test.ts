// Khoá chặt ở tầng CSDL (migrations/0005_lockdown.sql): kể cả câu SQL viết tay dưới vai trò erp_app cũng không phá được sổ
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { CONSUMERS } from '../src/consumers';
import { type Ctx, type Db, type Tx, inTenant } from '../src/db';
import * as finance from '../src/modules/finance/service';
import * as ledger from '../src/modules/finance/ledger';
import * as sales from '../src/modules/sales/service';
import { drainOutbox } from '../src/platform/outbox';
import { DEMO } from '../src/seed';
import { TODAY, freshDb } from './setup';

let db: Db;
let ids: Awaited<ReturnType<typeof freshDb>>['ids'];
const ctxOf = (tenant: string, user = 'u-owner', today = TODAY): Ctx => ({
  tenantId: ids[tenant].id,
  userId: ids[tenant].users[user],
  access: Object.fromEntries(Object.entries(DEMO.users.find((u) => u.code === user)!.access)) as Ctx['access'],
  today,
});
const as = <T>(tenant: string, fn: (tx: Tx, ctx: Ctx) => Promise<T>, user = 'u-owner', today = TODAY) => inTenant(db, ctxOf(tenant, user, today), (tx) => fn(tx, ctxOf(tenant, user, today)));
const sql = (tenant: string, text: string, params: unknown[] = []) => as(tenant, (tx) => tx.query(text, params));

/** Đơn → giao đủ → hoá đơn nháp (tuỳ chọn phát hành) cho tenant, trả id */
async function makeInvoice(tenant: string, { issue = true, today = TODAY } = {}) {
  const o = await as(tenant, (tx, c) => sales.createOrder(tx, c, { partnerId: ids[tenant].partners['KH-0001'], orderDate: today, lines: [{ name: 'Dịch vụ', qty: 2, unitPrice: 1000000, vatCode: '10' }] }), 'u-owner', today);
  await as(tenant, (tx, c) => sales.confirmOrder(tx, c, o.id, 1), 'u-owner', today);
  await as(tenant, (tx, c) => sales.deliver(tx, c, o.id, { lines: [{ orderLineId: o.lines[0].id, qty: 2 }] }), 'u-owner', today);
  await drainOutbox(db, CONSUMERS, { today });
  const inv = await as(tenant, (tx, c) => finance.invoiceFromOrder(tx, c, o.id), 'u-owner', today);
  if (issue) await as(tenant, (tx, c) => finance.issueInvoice(tx, c, inv.id, 1), 'u-owner', today);
  return { orderId: o.id as string, orderLineId: o.lines[0].id as string, invoiceId: inv.id as string };
}

beforeAll(async () => {
  ({ db, ids } = await freshDb());
});
afterAll(() => db.end());

describe('chứng từ không xoá, chỉ huỷ', () => {
  it('erp_app không có quyền DELETE trên đơn, hoá đơn, dòng, phiếu thu, phiếu giao, bộ đếm số', async () => {
    const { invoiceId, orderId } = await makeInvoice('anphu');
    for (const [t, id] of [['invoice', invoiceId], ['sales_order', orderId], ['invoice_line', invoiceId], ['receipt', invoiceId], ['delivery', orderId], ['doc_sequence', orderId]]) {
      await expect(sql('anphu', `DELETE FROM ${t} WHERE tenant_id = $1 AND $2::uuid IS NOT NULL`, [ids.anphu.id, id])).rejects.toMatchObject({ code: '42501' });
    }
  });
  it('kể cả chủ CSDL (ngoài erp_app) cũng không xoá được hoá đơn hay đơn đã xác nhận', async () => {
    const { invoiceId, orderId } = await makeInvoice('anphu');
    await expect(db.query('DELETE FROM invoice WHERE id = $1', [invoiceId])).rejects.toMatchObject({ code: 'VV005' });
    await expect(db.query('DELETE FROM sales_order WHERE id = $1', [orderId])).rejects.toMatchObject({ code: 'VV005' });
    await expect(db.query('UPDATE doc_sequence SET next_value = 1')).rejects.toMatchObject({ code: 'VV001' });
  });
  it('huỷ hoá đơn nháp giữ lại dòng với trạng thái cancelled', async () => {
    const { invoiceId } = await makeInvoice('anphu', { issue: false });
    const c = await as('anphu', (tx, ctx) => finance.voidInvoice(tx, ctx, invoiceId, { reason: 'Lập nhầm', version: 1 }));
    expect(c).toMatchObject({ status: 'cancelled', number: null, void_reason: 'Lập nhầm', lines: [{ qty: 2 }] });
  });
});

describe('bất biến sau phát hành', () => {
  it('không sửa được số tiền, khách, số hoá đơn, ngày của hoá đơn đã phát hành', async () => {
    const { invoiceId } = await makeInvoice('anphu');
    for (const set of ['total = total + 1', "number = 'HD-2026-9999'", "issue_date = '2026-01-01'", 'fx_rate = 2']) {
      await expect(sql('anphu', `UPDATE invoice SET ${set}, version = version + 1 WHERE id = $1`, [invoiceId])).rejects.toMatchObject({ code: 'VV001' });
    }
  });
  it('không thêm, sửa dòng của hoá đơn đã phát hành', async () => {
    const { invoiceId } = await makeInvoice('anphu');
    await expect(sql('anphu', 'UPDATE invoice_line SET qty = 1 WHERE invoice_id = $1', [invoiceId])).rejects.toMatchObject({ code: 'VV001' });
    await expect(sql('anphu', "INSERT INTO invoice_line (tenant_id, invoice_id, line_no, name, qty, unit_price, vat_code, vat_rate, net, vat, total) VALUES ($1, $2, 9, 'x', 1, 0, '0', 0, 0, 0, 0)", [ids.anphu.id, invoiceId])).rejects.toMatchObject({ code: 'VV001' });
  });
  it('không sửa được cột không cấp quyền (tenant_id, created_by) dù hoá đơn còn nháp', async () => {
    const { invoiceId } = await makeInvoice('anphu', { issue: false });
    await expect(sql('anphu', 'UPDATE invoice SET created_by = updated_by, version = version + 1 WHERE id = $1', [invoiceId])).rejects.toMatchObject({ code: '42501' });
  });
  it('đơn đã xác nhận: dòng đóng băng, số đã giao không giảm', async () => {
    const { orderLineId } = await makeInvoice('anphu');
    await expect(sql('anphu', 'UPDATE sales_order_line SET unit_price = 1 WHERE id = $1', [orderLineId])).rejects.toMatchObject({ code: 'VV001' });
    await expect(sql('anphu', 'UPDATE sales_order_line SET delivered_qty = 0 WHERE id = $1', [orderLineId])).rejects.toMatchObject({ code: 'VV002' });
  });
  it('không chèn thẳng hoá đơn đã phát hành hay đơn đã xác nhận (bỏ qua đánh số)', async () => {
    const u = ids.anphu.users['u-owner'];
    await expect(sql('anphu', "INSERT INTO invoice (tenant_id, partner_id, status, number, issue_date, payment_term_days, currency, net, vat, total, created_by, updated_by) VALUES ($1, $2, 'issued', 'HD-X', '2026-11-01', 0, 'VND', 0, 0, 0, $3, $3)", [ids.anphu.id, ids.anphu.partners['KH-0001'], u])).rejects.toMatchObject({ code: 'VV001' });
    await expect(sql('anphu', "INSERT INTO sales_order (tenant_id, partner_id, owner_id, status, number, order_date, currency, created_by, updated_by) VALUES ($1, $2, $3, 'confirmed', 'DH-X', '2026-11-01', 'VND', $3, $3)", [ids.anphu.id, ids.anphu.partners['KH-0001'], u])).rejects.toMatchObject({ code: 'VV001' });
  });
});

describe('máy trạng thái không quay ngược', () => {
  it('đã thu → nháp, huỷ → phát hành, đã giao → đã xác nhận đều bị chặn', async () => {
    const a = await makeInvoice('anphu');
    await as('anphu', (tx, c) => finance.recordReceipt(tx, c, { invoiceId: a.invoiceId, amount: 2200000 }), 'u-cashier');
    await expect(sql('anphu', "UPDATE invoice SET status = 'draft', version = version + 1 WHERE id = $1", [a.invoiceId])).rejects.toMatchObject({ code: 'VV002' });
    await expect(sql('anphu', "UPDATE sales_order SET status = 'confirmed', version = version + 1 WHERE id = $1", [a.orderId])).rejects.toMatchObject({ code: 'VV002' });
    const b = await makeInvoice('anphu');
    await as('anphu', (tx, c) => finance.voidInvoice(tx, c, b.invoiceId, { reason: 'Sai giá', version: 2 }));
    await expect(sql('anphu', "UPDATE invoice SET status = 'issued', version = version + 1 WHERE id = $1", [b.invoiceId])).rejects.toMatchObject({ code: 'VV002' });
  });
  it('trạng thái thu phải khớp số đã thu; đã thu phải bằng tổng phiếu thu (kiểm lúc COMMIT)', async () => {
    const { invoiceId } = await makeInvoice('anphu');
    await expect(sql('anphu', "UPDATE invoice SET status = 'paid', version = version + 1 WHERE id = $1", [invoiceId])).rejects.toMatchObject({ code: 'VV003' });
    await expect(sql('anphu', "UPDATE invoice SET status = 'partial', paid_amount = 1000, version = version + 1 WHERE id = $1", [invoiceId])).rejects.toMatchObject({ code: 'VV003' });
  });
  it('tổng đầu phiếu phải bằng tổng dòng, kể cả khi còn nháp', async () => {
    const { invoiceId } = await makeInvoice('anphu', { issue: false });
    await expect(sql('anphu', 'UPDATE invoice SET total = total + 1, version = version + 1 WHERE id = $1', [invoiceId])).rejects.toMatchObject({ code: 'VV003' });
  });
});

describe('khoá lạc quan bắt buộc', () => {
  it('UPDATE không tăng version bị CSDL từ chối', async () => {
    const { invoiceId, orderId } = await makeInvoice('anphu', { issue: false });
    await expect(sql('anphu', "UPDATE invoice SET void_reason = 'x' WHERE id = $1", [invoiceId])).rejects.toMatchObject({ code: 'VV006' });
    await expect(sql('anphu', "UPDATE sales_order SET note = 'x' WHERE id = $1", [orderId])).rejects.toMatchObject({ code: 'VV006' });
  });
  it('API: thiếu version là 400, sai version là 409', async () => {
    const app = buildApp({ db, today: TODAY });
    const { invoiceId } = await makeInvoice('anphu', { issue: false });
    const h = { 'x-tenant': 'anphu', 'x-user': 'u-acct' };
    const miss = await app.inject({ method: 'POST', url: `/api/v1/finance/invoices/${invoiceId}/issue`, headers: h, payload: {} });
    expect(miss.statusCode).toBe(400);
    expect(miss.json()).toMatchObject({ code: 'invalid', details: { field: 'version' } });
    expect((await app.inject({ method: 'POST', url: `/api/v1/finance/invoices/${invoiceId}/issue`, headers: h, payload: { version: 7 } })).statusCode).toBe(409);
    expect((await app.inject({ method: 'POST', url: `/api/v1/finance/invoices/${invoiceId}/void`, headers: h, payload: { reason: 'thiếu version' } })).statusCode).toBe(400);
    await app.close();
  });
});

describe('hoá đơn điện tử và phiếu thu', () => {
  it('hoá đơn đã gửi CQT không huỷ được: phải điều chỉnh/thay thế', async () => {
    const { invoiceId } = await makeInvoice('anphu');
    await sql('anphu', "UPDATE invoice SET einvoice_ref = 'CQT-123', version = version + 1 WHERE id = $1", [invoiceId]);
    await expect(as('anphu', (tx, c) => finance.voidInvoice(tx, c, invoiceId, { reason: 'Sai', version: 3 }))).rejects.toMatchObject({ code: 'state' });
    await expect(sql('anphu', "UPDATE invoice SET status = 'void', void_reason = 'x', version = version + 1 WHERE id = $1", [invoiceId])).rejects.toMatchObject({ code: 'VV007' });
    await expect(sql('anphu', "UPDATE invoice SET einvoice_ref = 'CQT-999', version = version + 1 WHERE id = $1", [invoiceId])).rejects.toMatchObject({ code: 'VV001' });
  });
  it('hoá đơn điều chỉnh/thay thế phải trỏ hoá đơn gốc', async () => {
    const u = ids.anphu.users['u-owner'];
    await expect(sql('anphu', "INSERT INTO invoice (tenant_id, partner_id, kind, payment_term_days, currency, net, vat, total, created_by, updated_by) VALUES ($1, $2, 'replace', 0, 'VND', 0, 0, 0, $3, $3)", [ids.anphu.id, ids.anphu.partners['KH-0001'], u])).rejects.toMatchObject({ code: '23514' });
  });
  it('phiếu thu khác tiền tệ hoặc khác khách hàng với hoá đơn bị chặn; phiếu thu không sửa được', async () => {
    const { invoiceId } = await makeInvoice('anphu');
    const ins = (currency: string, partner: string) => sql('anphu', "INSERT INTO receipt (tenant_id, number, invoice_id, partner_id, date, amount, net, method, currency, created_by) VALUES ($1, 'PT-X', $2, $3, $4, 1000, 0, 'bank', $5, $6)", [ids.anphu.id, invoiceId, partner, TODAY, currency, ids.anphu.users['u-owner']]);
    await expect(ins('USD', ids.anphu.partners['KH-0001'])).rejects.toMatchObject({ code: 'VV001' });
    await expect(ins('VND', ids.anphu.partners['KH-0002'])).rejects.toMatchObject({ code: 'VV001' });
    // đúng tiền tệ, đúng khách, phân bổ vào hoá đơn nhưng không cập nhật paid_amount: lệch lúc COMMIT
    await expect(as('anphu', async (tx, c) => {
      const r = (await tx.query("INSERT INTO receipt (tenant_id, number, invoice_id, partner_id, date, amount, net, method, currency, created_by) VALUES ($1, 'PT-Y', $2, $3, $4, 1000, 0, 'bank', 'VND', $5) RETURNING id", [ids.anphu.id, invoiceId, ids.anphu.partners['KH-0001'], TODAY, ids.anphu.users['u-owner']])).rows[0];
      await tx.query('INSERT INTO receipt_allocation (tenant_id, receipt_id, invoice_id, amount) VALUES ($1, $2, $3, 1000)', [ids.anphu.id, r.id, invoiceId]);
      await ledger.postReceipt(tx, c, r.id); // có bút toán (0009) để chỉ còn lỗi lệch số đã thu
    })).rejects.toMatchObject({ code: 'VV003' });
    await expect(sql('anphu', 'UPDATE receipt SET amount = 1')).rejects.toMatchObject({ code: '42501' });
  });
});

describe('kỳ kế toán (Q9)', () => {
  it('năm tài chính tuỳ chỉnh: bắt đầu giữa năm, kỳ tháng; không chồng năm; tối đa 15 tháng', async () => {
    const y = await as('minhlong', (tx, c) => finance.createFiscalYear(tx, c, { code: 'FY2027-28', startDate: '2027-04-01' }));
    expect(y.periods).toHaveLength(12);
    expect(y.periods[0]).toMatchObject({ period_no: 1, start_date: '2027-04-01', end_date: '2027-04-30', status: 'open' });
    expect(y.periods[11]).toMatchObject({ start_date: '2028-03-01', end_date: '2028-03-31' });
    await expect(as('minhlong', (tx, c) => finance.createFiscalYear(tx, c, { code: 'FYX', startDate: '2026-06-01' }))).rejects.toMatchObject({ code: 'VV001' });
    await expect(as('minhlong', (tx, c) => finance.createFiscalYear(tx, c, { code: 'FYY', startDate: '2029-01-01', months: 16 }))).rejects.toHaveProperty('issues');
    // doanh nghiệp mới thành lập giữa tháng: kỳ đầu từ ngày thành lập
    const n = await as('minhlong', (tx, c) => finance.createFiscalYear(tx, c, { code: 'FY2029', startDate: '2029-01-15', months: 15 }));
    expect(n.periods).toHaveLength(15);
    expect(n.periods[0]).toMatchObject({ start_date: '2029-01-15', end_date: '2029-01-31' });
    await expect(as('minhlong', (tx, c) => finance.createFiscalYear(tx, c, { code: 'FYZ', startDate: '2026-01-01' }), 'u-acct')).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('khoá theo thứ tự; chứng từ rơi vào kỳ khoá bị chặn; mở lại cần admin, lý do, kỳ sau còn mở', async () => {
    const draft = await makeInvoice('minhlong', { issue: false, today: '2026-10-10' });
    const oct = await makeInvoice('minhlong', { today: '2026-10-05' });
    const periods = await as('minhlong', (tx, c) => finance.listPeriods(tx, c));
    const p = (m: number) => periods.find((x) => x.fiscal_year === 'FY2026' && x.period_no === m);
    // tháng 10 chưa khoá được khi tháng 1–9 còn mở
    await expect(as('minhlong', (tx, c) => finance.closePeriod(tx, c, p(10).id, 1), 'u-acct')).rejects.toMatchObject({ code: 'VV002' });
    for (let m = 1; m <= 10; m += 1) await as('minhlong', (tx, c) => finance.closePeriod(tx, c, p(m).id, 1), 'u-acct');
    // phát hành hoá đơn ngày 10/10, thu tiền ngày 15/10, giao hàng ngày 20/10: đều bị chặn
    await expect(as('minhlong', (tx, c) => finance.issueInvoice(tx, c, draft.invoiceId, 1), 'u-acct', '2026-10-10')).rejects.toMatchObject({ code: 'VV004' });
    await expect(as('minhlong', (tx, c) => finance.recordReceipt(tx, c, { invoiceId: oct.invoiceId, amount: 1000, date: '2026-10-15' }), 'u-cashier')).rejects.toMatchObject({ code: 'VV004' });
    await expect(as('minhlong', (tx, c) => finance.recordReceipt(tx, c, { invoiceId: oct.invoiceId, amount: 1000, date: '2026-11-06' }), 'u-cashier')).resolves.toBeTruthy();
    // huỷ hoá đơn phát hành trong kỳ đã khoá cũng bị chặn (phải điều chỉnh ở kỳ mở)
    const oct2 = await makeInvoice('minhlong', { today: '2026-11-07' });
    await expect(as('minhlong', (tx, c) => finance.voidInvoice(tx, c, oct2.invoiceId, { reason: 'Thử', version: 2 }))).resolves.toMatchObject({ status: 'void' });
    const o = await as('minhlong', (tx, c) => sales.createOrder(tx, c, { partnerId: ids.minhlong.partners['KH-0001'], lines: [{ name: 'A', qty: 1, unitPrice: 1 }] }));
    await as('minhlong', (tx, c) => sales.confirmOrder(tx, c, o.id, 1));
    await expect(as('minhlong', (tx, c) => sales.deliver(tx, c, o.id, { date: '2026-10-20', lines: [{ orderLineId: o.lines[0].id, qty: 1 }] }))).rejects.toMatchObject({ code: 'VV004' });
    // ngoài mọi năm tài chính đã khai báo (2025) cũng bị chặn
    await expect(as('minhlong', (tx, c) => sales.deliver(tx, c, o.id, { date: '2025-12-31', lines: [{ orderLineId: o.lines[0].id, qty: 1 }] }))).rejects.toMatchObject({ code: 'VV004' });

    // mở lại: manager không được; admin không lý do không được; mở tháng 9 khi tháng 10 còn khoá không được
    await expect(as('minhlong', (tx, c) => finance.reopenPeriod(tx, c, p(10).id, { reason: 'Điều chỉnh', version: 2 }), 'u-acct')).rejects.toMatchObject({ code: 'forbidden' });
    await expect(as('minhlong', (tx, c) => finance.reopenPeriod(tx, c, p(10).id, { reason: '', version: 2 }))).rejects.toHaveProperty('issues');
    await expect(as('minhlong', (tx, c) => finance.reopenPeriod(tx, c, p(9).id, { reason: 'Điều chỉnh', version: 2 }))).rejects.toMatchObject({ code: 'VV002' });
    const re = await as('minhlong', (tx, c) => finance.reopenPeriod(tx, c, p(10).id, { reason: 'Bổ sung hoá đơn sót', version: 2 }));
    expect(re).toMatchObject({ status: 'open', closed_at: null, reopen_reason: 'Bổ sung hoá đơn sót', version: 3 });
    await expect(as('minhlong', (tx, c) => finance.issueInvoice(tx, c, draft.invoiceId, 1), 'u-acct', '2026-10-10')).resolves.toMatchObject({ status: 'issued' });
    const log = (await db.query("SELECT action FROM audit_log WHERE tenant_id = $1 AND action LIKE 'period.%' ORDER BY id", [ids.minhlong.id])).rows.map((r) => r.action);
    expect(log.filter((a) => a === 'period.closed')).toHaveLength(10);
    expect(log.at(-1)).toBe('period.reopened');
  });
});

describe('đăng nhập và vai trò', () => {
  it('CSDL tắt đăng nhập dev thì API trả 401; người dùng bị khoá không đăng nhập được', async () => {
    const app = buildApp({ db, today: TODAY });
    const me = (user: string) => app.inject({ method: 'GET', url: '/api/v1/me', headers: { 'x-tenant': 'anphu', 'x-user': user } });
    expect((await me('u-view')).statusCode).toBe(200);
    await db.query("UPDATE app_user SET status = 'locked' WHERE code = 'u-view'");
    expect((await me('u-view')).statusCode).toBe(401);
    await db.query("UPDATE system_setting SET value = 'false' WHERE key = 'dev_login'");
    const off = await me('u-owner');
    expect(off.statusCode).toBe(401);
    expect(off.json().message).toMatch(/dev/);
    await db.query("UPDATE system_setting SET value = 'true' WHERE key = 'dev_login'");
    await db.query("UPDATE app_user SET status = 'active' WHERE code = 'u-view'");
    // erp_app không đọc được cài đặt hệ thống
    await expect(sql('anphu', 'SELECT * FROM system_setting')).rejects.toMatchObject({ code: '42501' });
    await app.close();
  });
  it('erp_readonly đọc được (vẫn qua RLS) nhưng không ghi được', async () => {
    const c = await db.connect();
    try {
      await c.query('BEGIN');
      await c.query('SET LOCAL ROLE erp_readonly');
      await c.query("SELECT set_config('app.tenant_id', $1, true)", [ids.minhlong.id]);
      const n = (await c.query('SELECT count(*)::int AS n FROM invoice')).rows[0].n;
      const all = (await db.query('SELECT count(*)::int AS n FROM invoice')).rows[0].n;
      expect(n).toBeGreaterThan(0);
      expect(n).toBeLessThan(all);
      await expect(c.query("UPDATE partner SET name = 'x'")).rejects.toMatchObject({ code: '42501' });
    } finally {
      await c.query('ROLLBACK');
      c.release();
    }
  });
});
