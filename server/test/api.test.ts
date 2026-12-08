// API /api/v1: đăng nhập dev, Idempotency-Key, dạng lỗi, luồng đầy đủ qua HTTP
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { CONSUMERS } from '../src/consumers';
import type { Db } from '../src/db';
import { drainOutbox } from '../src/platform/outbox';
import { TODAY, freshDb } from './setup';

let db: Db;
let ids: Awaited<ReturnType<typeof freshDb>>['ids'];
let app: ReturnType<typeof buildApp>;

const call = (method: 'GET' | 'POST', url: string, { user = 'u-owner', tenant = 'anphu', body, key }: { user?: string; tenant?: string; body?: unknown; key?: string } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': tenant, 'x-user': user, ...(key ? { 'idempotency-key': key } : {}) }, ...(body ? { payload: body as object } : {}) });

beforeAll(async () => {
  ({ db, ids } = await freshDb());
  app = buildApp({ db, today: TODAY });
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('API', () => {
  it('health không cần đăng nhập; còn lại cần', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/v1/health' })).json()).toEqual({ ok: true });
    const r = await app.inject({ method: 'GET', url: '/api/v1/sales/orders' });
    expect(r.statusCode).toBe(401);
    expect(r.json()).toMatchObject({ code: 'unauthorized' });
    expect((await call('GET', '/api/v1/sales/orders', { user: 'nobody' })).statusCode).toBe(401);
    expect((await call('GET', '/api/v1/me', { user: 'u-sales' })).json()).toMatchObject({ access: { sales: 'member', finance: 'viewer' }, today: TODAY });
  });

  it('lỗi dữ liệu trả theo trường; thiếu Idempotency-Key bị từ chối', async () => {
    const body = { partnerId: ids.anphu.partners['KH-0001'], lines: [{ qty: -1, name: 'x', unitPrice: 1 }] };
    expect((await call('POST', '/api/v1/sales/orders', { body })).json()).toMatchObject({ code: 'idempotency_required' });
    const r = await call('POST', '/api/v1/sales/orders', { body, key: 'k-invalid-1' });
    expect(r.statusCode).toBe(400);
    expect(r.json()).toMatchObject({ code: 'invalid', details: [{ field: 'lines.0.qty' }] });
  });

  it('luồng đầy đủ qua HTTP, gửi lại cùng khoá không tạo hai đơn', async () => {
    const body = { partnerId: ids.anphu.partners['KH-0002'], lines: [{ productId: ids.anphu.products['SP-003'], qty: 1 }] };
    const a = await call('POST', '/api/v1/sales/orders', { user: 'u-sales', body, key: 'order-001-abc' });
    const b = await call('POST', '/api/v1/sales/orders', { user: 'u-sales', body, key: 'order-001-abc' });
    expect(a.statusCode).toBe(201);
    expect(b.headers['idempotent-replay']).toBe('true');
    expect(b.json().id).toBe(a.json().id);
    expect((await call('GET', '/api/v1/sales/orders?status=draft', { user: 'u-sales' })).json().items).toHaveLength(1);
    const order = a.json();
    expect((await call('POST', `/api/v1/sales/orders/${order.id}/confirm`, { user: 'u-sales', body: { version: 1 } })).json()).toMatchObject({ number: 'DH-2026-0001' });
    const d = await call('POST', `/api/v1/sales/orders/${order.id}/deliveries`, { user: 'u-sales', key: 'deliv-001-abc', body: { lines: [{ orderLineId: order.lines[0].id, qty: 1 }] } });
    expect(d.json()).toMatchObject({ delivery: { number: 'GH-2026-0001' }, order: { status: 'delivered' } });
    await drainOutbox(db, CONSUMERS, { today: TODAY });
    expect((await call('GET', '/api/v1/finance/invoice-queue', { user: 'u-acct' })).json()).toHaveLength(1);
    const inv = (await call('POST', '/api/v1/finance/invoices', { user: 'u-acct', key: 'inv-001-abcd', body: { orderId: order.id } })).json();
    expect(inv).toMatchObject({ status: 'draft', total: 98450000 });
    const issued = await call('POST', `/api/v1/finance/invoices/${inv.id}/issue`, { user: 'u-acct', body: { version: 1 } });
    expect(issued.json()).toMatchObject({ number: 'HD-2026-0001', due_date: '2026-12-08' });
    const stale = await call('POST', `/api/v1/finance/invoices/${inv.id}/issue`, { user: 'u-acct', body: { version: 1 } });
    expect(stale.statusCode).toBe(409);
    const rec = await call('POST', '/api/v1/finance/receipts', { user: 'u-cashier', key: 'rcpt-001-abcd', body: { invoiceId: inv.id, amount: 98450000, method: 'bank' } });
    expect(rec.json()).toMatchObject({ receipt: { number: 'PT-2026-0001' }, invoice: { status: 'paid', balance: 0 } });
    const again = await call('POST', '/api/v1/finance/receipts', { user: 'u-cashier', key: 'rcpt-001-abcd', body: { invoiceId: inv.id, amount: 98450000, method: 'bank' } });
    expect(again.json().receipt.number).toBe('PT-2026-0001'); // không ghi phiếu thu thứ hai
    expect((await call('GET', '/api/v1/finance/receivables', { user: 'u-acct' })).json()).toEqual([]);
  });

  it('quyền và cách ly qua HTTP', async () => {
    const inv = (await call('GET', '/api/v1/finance/invoices', { user: 'u-acct' })).json()[0];
    expect((await call('GET', `/api/v1/finance/invoices/${inv.id}`, { tenant: 'minhlong' })).statusCode).toBe(404);
    expect((await call('POST', `/api/v1/finance/invoices/${inv.id}/void`, { user: 'u-sales', body: { reason: 'thử quyền' } })).statusCode).toBe(403);
    expect((await call('GET', '/api/v1/sales/orders/not-a-uuid')).statusCode).toBe(404);
  });

  it('tham số danh sách sai trả 400, không phải 500; health nhận query', async () => {
    expect((await call('GET', '/api/v1/sales/orders?cursor=rác', { user: 'u-sales' })).json()).toMatchObject({ code: 'invalid', details: { field: 'cursor' } });
    expect((await call('GET', '/api/v1/sales/orders?status=abc', { user: 'u-sales' })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/api/v1/health?probe=1' })).statusCode).toBe(200);
  });

  it('cùng Idempotency-Key cho hai đơn khác nhau bị từ chối, không trả nhầm phiếu giao của đơn kia', async () => {
    const mk = async (key: string) => {
      const o = (await call('POST', '/api/v1/sales/orders', { user: 'u-sales', key, body: { partnerId: ids.anphu.partners['KH-0001'], lines: [{ name: 'A', qty: 1, unitPrice: 1000 }] } })).json();
      await call('POST', `/api/v1/sales/orders/${o.id}/confirm`, { user: 'u-sales', body: { version: 1 } });
      return o;
    };
    const [a, b] = [await mk('same-key-order-a'), await mk('same-key-order-b')];
    const da = await call('POST', `/api/v1/sales/orders/${a.id}/deliveries`, { user: 'u-sales', key: 'same-delivery-key', body: { lines: [{ orderLineId: a.lines[0].id, qty: 1 }] } });
    expect(da.statusCode).toBe(201);
    const db2 = await call('POST', `/api/v1/sales/orders/${b.id}/deliveries`, { user: 'u-sales', key: 'same-delivery-key', body: { lines: [{ orderLineId: b.lines[0].id, qty: 1 }] } });
    expect(db2.statusCode).toBe(409);
  });

  it('cùng Idempotency-Key nhưng khác nội dung hoặc khác người gửi bị từ chối (Report P1)', async () => {
    const body = { partnerId: ids.anphu.partners['KH-0001'], lines: [{ name: 'B', qty: 1, unitPrice: 2000 }] };
    expect((await call('POST', '/api/v1/sales/orders', { user: 'u-sales', key: 'hash-key-0001', body })).statusCode).toBe(201);
    const changed = await call('POST', '/api/v1/sales/orders', { user: 'u-sales', key: 'hash-key-0001', body: { ...body, lines: [{ name: 'B', qty: 2, unitPrice: 2000 }] } });
    expect(changed.statusCode).toBe(409);
    expect((await call('POST', '/api/v1/sales/orders', { user: 'u-owner', key: 'hash-key-0001', body })).statusCode).toBe(409);
    // hết hạn thì khoá dùng lại được
    await db.query("UPDATE idempotency SET expires_at = now() - interval '1 minute' WHERE key = 'hash-key-0001'");
    expect((await call('POST', '/api/v1/sales/orders', { user: 'u-sales', key: 'hash-key-0001', body })).statusCode).toBe(201);
  });

  it('phân trang bằng con trỏ đi hết danh sách, không trùng', async () => {
    const seen: string[] = [];
    let cursor: string | null = '';
    for (let i = 0; i < 10 && cursor !== null; i++) {
      const page: { items: { id: string }[]; next: string | null } = (await call('GET', `/api/v1/sales/orders?limit=1${cursor ? `&cursor=${cursor}` : ''}`, { user: 'u-sales' })).json();
      seen.push(...page.items.map((o) => o.id));
      cursor = page.next;
    }
    const all = (await call('GET', '/api/v1/sales/orders', { user: 'u-sales' })).json().items.map((o: { id: string }) => o.id);
    expect(all.length).toBeGreaterThan(0);
    expect(seen).toEqual(all);
  });
});
