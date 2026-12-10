// 0025: trả hàng bán — phiếu trả theo hoá đơn, nhập lại kho (Nợ 156 / Có 632), ghi có bằng hoá đơn điều chỉnh giảm
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { type Db, inTenant } from '../src/db';
import { TODAY, freshDb } from './setup';

let db: Db;
let sql: (text: string, params?: unknown[]) => Promise<unknown>;
let app: ReturnType<typeof buildApp>;
let n = 0;
const call = (method: 'GET' | 'POST', url: string, { user = 'u-owner', body }: { user?: string; body?: unknown } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `sr-test-${++n}-xx` } : {}) }, ...(body ? { payload: body as object } : {}) });
const tenantId = async () => (await db.query("SELECT id FROM tenant WHERE code = 'anphu'")).rows[0].id as string;
const gl = async (code: string) => Number((await db.query('SELECT coalesce(sum(debit - credit), 0) AS b FROM journal_line WHERE account_code = $1', [code])).rows[0].b);
const stockQty = async (p: string) => Number((await db.query('SELECT coalesce(sum(qty), 0) AS q FROM stock_balance WHERE product_id = $1', [p])).rows[0].q);

let wh = '';
let sp = '';
let partner = '';
let inv: { id: string; lines: { id: string; qty: number }[] };

beforeAll(async () => {
  const f = await freshDb();
  db = f.db;
  sql = (text, params = []) => inTenant(db, { tenantId: f.ids.anphu.id, userId: f.ids.anphu.users['u-owner'] }, (tx) => tx.query(text, params));
  app = buildApp({ db, today: TODAY });
  await db.query('UPDATE business_settings SET stock_gl = true, stock_on_delivery = true, version = version + 1 WHERE tenant_id = $1', [await tenantId()]);
  const prods = (await call('GET', '/api/v1/products')).json() as { id: string; kind: string }[];
  sp = prods.find((p) => p.kind === 'goods')!.id;
  partner = (await call('GET', '/api/v1/partners?limit=1')).json()[0].id;
  wh = (await call('POST', '/api/v1/warehouses', { body: { code: 'K1', name: 'Kho chính', isDefault: true } })).json().id;
  await call('POST', '/api/v1/stock/moves', { body: { kind: 'receipt', warehouseId: wh, lines: [{ productId: sp, qty: 20, unitCost: 100000 }] } });
  const d = (await call('POST', '/api/v1/finance/invoices', { body: { partnerId: partner, lines: [{ productId: sp, name: 'Hàng thử', qty: 10, unitPrice: 150000, vatCode: '10' }] } })).json();
  const issued = await call('POST', `/api/v1/finance/invoices/${d.id}/issue`, { user: 'u-acct', body: { version: d.version } });
  expect(issued.statusCode, issued.body).toBe(200);
  inv = (await call('GET', `/api/v1/finance/invoices/${d.id}`)).json();
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('trả hàng bán', () => {
  let ret: { id: string; version: number; number: string };
  it('chỉ trả theo hoá đơn đã phát hành, không quá số đã bán', async () => {
    const line = inv.lines[0].id;
    expect((await call('POST', '/api/v1/sales/returns', { user: 'u-view', body: { invoiceId: inv.id, reason: 'Hàng lỗi', lines: [{ invoiceLineId: line, qty: 1 }] } })).statusCode).toBe(403);
    expect((await call('POST', '/api/v1/sales/returns', { body: { invoiceId: inv.id, reason: 'Hàng lỗi', lines: [{ invoiceLineId: line, qty: 11 }] } })).statusCode).toBe(409);
    expect((await call('POST', '/api/v1/sales/returns', { body: { invoiceId: inv.id, reason: 'x', lines: [{ invoiceLineId: line, qty: 1 }] } })).statusCode).toBe(400);
    const r = await call('POST', '/api/v1/sales/returns', { body: { invoiceId: inv.id, reason: 'Hàng lỗi', lines: [{ invoiceLineId: line, qty: 4 }] } });
    expect(r.statusCode, r.body).toBe(201);
    ret = r.json();
    expect(ret).toMatchObject({ status: 'draft', number: expect.stringMatching(/^TH-/) });
    // số đã trả trước đó được tính: còn 6
    expect((await call('POST', '/api/v1/sales/returns', { body: { invoiceId: inv.id, reason: 'Thêm', lines: [{ invoiceLineId: line, qty: 7 }] } })).statusCode).toBe(409);
  });

  it('nhận hàng: nhập lại kho theo giá vốn, Nợ 156 / Có 632; chưa nhận thì chưa ghi có', async () => {
    expect((await call('POST', `/api/v1/sales/returns/${ret.id}/credit`, { body: { version: ret.version } })).statusCode).toBe(409);
    const before = { stock: await stockQty(sp), inv156: await gl('156'), cogs: await gl('632') };
    const r = await call('POST', `/api/v1/sales/returns/${ret.id}/receive`, { body: { version: ret.version } });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({ status: 'received' });
    expect(await stockQty(sp)).toBe(before.stock + 4);
    expect(await gl('156')).toBe(before.inv156 + 400000);
    expect(await gl('632')).toBe(before.cogs - 400000);
    expect(await gl('3388')).toBe(-2000000); // phiếu nhập 20 × 100.000 ban đầu; hàng trả không đụng 3388
    expect((await call('POST', `/api/v1/sales/returns/${ret.id}/receive`, { body: { version: r.json().version } })).statusCode).toBe(409);
    ret = r.json();
  });

  it('ghi có: hoá đơn chưa gửi CQT thì phải huỷ và lập lại; đã gửi thì tạo hoá đơn điều chỉnh giảm nháp đúng số hàng trả', async () => {
    const early = await call('POST', `/api/v1/sales/returns/${ret.id}/credit`, { body: { version: ret.version } });
    expect(early.statusCode).toBe(409);
    expect(early.json().message).toMatch(/chưa gửi CQT/);
    await sql("UPDATE invoice SET einvoice_ref = 'CQT-1', version = version + 1 WHERE id = $1", [inv.id]);
    const r = await call('POST', `/api/v1/sales/returns/${ret.id}/credit`, { body: { version: ret.version } });
    expect(r.statusCode, r.body).toBe(200);
    const { return: back, creditNote } = r.json();
    expect(back).toMatchObject({ status: 'credited', credit_invoice_id: creditNote.id });
    expect(creditNote).toMatchObject({ kind: 'adjust_down', status: 'draft', net: 600000, vat: 60000, total: 660000, original_invoice_id: inv.id });
    expect((await call('GET', `/api/v1/sales/returns?invoiceId=${inv.id}`)).json()).toHaveLength(2 - 1);
  });

  it('phiếu nháp huỷ được; phiếu đã nhận không huỷ', async () => {
    const line = inv.lines[0].id;
    const r = (await call('POST', '/api/v1/sales/returns', { body: { invoiceId: inv.id, reason: 'Khách đổi ý', lines: [{ invoiceLineId: line, qty: 2 }] } })).json();
    const c = await call('POST', `/api/v1/sales/returns/${r.id}/cancel`, { body: { version: r.version } });
    expect(c.json().status).toBe('cancelled');
    // phiếu huỷ trả lại số được phép trả
    const again = await call('POST', '/api/v1/sales/returns', { body: { invoiceId: inv.id, reason: 'Trả lại', lines: [{ invoiceLineId: line, qty: 6 }] } });
    expect(again.statusCode, again.body).toBe(201);
  });
});
