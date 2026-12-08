// 0012: những gì adapter http của giao diện dùng — mã của client, sửa/xoá nháp, giao hai bước, hoá đơn lập tay, refs, CORS
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { CONSUMERS } from '../src/consumers';
import type { Db } from '../src/db';
import { drainOutbox } from '../src/platform/outbox';
import { TODAY, freshDb } from './setup';

let db: Db;
let ids: Awaited<ReturnType<typeof freshDb>>['ids'];
let app: ReturnType<typeof buildApp>;
let n = 0;
const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'OPTIONS', url: string, { user = 'u-owner', body, key = true, origin }: { user?: string; body?: unknown; key?: boolean; origin?: string } = {}) =>
  app.inject({
    method,
    url,
    headers: { 'x-tenant': 'anphu', 'x-user': user, ...(key && method === 'POST' ? { 'idempotency-key': `fe-test-${++n}` } : {}), ...(origin ? { origin } : {}) },
    ...(body ? { payload: body as object } : {}),
  });

beforeAll(async () => {
  ({ db, ids } = await freshDb());
  app = buildApp({ db, today: TODAY, corsOrigins: ['http://localhost:5173', 'null'] });
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('API cho giao diện (0012)', () => {
  it('refs trả mã ↔ id; thêm khách theo mã, gửi lại không trùng', async () => {
    const r = (await call('GET', '/api/v1/refs')).json();
    expect(r.users.map((u: { code: string }) => u.code)).toContain('u-sales');
    expect(r.partners.find((p: { code: string }) => p.code === 'KH-0001').id).toBe(ids.anphu.partners['KH-0001']);
    const a = await call('POST', '/api/v1/partners', { body: { code: 'fe-k1', name: 'Công ty Mới' } });
    expect(a.statusCode).toBe(201);
    const b = await call('POST', '/api/v1/partners', { body: { code: 'fe-k1', name: 'Công ty Mới' } });
    expect(b.statusCode).toBe(200);
    expect(b.json().id).toBe(a.json().id);
    expect((await call('POST', '/api/v1/partners', { user: 'u-view', body: { code: 'fe-k2', name: 'X' } })).statusCode).toBe(403);
  });

  it('đơn nháp: mã client, sửa dòng, xoá; đơn đã xác nhận không xoá', async () => {
    const body = { partnerId: ids.anphu.partners['KH-0001'], externalRef: 'so-fe-1', contactName: 'Chị Hoa', dealRef: 'd9', lines: [{ name: 'A', qty: 1, unitPrice: 100000, vatCode: '10' }] };
    const o = (await call('POST', '/api/v1/sales/orders', { body })).json();
    expect(o).toMatchObject({ external_ref: 'so-fe-1', contact_name: 'Chị Hoa', deal_ref: 'd9', partner_code: 'KH-0001', owner_code: 'u-owner', total: 110000 });
    // cùng mã client lần nữa (khoá idempotency khác) → trùng
    expect((await call('POST', '/api/v1/sales/orders', { body })).statusCode).toBe(409);
    const p = (await call('PATCH', `/api/v1/sales/orders/${o.id}`, { body: { version: 1, lines: [{ name: 'B', qty: 2, unitPrice: 50000, vatCode: '8' }, { name: 'C', qty: 1, unitPrice: 1000, vatCode: 'exempt' }] } })).json();
    expect(p).toMatchObject({ version: 2, net: 101000, vat: 8000, total: 109000 });
    expect(p.lines.map((l: { name: string }) => l.name)).toEqual(['B', 'C']);
    expect((await call('DELETE', `/api/v1/sales/orders/${o.id}?version=1`)).statusCode).toBe(409);
    expect((await call('DELETE', `/api/v1/sales/orders/${o.id}?version=2`)).json()).toEqual({ id: o.id, deleted: true });
    expect((await call('GET', `/api/v1/sales/orders/${o.id}`)).statusCode).toBe(404);
    const c = (await call('POST', '/api/v1/sales/orders', { body: { ...body, externalRef: 'so-fe-2' } })).json();
    await call('POST', `/api/v1/sales/orders/${c.id}/confirm`, { body: { version: 1 } });
    expect((await call('DELETE', `/api/v1/sales/orders/${c.id}?version=2`)).statusCode).toBe(409);
    expect((await call('PATCH', `/api/v1/sales/orders/${c.id}`, { body: { version: 2, contactName: 'X' } })).statusCode).toBe(409);
  });

  it('giao hai bước: xuất (shipped) rồi khách nhận; đơn chỉ "đã giao" khi phiếu cuối được nhận', async () => {
    const o = (await call('POST', '/api/v1/sales/orders', { body: { partnerId: ids.anphu.partners['KH-0002'], externalRef: 'so-fe-3', lines: [{ name: 'A', qty: 3, unitPrice: 1000, vatCode: '10' }] } })).json();
    await call('POST', `/api/v1/sales/orders/${o.id}/confirm`, { body: { version: 1 } });
    const s1 = (await call('POST', `/api/v1/sales/orders/${o.id}/deliveries`, { body: { status: 'shipped', externalRef: 'dv-fe-1', lines: [{ orderLineId: o.lines[0].id, qty: 3 }] } })).json();
    expect(s1.orderStatus).toBe('delivering');
    expect(s1.order.deliveries[0]).toMatchObject({ status: 'shipped', delivered_at: null, external_ref: 'dv-fe-1', lines: [{ qty: 3 }] });
    expect(s1.order.lines[0].delivered_qty).toBe(3);
    // chưa nhận thì chưa lập hoá đơn được
    expect((await call('POST', '/api/v1/finance/invoices', { body: { orderId: o.id } })).statusCode).toBe(409);
    const d = (await call('POST', `/api/v1/sales/orders/${o.id}/deliveries/${s1.delivery.id}/confirm`, { body: {} })).json();
    expect(d).toMatchObject({ orderStatus: 'delivered', delivery: { status: 'delivered', deliveredAt: TODAY } });
    expect((await call('POST', `/api/v1/sales/orders/${o.id}/deliveries/${s1.delivery.id}/confirm`, { body: {} })).statusCode).toBe(409);
    await drainOutbox(db, CONSUMERS, { today: TODAY });
    const q = (await call('GET', '/api/v1/finance/invoice-queue', { user: 'u-acct' })).json();
    expect(q.map((x: { order_id: string }) => x.order_id)).toContain(o.id);
    // CSDL: phiếu giao chỉ đi shipped → delivered, đơn 'delivered' khi còn phiếu chưa nhận bị chặn
    await expect(db.query("UPDATE delivery SET status = 'shipped', delivered_at = NULL, version = version + 1 WHERE id = $1", [s1.delivery.id])).rejects.toMatchObject({ code: 'VV002' });
  });

  it('hoá đơn từ đơn mang người bán, liên hệ, cơ hội; hoá đơn lập tay sửa được khi nháp; phiếu thu có số tham chiếu', async () => {
    const list = (await call('GET', '/api/v1/sales/orders?full=1')).json();
    const o = list.items.find((x: { external_ref: string }) => x.external_ref === 'so-fe-3');
    expect(o.deliveries[0].lines).toHaveLength(1);
    const inv = (await call('POST', '/api/v1/finance/invoices', { user: 'u-acct', body: { orderId: o.id, externalRef: 'inv-fe-1' } })).json();
    expect(inv).toMatchObject({ external_ref: 'inv-fe-1', owner_code: 'u-owner', order_ref: 'so-fe-3', partner_code: 'KH-0002' });
    const m = (await call('POST', '/api/v1/finance/invoices', { user: 'u-acct', body: { partnerId: ids.anphu.partners['KH-0001'], ownerId: ids.anphu.users['u-sales'], externalRef: 'inv-fe-2', lines: [{ name: 'Phí dịch vụ', qty: 1, unitPrice: 2000000, vatCode: '10' }] } })).json();
    expect(m).toMatchObject({ order_id: null, owner_code: 'u-sales', total: 2200000, status: 'draft' });
    const e = (await call('PATCH', `/api/v1/finance/invoices/${m.id}`, { user: 'u-acct', body: { version: 1, contactName: 'Anh Tú', lines: [{ name: 'Phí dịch vụ', qty: 2, unitPrice: 2000000, vatCode: '10' }] } })).json();
    expect(e).toMatchObject({ version: 2, contact_name: 'Anh Tú', total: 4400000 });
    // dòng của hoá đơn từ đơn bán theo số đã giao, không sửa tay
    expect((await call('PATCH', `/api/v1/finance/invoices/${inv.id}`, { user: 'u-acct', body: { version: 1, lines: [{ name: 'x', qty: 1, unitPrice: 1 }] } })).statusCode).toBe(409);
    const iss = (await call('POST', `/api/v1/finance/invoices/${m.id}/issue`, { user: 'u-acct', body: { version: 2 } })).json();
    const r = (await call('POST', '/api/v1/finance/receipts', { user: 'u-acct', body: { invoiceId: iss.id, amount: 1000000, ref: 'VCB 12-34', externalRef: 'pay-fe-1' } })).json();
    expect(r.receipt).toMatchObject({ ref: 'VCB 12-34', external_ref: 'pay-fe-1' });
    const full = (await call('GET', '/api/v1/finance/invoices?full=1', { user: 'u-acct' })).json();
    const got = full.find((x: { id: string }) => x.id === m.id);
    expect(got.receipts[0]).toMatchObject({ ref: 'VCB 12-34', kind: 'normal', created_by_code: 'u-acct', external_ref: 'pay-fe-1' });
    expect(got.lines).toHaveLength(1);
    // erp_app vẫn không có quyền DELETE dòng hoá đơn (0005), chỉ qua hàm nháp; hàm từ chối hoá đơn đã phát hành
    await expect(db.query('SELECT draft_invoice_lines_delete($1)', [m.id])).rejects.toThrow();
  });

  it('CORS chỉ cho nguồn đã khai báo; OPTIONS không cần đăng nhập', async () => {
    const pre = await app.inject({ method: 'OPTIONS', url: '/api/v1/sales/orders', headers: { origin: 'http://localhost:5173' } });
    expect(pre.statusCode).toBe(204);
    expect(pre.headers['access-control-allow-headers']).toContain('x-tenant');
    expect((await call('GET', '/api/v1/refs', { origin: 'null' })).headers['access-control-allow-origin']).toBe('null');
    expect((await call('GET', '/api/v1/refs', { origin: 'https://evil.example' })).headers['access-control-allow-origin']).toBeUndefined();
  });
});
