// 0034: 8 phân hệ vận hành trên API — dữ liệu mẫu nạp được, quyền theo vai trò, khoá lạc quan, kv, lưu trữ
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { seedVvs } from '../src/seed-demo';
import { seedRecordsVvs } from '../src/seed-records';
import { freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let out: Record<string, number>;
let n = 0;
const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, user: string, body?: unknown) =>
  app.inject({ method, url, headers: { 'x-tenant': 'vvs', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `ops-test-${++n}-xxxx` } : {}) }, ...(body ? { payload: body as object } : {}) });

beforeAll(async () => {
  const f = await freshDb();
  db = f.db;
  const vvs = await seedVvs(db);
  out = await seedRecordsVvs(db, vvs.id, vvs.users);
  app = buildApp({ db, today: '2026-11-23' });
}, 180_000);
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('phân hệ vận hành', () => {
  it('dữ liệu mẫu của 8 phân hệ nạp được, đọc lại đủ số dòng', async () => {
    expect(out.opsRows).toBeGreaterThan(100);
    expect(out.opsRoles).toBeGreaterThan(20);
    const r = await call('GET', '/api/v1/ops/production/orders', 'u-thinh');
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().length).toBe(4);
    expect((await call('GET', '/api/v1/ops/maintenance/work-orders', 'u-quan')).json().length).toBe(6);
    const kv = (await call('GET', '/api/v1/ops/controlling/kv', 'u-thinh')).json() as Array<{ id: string; value: unknown }>;
    expect(kv.find((x) => x.id === 'settings')?.value).toMatchObject({ warnAt: expect.any(Number) });
  });
  it('quyền theo vai trò: người chỉ xem đọc được nhưng không ghi; không có vai trò thì 403', async () => {
    expect((await call('GET', '/api/v1/ops/production/orders', 'u-mai')).statusCode).toBe(200);
    expect((await call('POST', '/api/v1/ops/production/orders', 'u-mai', { id: 'x1', number: 'MO-X' })).statusCode).toBe(403);
    expect((await call('GET', '/api/v1/ops/quality/plans', 'u-mai')).statusCode).toBe(403);
  });
  it('tạo, sửa cần version, sai version 409, lưu trữ thay xoá', async () => {
    const c = await call('POST', '/api/v1/ops/production/orders', 'u-thinh', { id: 'mo-test', number: 'MO-TEST', qty: 3 });
    expect(c.statusCode, c.body).toBe(201);
    expect((await call('PATCH', '/api/v1/ops/production/orders/mo-test', 'u-thinh', { qty: 4 })).statusCode).toBe(400);
    expect((await call('PATCH', '/api/v1/ops/production/orders/mo-test', 'u-thinh', { qty: 4, version: 7 })).statusCode).toBe(409);
    const p = await call('PATCH', '/api/v1/ops/production/orders/mo-test', 'u-thinh', { qty: 4, version: 1 });
    expect(p.json()).toMatchObject({ qty: 4, number: 'MO-TEST', version: 2 });
    expect((await call('DELETE', '/api/v1/ops/production/orders/mo-test?version=2', 'u-thinh')).statusCode).toBe(200);
    expect((await call('GET', '/api/v1/ops/production/orders', 'u-thinh')).json().some((x: { id: string }) => x.id === 'mo-test')).toBe(false);
  });
  it('kv giữ nguyên giá trị lồng nhau (mảng, đối tượng, số)', async () => {
    const v = { rate: { labour: 120000 }, tiers: [1, 2, 3], on: true };
    expect((await call('POST', '/api/v1/ops/service/kv', 'u-thinh', { id: 'test-key', value: v })).statusCode).toBe(201);
    const got = (await call('GET', '/api/v1/ops/service/kv/test-key', 'u-thinh')).json();
    expect(got.value).toEqual(v);
  });
});
