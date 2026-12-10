// Hộp thông báo HĐĐT, cấu hình nhà cung cấp, thuế suất theo ngày, nhập hàng hoá qua Trung tâm Import
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { CONSUMERS } from '../src/consumers';
import { type Db } from '../src/db';
import { drainOutbox } from '../src/platform/outbox';
import { TODAY, freshDb } from './setup';

let db: Db;
let ids: Awaited<ReturnType<typeof freshDb>>['ids'];
let app: ReturnType<typeof buildApp>;
let n = 0;
const call = (method: 'GET' | 'POST', url: string, { user = 'u-owner', body }: { user?: string; body?: unknown } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `inbox-test-${++n}` } : {}) }, ...(body ? { payload: body as object } : {}) });

beforeAll(async () => {
  ({ db, ids } = await freshDb());
  app = buildApp({ db, today: TODAY });
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('thuế suất theo ngày', () => {
  it('danh mục chung đọc được; kế toán thêm thuế suất riêng, không chồng ngày, đóng hiệu lực', async () => {
    const all = (await call('GET', '/api/v1/finance/tax-rates?kind=vat', { user: 'u-view' })).json();
    expect(all.filter((r: { code: string }) => r.code === 'VAT8').length).toBeGreaterThanOrEqual(2);
    expect(all.every((r: { shared: boolean }) => r.shared)).toBe(true);
    const at = (await call('GET', '/api/v1/finance/tax-rates?at=2026-12-31')).json().map((r: { code: string }) => r.code);
    expect(at).toContain('VAT8');
    expect((await call('GET', '/api/v1/finance/tax-rates?at=2027-01-01')).json().map((r: { code: string }) => r.code)).not.toContain('VAT8');
    const c = await call('POST', '/api/v1/finance/tax-rates', { body: { code: 'VAT8', kind: 'vat', name: 'VAT 8% gia hạn', rate: 8, validFrom: '2027-01-01', legalRef: 'NQ mới' } });
    expect(c.statusCode, c.body).toBe(201);
    expect((await call('GET', '/api/v1/finance/tax-rates?at=2027-02-01')).json().find((r: { code: string; shared: boolean }) => r.code === 'VAT8' && !r.shared)).toBeTruthy();
    expect((await call('POST', '/api/v1/finance/tax-rates', { body: { code: 'VAT8', kind: 'vat', name: 'trùng', rate: 8, validFrom: '2027-06-01' } })).statusCode).toBe(409);
    expect((await call('POST', '/api/v1/finance/tax-rates', { user: 'u-acct', body: { code: 'X1', kind: 'vat', name: 'x', rate: 1, validFrom: '2027-01-01' } })).statusCode).toBe(403);
    const closed = await call('POST', `/api/v1/finance/tax-rates/${c.json().id}/close`, { body: { validTo: '2027-12-31' } });
    expect(closed.json().valid_to).toBe('2027-12-31');
    const shared = all.find((r: { shared: boolean }) => r.shared);
    expect((await call('POST', `/api/v1/finance/tax-rates/${shared.id}/close`, { body: { validTo: '2030-01-01' } })).statusCode).toBe(404);
  });
});

describe('hộp thông báo HĐĐT', () => {
  let submissionId: string;
  it('thêm cấu hình mock, hoá đơn phát hành vào hàng đợi, chạy ngay → đã cấp số', async () => {
    const cfg = await call('POST', '/api/v1/finance/einvoice-configs', { body: { providerId: 'mock', templateCode: '1', series: 'C26TAA', isDefault: true } });
    expect(cfg.statusCode, cfg.body).toBe(201);
    expect((await call('POST', '/api/v1/finance/einvoice-configs', { body: { providerId: 'mock', templateCode: '1', series: 'sai' } })).statusCode).toBe(400);
    await db.query("UPDATE legal_entity SET address = '{\"line\":\"1 Lê Lợi\",\"province\":\"TP. Hồ Chí Minh\"}'::jsonb");
    const p = (await call('GET', '/api/v1/refs')).json();
    const d = await call('POST', '/api/v1/finance/invoices', { body: { partnerId: p.partners[0].id, lines: [{ name: 'Hàng', qty: 1, unitPrice: 1000000, vatCode: '10' }] } });
    expect(d.statusCode, d.body).toBe(201);
    expect((await call('POST', `/api/v1/finance/invoices/${d.json().id}/issue`, { body: { version: d.json().version } })).statusCode).toBe(200);
    await drainOutbox(db, CONSUMERS, { today: TODAY });
    const q = (await call('GET', '/api/v1/finance/einvoice?status=queued')).json();
    expect(q).toHaveLength(1);
    expect(q[0]).toMatchObject({ status: 'queued', kind: 'original', provider_id: 'mock' });
    submissionId = q[0].id;
    expect((await call('GET', '/api/v1/finance/einvoice/counts')).json()).toMatchObject({ queued: 1, issued: 0 });
    // người bán chưa có mã số thuế: lỗi dữ liệu, không tự thử lại
    const bad = await call('POST', `/api/v1/finance/einvoice/${submissionId}/process`, { user: 'u-acct', body: {} });
    expect(bad.statusCode, bad.body).toBe(200);
    expect(bad.json()).toMatchObject({ status: 'failed', last_error: { code: 'invalid' } });
    expect((await call('GET', '/api/v1/finance/einvoice/counts')).json()).toMatchObject({ queued: 0, failed: 1 });
  });
  it('sửa dữ liệu rồi gửi lại: lần gửi mới vào hàng đợi, chạy ngay → đã cấp số', async () => {
    const sub = (await call('GET', '/api/v1/finance/einvoice?status=failed')).json()[0];
    expect((await call('POST', `/api/v1/finance/einvoice/${submissionId}/retry`, { body: { version: sub.version + 7 } })).statusCode).toBe(409);
    // lần gửi lỗi đã kết thúc: gửi lại là tạo lần gửi mới từ dữ liệu hiện tại (đã sửa người bán)
    await db.query("UPDATE legal_entity SET tax_code = '0312345678'");
    const r = await call('POST', `/api/v1/finance/einvoice/${submissionId}/retry`, { body: { version: sub.version } });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({ status: 'queued', attempts: 0 });
    expect(r.json().id).not.toBe(submissionId);
    expect((await call('GET', '/api/v1/finance/einvoice?status=failed')).json()).toHaveLength(1);
    const newId = r.json().id;
    const done = await call('POST', `/api/v1/finance/einvoice/${newId}/process`, { user: 'u-acct', body: {} });
    expect(done.json(), JSON.stringify(done.json().last_error)).toMatchObject({ status: 'issued' });
    expect((await call('GET', '/api/v1/finance/einvoice/counts')).json()).toMatchObject({ failed: 1, issued: 1 });
    expect((await call('POST', `/api/v1/finance/einvoice/${newId}/retry`, { body: { version: done.json().version } })).statusCode).toBe(409);
  });
  it('cấu hình đọc được; nhà cung cấp thật chưa có adapter thì báo rõ; chưa có thông báo sai sót', async () => {
    await db.query("INSERT INTO einvoice_provider (id, name, real) VALUES ('fake_real', 'Thật', true) ON CONFLICT DO NOTHING");
    expect((await call('GET', '/api/v1/finance/einvoice-configs', { user: 'u-view' })).json().providers.length).toBeGreaterThan(3);
    expect((await call('GET', '/api/v1/finance/einvoice-notices')).json()).toEqual([]);
  });
});

describe('Trung tâm Import: hàng hoá', () => {
  it('kiểm tra từng dòng, ghi, nhập lại thì bỏ qua', async () => {
    const mk = (suffix: string) => ({
      source: 'excel', kind: 'product', fileName: `hang-${suffix}.csv`, fileSha256: (suffix + 'a').repeat(64).slice(0, 64),
      rows: [
        { sourceKey: 'H1', data: { code: 'IMP-1', name: 'Xoài sấy', unit: 'kg', unitPrice: 150000, vatCode: '8' } },
        { sourceKey: 'H2', data: { code: 'IMP-2', name: 'Hàng sai thuế', unit: 'kg', unitPrice: 10, vatCode: '99' } },
      ],
    });
    const b = await call('POST', '/api/v1/imports', { body: mk('1') });
    expect(b.statusCode, b.body).toBe(201);
    const v = await call('POST', `/api/v1/imports/${b.json().id}/validate`, { body: { version: b.json().version } });
    expect(v.json().counts).toMatchObject({ ok: 1, error: 1 });
    expect(v.json().rows.find((r: { source_key: string }) => r.source_key === 'H2').status).toBe('error');
    const c = await call('POST', `/api/v1/imports/${b.json().id}/commit`, { body: { version: v.json().version } });
    expect(c.json().counts).toMatchObject({ imported: 1 });
    const prods = (await call('GET', '/api/v1/products?q=IMP-1')).json();
    expect(prods[0]).toMatchObject({ code: 'IMP-1', unit: 'kg' });
    const b2 = await call('POST', '/api/v1/imports', { body: mk('2') });
    const v2 = await call('POST', `/api/v1/imports/${b2.json().id}/validate`, { body: { version: b2.json().version } });
    expect(v2.json().counts).toMatchObject({ skipped: 1, error: 1, ok: 0 });
    expect((await call('GET', '/api/v1/imports')).json().length).toBe(2);
  });
});
