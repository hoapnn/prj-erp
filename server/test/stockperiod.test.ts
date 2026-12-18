// 0017: giá vốn bình quân theo kỳ — xuất ghi giá tạm, chốt cuối tháng đưa về bình quân kỳ, sổ cái khớp, khoá kỳ
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { TODAY, freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let n = 0;
const call = (method: 'GET' | 'POST', url: string, body?: unknown) =>
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': 'u-owner', ...(method === 'POST' ? { 'idempotency-key': `sp-test-${++n}` } : {}) }, ...(body ? { payload: body as object } : {}) });
const tid = async () => (await db.query("SELECT id FROM tenant WHERE code = 'anphu'")).rows[0].id as string;
const gl = async (code: string) => Number((await db.query('SELECT coalesce(sum(debit - credit), 0) AS b FROM journal_line WHERE account_code = $1', [code])).rows[0].b);
const stockValue = async () => Number((await db.query('SELECT coalesce(sum(value), 0) AS v FROM stock_balance')).rows[0].v);

let w: string;
let sp: string;
beforeAll(async () => {
  ({ db } = await freshDb());
  app = buildApp({ db, today: TODAY });
  await db.query('UPDATE business_settings SET costing_method = $2, stock_gl = true, version = version + 1 WHERE tenant_id = $1', [await tid(), 'periodic_avg']);
  sp = ((await call('GET', '/api/v1/products')).json() as { id: string }[])[0].id;
  w = (await call('POST', '/api/v1/warehouses', { code: 'K1', name: 'Kho chính' })).json().id;
});
afterAll(async () => {
  await app.close();
  await db.end();
});

const move = (kind: string, date: string, qty: number, unitCost?: number) =>
  call('POST', '/api/v1/stock/moves', { kind, date, warehouseId: w, reason: 'Xuất bán', lines: [{ productId: sp, qty, ...(unitCost === undefined ? {} : { unitCost }) }] });

describe('chốt giá vốn bình quân kỳ (0017)', () => {
  it('trong tháng xuất theo giá tạm; chốt tháng đưa về bình quân kỳ và sổ cái 156 khớp tồn', async () => {
    expect((await move('receipt', '2026-01-05', 10, 100)).statusCode).toBe(201);
    expect((await move('issue', '2026-01-10', 5)).statusCode).toBe(201); // giá tạm 100 → 500
    expect((await move('receipt', '2026-01-20', 10, 200)).statusCode).toBe(201);
    expect(await stockValue()).toBe(1000 + 2000 - 500);
    const r = await call('POST', '/api/v1/stock/period-close', { period: '2026-01' });
    expect(r.statusCode).toBe(201);
    // bình quân kỳ = (1000 + 2000) / 20 = 150; xuất 5 → 750; chênh +250
    expect(r.json().totalDelta).toBe(250);
    expect(await stockValue()).toBe(3000 - 750);
    expect(await gl('156')).toBe(await stockValue());
    expect(await gl('632')).toBe(750);
  });

  it('kỳ đã chốt: không lập phiếu thêm, không chốt lại, không đảo phiếu revalue', async () => {
    const add = await move('receipt', '2026-01-25', 1, 100);
    expect(add.statusCode).toBeGreaterThanOrEqual(400);
    expect((await call('POST', '/api/v1/stock/period-close', { period: '2026-01' })).statusCode).toBe(409);
    const rv = (await call('GET', '/api/v1/stock/moves?kind=revalue')).json() as { id: string }[];
    expect(rv).toHaveLength(1);
    expect((await call('POST', `/api/v1/stock/moves/${rv[0].id}/reverse`, { reason: 'Thử đảo' })).statusCode).toBeGreaterThanOrEqual(400);
  });

  it('chốt tuần tự, kỳ chưa kết thúc bị chặn; tháng sau lấy số dư đầu kỳ đã điều chỉnh', async () => {
    expect((await move('issue', '2026-03-03', 2)).statusCode).toBe(201); // tồn 15 tại 112.5? bình quân sau chốt: 2250/15 = 150
    const skip = await call('POST', '/api/v1/stock/period-close', { period: '2026-03' });
    expect(skip.statusCode).toBe(409);
    expect(skip.json().message ?? JSON.stringify(skip.json())).toMatch(/2026-02/);
    expect((await call('POST', '/api/v1/stock/period-close', { period: '2026-02' })).statusCode).toBe(201);
    const r = await call('POST', '/api/v1/stock/period-close', { period: '2026-03' });
    expect(r.statusCode).toBe(201);
    expect(r.json().totalDelta).toBe(0); // giá tạm đã bằng bình quân
    expect(await gl('156')).toBe(await stockValue());
    expect((await call('POST', '/api/v1/stock/period-close', { period: '2999-01' })).statusCode).toBe(409);
  });

  it('tenant dùng bình quân di động không chốt kỳ được', async () => {
    await app.close();
    await db.end();
    ({ db } = await freshDb()); // CSDL mới: mặc định moving_avg
    app = buildApp({ db, today: TODAY });
    const r = await call('POST', '/api/v1/stock/period-close', { period: '2026-04' });
    expect(r.statusCode).toBeGreaterThanOrEqual(400);
  });
});
