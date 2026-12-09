// 0019: tài sản cố định và công cụ — đăng ký, chạy khấu hao tuần tự, bút toán, thanh lý
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { TODAY, freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let n = 0;
const call = (method: 'GET' | 'POST', url: string, { user = 'u-owner', body }: { user?: string; body?: unknown } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `as-test-${++n}` } : {}) }, ...(body ? { payload: body as object } : {}) });
const gl = async (code: string) => Number((await db.query('SELECT coalesce(sum(debit - credit), 0) AS b FROM journal_line WHERE account_code = $1', [code])).rows[0].b);
const entryLines = async (type: string, id: string) => {
  const e = (await db.query('SELECT id FROM journal_entry WHERE source_type = $1 AND source_id = $2', [type, id])).rows[0];
  return e ? (await db.query('SELECT account_code, debit::float AS d, credit::float AS c FROM journal_line WHERE entry_id = $1 ORDER BY line_no', [e.id])).rows.map((l) => [l.account_code, l.d, l.c]) : null;
};

let fixedCat: string;
let toolCat: string;
let laptop: { id: string; version: number };
let tool: { id: string };

beforeAll(async () => {
  ({ db } = await freshDb());
  app = buildApp({ db, today: TODAY });
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('đăng ký tài sản', () => {
  it('nhóm TSCĐ cần tài khoản nguyên giá hợp lệ; nhóm công cụ dùng 242', async () => {
    expect((await call('POST', '/api/v1/assets/categories', { body: { code: 'TB', name: 'Thiết bị', kind: 'fixed', defaultMonths: 36 } })).statusCode).toBe(400);
    expect((await call('POST', '/api/v1/assets/categories', { body: { code: 'TB', name: 'Thiết bị', kind: 'fixed', assetAccount: '156', defaultMonths: 36 } })).statusCode).toBe(400);
    const c = await call('POST', '/api/v1/assets/categories', { body: { code: 'TB', name: 'Thiết bị văn phòng', kind: 'fixed', assetAccount: '211', defaultMonths: 36 } });
    expect(c.statusCode).toBe(201);
    fixedCat = c.json().id;
    const t = await call('POST', '/api/v1/assets/categories', { body: { code: 'CC', name: 'Công cụ dụng cụ', kind: 'tool', defaultMonths: 12 } });
    expect(t.json().asset_account).toBe('242');
    toolCat = t.json().id;
  });

  it('đăng ký laptop (36 tháng) và công cụ (12 tháng): khấu hao bắt đầu từ tháng sau ngày mua', async () => {
    const a = await call('POST', '/api/v1/assets/items', { body: { code: 'TS-001', name: 'Laptop Dell', categoryId: fixedCat, cost: 36000000, residual: 0, acquiredOn: '2026-01-15' } });
    expect(a.statusCode).toBe(201);
    laptop = a.json();
    expect(a.json()).toMatchObject({ start_period: '2026-02', months: 36, status: 'active', accumulated: 0, nbv: 36000000 });
    const t = await call('POST', '/api/v1/assets/items', { body: { code: 'CC-001', name: 'Bộ dụng cụ lắp đặt', categoryId: toolCat, cost: 12000000, acquiredOn: '2026-01-20', startPeriod: '2026-02' } });
    tool = t.json();
    expect((await call('POST', '/api/v1/assets/items', { body: { code: 'TS-001', name: 'Trùng mã', categoryId: fixedCat, cost: 1000, acquiredOn: '2026-01-15' } })).statusCode).toBe(409);
    expect((await call('POST', '/api/v1/assets/items', { user: 'u-view', body: { code: 'X', name: 'X', categoryId: fixedCat, cost: 1000, acquiredOn: '2026-01-15' } })).statusCode).toBe(403);
  });
});

describe('chạy khấu hao', () => {
  it('kỳ chưa kết thúc bị chặn; chạy 2026-02: Nợ 6424 + 6423 / Có 2141 + 242', async () => {
    expect((await call('POST', '/api/v1/assets/runs', { body: { period: '2026-11' } })).statusCode).toBe(409);
    const r = await call('POST', '/api/v1/assets/runs', { body: { period: '2026-02' } });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toMatchObject({ period: '2026-02', total: 2000000, assets: 2 });
    expect(await entryLines('asset_run', r.json().id)).toEqual([['6423', 1000000, 0], ['6424', 1000000, 0], ['242', 0, 1000000], ['2141', 0, 1000000]]);
  });

  it('chạy tuần tự, mỗi tháng một lần', async () => {
    expect((await call('POST', '/api/v1/assets/runs', { body: { period: '2026-02' } })).statusCode).toBe(409);
    expect((await call('POST', '/api/v1/assets/runs', { body: { period: '2026-04' } })).statusCode).toBe(409); // thiếu tháng 3
    expect((await call('POST', '/api/v1/assets/runs', { body: { period: '2026-03' } })).statusCode).toBe(201);
    const a = (await call('GET', `/api/v1/assets/items/${laptop.id}`)).json();
    expect(a).toMatchObject({ accumulated: 2000000, nbv: 34000000 });
    expect(a.history).toHaveLength(2);
    expect(await gl('2141')).toBe(-2000000);
  });

  it('tài sản mới không được bắt đầu khấu hao trong các kỳ đã chạy', async () => {
    const r = await call('POST', '/api/v1/assets/items', { body: { code: 'TS-002', name: 'Máy in', categoryId: fixedCat, cost: 6000000, acquiredOn: '2026-01-10', startPeriod: '2026-02' } });
    expect(r.statusCode).toBe(409);
    const ok = await call('POST', '/api/v1/assets/items', { body: { code: 'TS-002', name: 'Máy in', categoryId: fixedCat, cost: 6000000, acquiredOn: '2026-03-10' } });
    expect(ok.statusCode).toBe(201);
    expect(ok.json().start_period).toBe('2026-04');
  });
});

describe('thanh lý', () => {
  it('bán laptop sau 2 kỳ khấu hao: hao mòn + 811 / nguyên giá; thu tiền 131 / 711; lãi tính đúng', async () => {
    const r = await call('POST', `/api/v1/assets/items/${laptop.id}/dispose`, { body: { method: 'sale', date: '2026-04-05', proceeds: 30000000, costs: 500000, version: laptop.version } });
    expect(r.statusCode).toBe(201);
    const a = r.json();
    expect(a.status).toBe('disposed');
    expect(a.disposal).toMatchObject({ accumulated: 2000000, nbv: 34000000, proceeds: 30000000, costs: 500000, gain: 30000000 - 500000 - 34000000 });
    expect(await entryLines('asset_disposal', a.disposal.id)).toEqual([
      ['2141', 2000000, 0], ['811', 34000000, 0], ['211', 0, 36000000], ['131', 30000000, 0], ['711', 0, 30000000], ['811', 500000, 0], ['331', 0, 500000],
    ]);
    expect(await gl('211')).toBe(-36000000); // nguyên giá ra khỏi sổ (nghiệp vụ mua tài sản ghi Nợ 211 ở chứng từ mua, ngoài lát này)
    expect(await gl('2141')).toBe(0);
  });

  it('thanh lý rồi không khấu hao nữa, không thanh lý lần hai, không đổi nguyên giá', async () => {
    const r = await call('POST', '/api/v1/assets/runs', { body: { period: '2026-04' } });
    expect(r.json().assets).toBe(2); // công cụ và máy in; laptop đã thanh lý
    expect((await call('POST', `/api/v1/assets/items/${laptop.id}/dispose`, { body: { method: 'scrap', version: laptop.version + 1 } })).statusCode).toBe(409);
    await expect(db.query('UPDATE fixed_asset SET cost = cost + 1, version = version + 1 WHERE id = $1', [tool.id])).rejects.toThrow(/nguyên giá/);
    await expect(db.query('DELETE FROM fixed_asset')).rejects.toThrow();
    await expect(db.query('DELETE FROM asset_run')).rejects.toThrow();
  });

  it('công cụ: thanh lý ghi phần chưa phân bổ Nợ 811 / Có 242', async () => {
    const t = (await call('GET', `/api/v1/assets/items/${tool.id}`)).json();
    expect(t.accumulated).toBe(3000000);
    const r = await call('POST', `/api/v1/assets/items/${tool.id}/dispose`, { body: { method: 'write_off', date: '2026-05-02', version: t.version } });
    expect(await entryLines('asset_disposal', r.json().disposal.id)).toEqual([['811', 9000000, 0], ['242', 0, 9000000]]);
    expect(await gl('242')).toBe(-12000000); // 3 kỳ phân bổ 3.000.000 + thanh lý 9.000.000 = toàn bộ giá trị công cụ
  });
});
