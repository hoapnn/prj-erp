// 0027: bảo trì tài sản — lịch, bắt đầu, hoàn thành có chi phí lên sổ, hẹn lần sau, nhắc hạn
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { TODAY, freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let n = 0;
const call = (method: 'GET' | 'POST', url: string, { user = 'u-owner', body }: { user?: string; body?: unknown } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `amt-test-${++n}-xx` } : {}) }, ...(body ? { payload: body as object } : {}) });
const entry = async (type: string, id: string) => {
  const e = (await db.query('SELECT id FROM journal_entry WHERE source_type = $1 AND source_id = $2', [type, id])).rows[0];
  return e ? (await db.query('SELECT account_code, debit::float AS d, credit::float AS c FROM journal_line WHERE entry_id = $1 ORDER BY line_no', [e.id])).rows.map((l) => [l.account_code, l.d, l.c]) : null;
};
let asset = '';
let partner = '';
const day = (offset: number) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + offset * 86400000).toISOString().slice(0, 10);

beforeAll(async () => {
  ({ db } = await freshDb());
  app = buildApp({ db, today: TODAY });
  const cat = (await call('POST', '/api/v1/assets/categories', { body: { code: 'TB', name: 'Thiết bị', kind: 'fixed', assetAccount: '211', defaultMonths: 36 } })).json().id;
  asset = (await call('POST', '/api/v1/assets/items', { body: { code: 'TS-M', name: 'Máy nén khí', categoryId: cat, cost: 20000000, acquiredOn: '2026-11-01' } })).json().id;
  partner = (await call('GET', '/api/v1/partners?limit=1')).json()[0].id;
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('bảo trì tài sản', () => {
  let m: { id: string; version: number; number: string };

  it('lập lịch: số BT-, quyền member trở lên, nhắc hạn theo số ngày', async () => {
    expect((await call('POST', '/api/v1/assets/maintenance', { user: 'u-view', body: { assetId: asset, type: 'preventive', date: day(3) } })).statusCode).toBe(403);
    const r = await call('POST', '/api/v1/assets/maintenance', { body: { assetId: asset, type: 'preventive', date: day(3), note: 'Thay dầu' } });
    expect(r.statusCode, r.body).toBe(201);
    m = r.json();
    expect(m.number).toMatch(/^BT-2026-/);
    const far = (await call('POST', '/api/v1/assets/maintenance', { body: { assetId: asset, type: 'inspection', date: day(60) } })).json();
    const due = (await call('GET', '/api/v1/assets/maintenance?dueDays=7')).json() as { id: string }[];
    expect(due.map((x) => x.id)).toContain(m.id);
    expect(due.map((x) => x.id)).not.toContain(far.id);
    const late = (await call('POST', '/api/v1/assets/maintenance', { body: { assetId: asset, type: 'repair', date: day(-2) } })).json();
    expect(((await call('GET', '/api/v1/assets/maintenance?status=scheduled')).json() as { id: string; overdue: boolean }[]).find((x) => x.id === late.id)!.overdue).toBe(true);
    await call('POST', `/api/v1/assets/maintenance/${late.id}/cancel`, { body: { version: late.version } });
  });

  it('bắt đầu rồi hoàn thành có chi phí: Nợ 6427 + 1331 / Có 331, hẹn lần sau tạo phiếu mới', async () => {
    const s = await call('POST', `/api/v1/assets/maintenance/${m.id}/start`, { body: { version: m.version } });
    expect(s.json().status).toBe('in_progress');
    const version = s.json().version;
    expect((await call('POST', `/api/v1/assets/maintenance/${m.id}/complete`, { body: { cost: 1000000, version } })).statusCode).toBe(400); // thiếu cách thanh toán
    expect((await call('POST', `/api/v1/assets/maintenance/${m.id}/complete`, { body: { cost: 1000000, source: 'payable', version } })).statusCode).toBe(400); // thiếu nhà cung cấp
    expect((await call('POST', `/api/v1/assets/maintenance/${m.id}/complete`, { user: 'u-sales', body: { cost: 1, source: 'cash', version } })).statusCode).toBe(403);
    const next = day(90);
    const r = await call('POST', `/api/v1/assets/maintenance/${m.id}/complete`, { body: { cost: 1000000, vat: 100000, source: 'payable', partnerId: partner, next, version } });
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json()).toMatchObject({ status: 'done', cost: 1000000 });
    expect(await entry('asset_maintenance', m.id)).toEqual([['6427', 1000000, 0], ['1331', 100000, 0], ['331', 0, 1100000]]);
    const all = (await call('GET', `/api/v1/assets/maintenance?assetId=${asset}&status=scheduled`)).json() as { type: string; date: string; note: string }[];
    expect(all.find((x) => String(x.date).slice(0, 10) === next)).toMatchObject({ type: 'preventive', note: 'Thay dầu' });
    expect((await call('POST', `/api/v1/assets/maintenance/${m.id}/cancel`, { body: { version: r.json().version } })).statusCode).toBe(409); // đã đóng
  });

  it('hoàn thành không chi phí: không có bút toán; sửa chữa hẹn lại thành kiểm tra; phiếu đã xong không sửa ở CSDL', async () => {
    const r = (await call('POST', '/api/v1/assets/maintenance', { body: { assetId: asset, type: 'repair', date: day(1) } })).json();
    const d = await call('POST', `/api/v1/assets/maintenance/${r.id}/complete`, { body: { next: day(30), version: r.version } });
    expect(d.statusCode).toBe(201);
    expect(await entry('asset_maintenance', r.id)).toBeNull();
    const nxt = (await call('GET', `/api/v1/assets/maintenance?assetId=${asset}&status=scheduled`)).json() as { type: string; date: string }[];
    expect(nxt.find((x) => String(x.date).slice(0, 10) === day(30))!.type).toBe('inspection');
    await expect(db.query("UPDATE asset_maintenance SET note = 'x'")).rejects.toBeTruthy();
    await expect(db.query('DELETE FROM asset_maintenance')).rejects.toBeTruthy();
  });

  it('tài sản đã thanh lý không lập lịch bảo trì', async () => {
    const cat = (await call('GET', '/api/v1/assets/categories')).json()[0].id;
    const a = (await call('POST', '/api/v1/assets/items', { body: { code: 'TS-X', name: 'Cũ', categoryId: cat, cost: 1000000, acquiredOn: '2026-10-01' } })).json();
    await call('POST', `/api/v1/assets/items/${a.id}/dispose`, { body: { method: 'sale', proceeds: 0, costs: 0, version: a.version } });
    const r = await call('POST', '/api/v1/assets/maintenance', { body: { assetId: a.id, type: 'repair', date: day(1) } });
    expect([409, 400]).toContain(r.statusCode);
  });
});
