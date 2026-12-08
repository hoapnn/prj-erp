// 0006 org: pháp nhân, chi nhánh, cờ nghiệp vụ tenant, trường tuỳ chỉnh, số chứng từ theo chi nhánh
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONSUMERS } from '../src/consumers';
import { type Ctx, type Db, type Tx, inTenant } from '../src/db';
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

/** Đơn (tuỳ chọn chi nhánh, tiền tệ) → giao đủ → hoá đơn phát hành → thu một phần */
async function flow(tenant: string, opts: { branchId?: string; currency?: string } = {}) {
  const o = await as(tenant, (tx, c) => sales.createOrder(tx, c, {
    partnerId: ids[tenant].partners['KH-0001'], branchId: opts.branchId, currency: opts.currency,
    lines: [{ name: 'Dịch vụ', qty: 1, unitPrice: 1000, vatCode: '10' }],
  }));
  const confirmed = await as(tenant, (tx, c) => sales.confirmOrder(tx, c, o.id, 1));
  await as(tenant, (tx, c) => sales.deliver(tx, c, o.id, { lines: [{ orderLineId: o.lines[0].id, qty: 1 }] }));
  await drainOutbox(db, CONSUMERS, { today: TODAY });
  const draft = await as(tenant, (tx, c) => finance.invoiceFromOrder(tx, c, o.id));
  const inv = await as(tenant, (tx, c) => finance.issueInvoice(tx, c, draft.id, 1));
  const rec = await as(tenant, (tx, c) => finance.recordReceipt(tx, c, { invoiceId: inv.id, amount: 10 }));
  const dl = (await sql(tenant, 'SELECT number, branch_id FROM delivery WHERE order_id = $1', [o.id])).rows[0];
  return { order: confirmed, invoice: rec.invoice, receipt: (await sql(tenant, 'SELECT * FROM receipt WHERE id = $1', [rec.receipt.id])).rows[0], delivery: dl };
}

beforeAll(async () => {
  ({ db, ids } = await freshDb());
});
afterAll(() => db.end());

describe('khởi tạo tenant (E5)', () => {
  it('create_tenant tạo pháp nhân mặc định, trụ sở, cờ TT99, năm tài chính', async () => {
    const t = (await db.query("SELECT create_tenant('newco', 'Công ty Mới', '2026-04-01', 'VND', '0101234567') AS id")).rows[0].id;
    const le = (await db.query('SELECT * FROM legal_entity WHERE tenant_id = $1', [t])).rows;
    expect(le).toMatchObject([{ is_default: true, tax_code: '0101234567' }]);
    expect((await db.query('SELECT code, is_head FROM branch WHERE tenant_id = $1', [t])).rows).toEqual([{ code: 'HO', is_head: true }]);
    expect((await db.query('SELECT * FROM business_settings WHERE tenant_id = $1', [t])).rows[0]).toMatchObject({
      accounting_regime: 'tt99', fx_mode: 'vnd_only', invoice_order_mode: 'one_per_order', pos_daily_summary: false,
      fx_kind_receivable: 'buy_transfer', fx_kind_payable: 'sell',
    });
    expect((await db.query('SELECT code, start_date, end_date FROM fiscal_year WHERE tenant_id = $1', [t])).rows).toEqual([{ code: 'FY2026', start_date: '2026-04-01', end_date: '2027-03-31' }]);
  });
  it('tenant không có năm tài chính hay pháp nhân mặc định bị từ chối lúc COMMIT', async () => {
    await expect(db.query("INSERT INTO tenant (code, name) VALUES ('bare', 'Thiếu cấu hình')")).rejects.toMatchObject({ code: 'VV009' });
    const c = await db.connect();
    try {
      await c.query('BEGIN');
      const t = (await c.query("INSERT INTO tenant (code, name) VALUES ('half', 'Nửa vời') RETURNING id")).rows[0].id;
      await c.query("INSERT INTO legal_entity (tenant_id, code, name, is_default) VALUES ($1, 'LE', 'x', true)", [t]);
      await c.query('INSERT INTO business_settings (tenant_id) VALUES ($1)', [t]);
      await expect(c.query('COMMIT')).rejects.toMatchObject({ code: 'VV009', message: expect.stringContaining('năm tài chính') });
    } finally {
      c.release();
    }
  });
  it('không bỏ được pháp nhân mặc định', async () => {
    await expect(db.query('UPDATE legal_entity SET is_default = false WHERE tenant_id = $1', [ids.anphu.id])).rejects.toMatchObject({ code: 'VV009' });
  });
  it('khoá kỳ luôn áp dụng: chứng từ ngày ngoài mọi năm tài chính bị chặn', async () => {
    const o = await as('anphu', (tx, c) => sales.createOrder(tx, c, { partnerId: ids.anphu.partners['KH-0001'], orderDate: '2025-12-30', lines: [{ name: 'x', qty: 1, unitPrice: 1, vatCode: '10' }] }));
    await as('anphu', (tx, c) => sales.confirmOrder(tx, c, o.id, 1));
    await expect(as('anphu', (tx, c) => sales.deliver(tx, c, o.id, { date: '2025-12-31', lines: [{ orderLineId: o.lines[0].id, qty: 1 }] }))).rejects.toMatchObject({ code: 'VV004' });
  });
});

describe('chi nhánh (Q2) và số chứng từ', () => {
  let hn: string;
  let dn: string;
  beforeAll(async () => {
    const le = (await sql('anphu', 'SELECT id FROM legal_entity WHERE is_default')).rows[0].id;
    await sql('anphu', "UPDATE legal_entity SET tax_code = '0312345670' WHERE id = $1", [le]);
    hn = (await sql('anphu', "INSERT INTO branch (tenant_id, legal_entity_id, code, name, tax_code) VALUES ($1, $2, 'HN', 'Chi nhánh Hà Nội', '0312345670-001') RETURNING id", [ids.anphu.id, le])).rows[0].id;
    dn = (await sql('anphu', "INSERT INTO branch (tenant_id, legal_entity_id, code, name) VALUES ($1, $2, 'DN', 'Chi nhánh Đà Nẵng') RETURNING id", [ids.anphu.id, le])).rows[0].id;
    // Hà Nội có ký hiệu riêng cho hoá đơn và phiếu thu; Đà Nẵng dùng chung với trụ sở
    await sql('anphu', "INSERT INTO doc_sequence_setting (tenant_id, key, branch_id, prefix, pad) VALUES ($1, 'invoice', $2, 'HD-HN-{YYYY}-', 4), ($1, 'receipt', $2, 'PT-HN-{YYYY}-', 4)", [ids.anphu.id, hn]);
  });
  it('MST chi nhánh phải thuộc MST pháp nhân', async () => {
    const le = (await sql('anphu', 'SELECT id FROM legal_entity WHERE is_default')).rows[0].id;
    await expect(sql('anphu', "INSERT INTO branch (tenant_id, legal_entity_id, code, name, tax_code) VALUES ($1, $2, 'X', 'x', '0999999999-002')", [ids.anphu.id, le])).rejects.toMatchObject({ code: 'VV001' });
  });
  it('hoá đơn, phiếu giao, phiếu thu thừa hưởng chi nhánh của đơn; chi nhánh có cài đặt riêng thì đánh số riêng', async () => {
    const a = await flow('anphu', { branchId: hn });
    expect(a.invoice).toMatchObject({ branch_id: hn, number: 'HD-HN-2026-0001' });
    expect(a.receipt).toMatchObject({ branch_id: hn, number: 'PT-HN-2026-0001' });
    expect(a.delivery).toMatchObject({ branch_id: hn, number: expect.stringMatching(/^GH-2026-/) }); // phiếu giao dùng chung
    expect((a.invoice as Record<string, unknown>).legal_entity_id).toBeTruthy();
    const b = await flow('anphu', { branchId: dn });
    const c = await flow('anphu');
    // Đà Nẵng và trụ sở dùng chung bộ đếm HD-2026-: không trùng số
    expect(b.invoice.number).toMatch(/^HD-2026-/);
    expect(c.invoice.number).toMatch(/^HD-2026-/);
    expect(b.invoice.number).not.toBe(c.invoice.number);
  });
  it('chi nhánh không thuộc pháp nhân của chứng từ bị chặn; chi nhánh không đổi được sau khi tạo', async () => {
    const le2 = (await sql('anphu', "INSERT INTO legal_entity (tenant_id, code, name) VALUES ($1, 'LE-02', 'Công ty con') RETURNING id", [ids.anphu.id])).rows[0].id;
    await expect(sql('anphu', `INSERT INTO sales_order (tenant_id, partner_id, owner_id, order_date, currency, legal_entity_id, branch_id, created_by, updated_by)
      VALUES ($1, $2, $3, $4, 'VND', $5, $6, $3, $3)`, [ids.anphu.id, ids.anphu.partners['KH-0001'], ids.anphu.users['u-owner'], TODAY, le2, hn])).rejects.toMatchObject({ code: 'VV001' });
    const { invoice } = await flow('anphu', { branchId: hn });
    await expect(sql('anphu', 'UPDATE invoice SET branch_id = NULL WHERE id = $1', [invoice.id])).rejects.toMatchObject({ code: '42501' });
  });
});

describe('cờ nghiệp vụ chỉ đổi theo hướng mở rộng (Phần B.1)', () => {
  const setFlag = (tenant: string, col: string, v: string) => sql(tenant, `UPDATE business_settings SET ${col} = $1, version = version + 1`, [v]);
  it('trước khi có chứng từ: đổi tự do', async () => {
    await setFlag('minhlong', 'accounting_regime', 'tt133');
    await setFlag('minhlong', 'costing_method', 'periodic_avg');
    await setFlag('minhlong', 'invoice_order_mode', 'many_to_many');
    await setFlag('minhlong', 'invoice_order_mode', 'one_per_order');
    await setFlag('minhlong', 'fx_mode', 'multi');
    await setFlag('minhlong', 'fx_mode', 'vnd_only');
  });
  it('sau khi có chứng từ: chế độ kế toán, giá vốn khoá; đơn–hoá đơn chỉ mở rộng; tiền tệ chỉ đi lên khi có chứng từ ngoại tệ', async () => {
    await flow('minhlong');
    await expect(setFlag('minhlong', 'accounting_regime', 'tt200')).rejects.toMatchObject({ code: 'VV008' });
    await expect(setFlag('minhlong', 'costing_method', 'moving_avg')).rejects.toMatchObject({ code: 'VV008' });
    await setFlag('minhlong', 'invoice_order_mode', 'many_to_many');
    await expect(setFlag('minhlong', 'invoice_order_mode', 'one_per_order')).rejects.toMatchObject({ code: 'VV008' });
    await setFlag('minhlong', 'fx_mode', 'multi_reval');
    await setFlag('minhlong', 'fx_mode', 'multi'); // chưa có chứng từ ngoại tệ: còn hạ được
    await sql('minhlong', "INSERT INTO fx_rate (tenant_id, currency, date, kind, rate, source, reason, created_by) VALUES ($1, 'USD', '2026-11-01', 'buy_transfer', 25000, 'manual', 'Nhập tay cho test', $2)", [ids.minhlong.id, ids.minhlong.users['u-owner']]);
    await flow('minhlong', { currency: 'USD' });
    await expect(setFlag('minhlong', 'fx_mode', 'vnd_only')).rejects.toMatchObject({ code: 'VV008' });
    await setFlag('minhlong', 'fx_mode', 'multi_reval');
    await setFlag('minhlong', 'credit_policy', 'block'); // không ảnh hưởng hạch toán: đổi tự do
  });
  it('cờ bắt buộc tăng version; erp_app không xoá được', async () => {
    await expect(sql('minhlong', "UPDATE business_settings SET credit_policy = 'warn'")).rejects.toMatchObject({ code: 'VV006' });
    await expect(sql('minhlong', 'DELETE FROM business_settings')).rejects.toMatchObject({ code: '42501' });
  });
});

describe('trường tuỳ chỉnh (Q28) và external_ref (Q25)', () => {
  it('khoá chưa khai báo, sai kiểu, thiếu bắt buộc đều bị chặn', async () => {
    await sql('anphu', `INSERT INTO custom_field_def (tenant_id, table_name, key, label, type, options, required) VALUES
      ($1, 'partner', 'kenh', 'Kênh', 'select', '["si","le"]', false), ($1, 'partner', 'ngay_ky', 'Ngày ký HĐ khung', 'date', '[]', false)`, [ids.anphu.id]);
    const pid = ids.anphu.partners['KH-0002'];
    await sql('anphu', `UPDATE partner SET version = version + 1, custom = '{"kenh":"si","ngay_ky":"2026-01-15"}' WHERE id = $1`, [pid]);
    await expect(sql('anphu', `UPDATE partner SET version = version + 1, custom = '{"la":1}' WHERE id = $1`, [pid])).rejects.toMatchObject({ code: '23514' });
    await expect(sql('anphu', `UPDATE partner SET custom = '{"kenh":"online"}' WHERE id = $1`, [pid])).rejects.toMatchObject({ code: '23514' });
    await expect(sql('anphu', `UPDATE partner SET custom = '{"ngay_ky":"15/01/2026"}' WHERE id = $1`, [pid])).rejects.toMatchObject({ code: '23514' });
    await sql('anphu', "UPDATE custom_field_def SET required = true WHERE key = 'kenh'");
    await expect(sql('anphu', "INSERT INTO partner (tenant_id, code, name) VALUES ($1, 'KH-9', 'Không kênh')", [ids.anphu.id])).rejects.toMatchObject({ code: '23514' });
    await sql('anphu', `INSERT INTO partner (tenant_id, code, name, custom) VALUES ($1, 'KH-9', 'Có kênh', '{"kenh":"le"}')`, [ids.anphu.id]);
  });
  it('external_ref duy nhất trong tenant, tenant khác dùng lại được', async () => {
    await sql('anphu', "INSERT INTO product (tenant_id, code, name, external_ref) VALUES ($1, 'IMP-1', 'Hàng nhập', 'misa:VT001')", [ids.anphu.id]);
    await expect(sql('anphu', "INSERT INTO product (tenant_id, code, name, external_ref) VALUES ($1, 'IMP-2', 'Trùng', 'misa:VT001')", [ids.anphu.id])).rejects.toMatchObject({ code: '23505' });
    await sql('minhlong', "INSERT INTO product (tenant_id, code, name, external_ref) VALUES ($1, 'IMP-1', 'Hàng nhập', 'misa:VT001')", [ids.minhlong.id]);
  });
  it('vai trò đối tác chỉ nhận giá trị hợp lệ', async () => {
    await expect(sql('anphu', "INSERT INTO partner (tenant_id, code, name, roles, custom) VALUES ($1, 'NCC-X', 'x', '{vendorr}', '{\"kenh\":\"le\"}')", [ids.anphu.id])).rejects.toMatchObject({ code: '23514' });
  });
});
