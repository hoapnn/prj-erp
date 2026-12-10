// 0024: mua tài sản lên sổ cái (Nợ 211 / Có 331, 112) và hao mòn luỹ kế đầu kỳ
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { TODAY, freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let n = 0;
const call = (method: 'GET' | 'POST', url: string, { user = 'u-owner', body }: { user?: string; body?: unknown } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `aled-test-${++n}-xx` } : {}) }, ...(body ? { payload: body as object } : {}) });
const entry = async (type: string, id: string) => {
  const e = (await db.query('SELECT id FROM journal_entry WHERE source_type = $1 AND source_id = $2', [type, id])).rows[0];
  return e ? (await db.query('SELECT account_code, debit::float AS d, credit::float AS c FROM journal_line WHERE entry_id = $1 ORDER BY line_no', [e.id])).rows.map((l) => [l.account_code, l.d, l.c]) : null;
};
let cat = '';
let offset = '';
let partner = '';

beforeAll(async () => {
  ({ db } = await freshDb());
  app = buildApp({ db, today: TODAY });
  cat = (await call('POST', '/api/v1/assets/categories', { body: { code: 'TB', name: 'Thiết bị', kind: 'fixed', assetAccount: '211', defaultMonths: 36 } })).json().id;
  const accts = (await call('GET', '/api/v1/finance/accounts')).json().accounts as { code: string; leaf: boolean; active: boolean }[];
  offset = accts.find((a) => a.code.startsWith('411') && a.leaf && a.active)!.code;
  partner = (await call('GET', '/api/v1/partners?limit=1')).json()[0].id;
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('mua tài sản', () => {
  it('mua chịu: Nợ 211 + 1331 / Có 331; chỉ một lần; thiếu nhà cung cấp bị từ chối', async () => {
    const a = (await call('POST', '/api/v1/assets/items', { body: { code: 'TS-A', name: 'Máy chủ', categoryId: cat, cost: 36000000, acquiredOn: '2026-11-01' } })).json();
    expect(a.posting).toBe('none');
    expect((await call('POST', `/api/v1/assets/items/${a.id}/acquire`, { body: { source: 'payable', version: a.version } })).statusCode).toBe(400);
    expect((await call('POST', `/api/v1/assets/items/${a.id}/acquire`, { user: 'u-view', body: { source: 'bank', version: a.version } })).statusCode).toBe(403);
    const r = await call('POST', `/api/v1/assets/items/${a.id}/acquire`, { body: { source: 'payable', partnerId: partner, vat: 3600000, version: a.version } });
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json()).toMatchObject({ posting: 'acquired', acquisition: { source: 'payable' } });
    const acq = (await db.query('SELECT id FROM asset_acquisition WHERE asset_id = $1', [a.id])).rows[0].id;
    expect(await entry('asset_acquisition', acq)).toEqual([['211', 36000000, 0], ['1331', 3600000, 0], ['331', 0, 39600000]]);
    expect((await call('POST', `/api/v1/assets/items/${a.id}/acquire`, { body: { source: 'bank', version: r.json().version } })).statusCode).toBe(409);
    await expect(db.query('DELETE FROM asset_acquisition')).rejects.toBeTruthy();
  });

  it('mua bằng tiền gửi: Nợ 211 / Có 112', async () => {
    const a = (await call('POST', '/api/v1/assets/items', { body: { code: 'TS-B', name: 'Máy in', categoryId: cat, cost: 5000000, acquiredOn: '2026-11-02' } })).json();
    const r = await call('POST', `/api/v1/assets/items/${a.id}/acquire`, { body: { source: 'bank', version: a.version } });
    expect(r.statusCode, r.body).toBe(201);
    const acq = (await db.query('SELECT id FROM asset_acquisition WHERE asset_id = $1', [a.id])).rows[0].id;
    expect(await entry('asset_acquisition', acq)).toEqual([['211', 5000000, 0], ['112', 0, 5000000]]);
  });
});

describe('hao mòn đầu kỳ', () => {
  let id = '';
  it('đăng ký có số dư đầu kỳ: Nợ 211 / Có 2141 + vốn đầu kỳ; không ghi nhận mua lại', async () => {
    const bad = await call('POST', '/api/v1/assets/items', { body: { code: 'TS-X', name: 'X', categoryId: cat, cost: 1000000, acquiredOn: '2025-01-01', startPeriod: '2026-02', months: 12, opening: { accumulated: 1000000, date: '2026-01-31', offsetAccount: offset } } });
    expect(bad.statusCode).toBe(400);
    const r = await call('POST', '/api/v1/assets/items', { body: { code: 'TS-O', name: 'Xe tải', categoryId: cat, cost: 36000000, acquiredOn: '2025-01-01', startPeriod: '2026-02', months: 24, opening: { accumulated: 12000000, date: '2026-01-31', offsetAccount: offset } } });
    expect(r.statusCode, r.body).toBe(201);
    id = r.json().id;
    expect(r.json()).toMatchObject({ posting: 'opening', accumulated: 12000000, nbv: 24000000 });
    expect(await entry('asset_opening', id)).toEqual([['211', 36000000, 0], ['2141', 0, 12000000], [offset, 0, 24000000]]);
    expect((await call('POST', `/api/v1/assets/items/${id}/acquire`, { body: { source: 'bank', version: r.json().version } })).statusCode).toBe(409);
  });

  it('khấu hao chạy trên giá trị còn lại; thanh lý dùng hao mòn gồm cả đầu kỳ', async () => {
    const run = await call('POST', '/api/v1/assets/runs', { body: { period: '2026-02' } });
    expect(run.statusCode, run.body).toBe(201);
    expect(run.json().total).toBe(1000000); // 24.000.000 / 24 tháng, không phải 36.000.000 / 24
    const a = (await call('GET', `/api/v1/assets/items/${id}`)).json();
    expect(a).toMatchObject({ accumulated: 13000000, nbv: 23000000 });
    const d = await call('POST', `/api/v1/assets/items/${id}/dispose`, { body: { method: 'scrap', date: '2026-03-10', version: a.version } });
    expect(d.statusCode, d.body).toBe(201);
    const did = (await db.query('SELECT id FROM asset_disposal WHERE asset_id = $1', [id])).rows[0].id;
    expect(await entry('asset_disposal', did)).toEqual([['2141', 13000000, 0], ['811', 23000000, 0], ['211', 0, 36000000]]);
  });
});
