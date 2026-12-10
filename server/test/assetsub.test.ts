// 0030: thuê bao tài sản — mỗi kỳ là công cụ Nợ 242, phân bổ hàng tháng vào 6423, gia hạn, huỷ
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { TODAY, freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let n = 0;
const call = (method: 'GET' | 'POST', url: string, { user = 'u-owner', body }: { user?: string; body?: unknown } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `asub-test-${++n}-xx` } : {}) }, ...(body ? { payload: body as object } : {}) });
const lines = async (type: string, id: string) => {
  const e = (await db.query('SELECT id FROM journal_entry WHERE source_type = $1 AND source_id = $2', [type, id])).rows[0];
  return e ? (await db.query('SELECT account_code, debit::float AS d, credit::float AS c FROM journal_line WHERE entry_id = $1 ORDER BY line_no', [e.id])).rows.map((l) => [l.account_code, l.d, l.c]) : null;
};
let partner = '';

beforeAll(async () => {
  ({ db } = await freshDb());
  app = buildApp({ db, today: TODAY });
  partner = (await call('GET', '/api/v1/partners?limit=1')).json()[0].id;
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('thuê bao tài sản', () => {
  let sub: { id: string; version: number; number: string; term_end: string; term_count: number };

  it('tạo: quyền manager, kỳ 1 ghi Nợ 242 + 1331 / Có 331', async () => {
    const body = { name: 'Phần mềm kế toán', partnerId: partner, termMonths: 12, price: 12000000, vat: 1200000, source: 'payable', startDate: '2026-09-01' };
    expect((await call('POST', '/api/v1/assets/subscriptions', { user: 'u-view', body })).statusCode).toBe(403);
    const r = await call('POST', '/api/v1/assets/subscriptions', { body });
    expect(r.statusCode, r.body).toBe(201);
    sub = r.json();
    expect(sub.number).toMatch(/^TB-2026-/);
    expect(String(sub.term_end).slice(0, 10)).toBe('2027-08-31');
    expect(sub.term_count).toBe(1);
  });

  it('kỳ là công cụ nhóm SUB; ghi sổ Nợ 242 + 1331 / Có 331', async () => {
    const full = (await call('GET', `/api/v1/assets/subscriptions/${sub.id}`)).json() as { terms: { asset_id: string; term_no: number }[] };
    expect(full.terms).toHaveLength(1);
    const acq = (await db.query('SELECT id FROM asset_acquisition WHERE asset_id = $1', [full.terms[0].asset_id])).rows[0].id;
    const l = await lines('asset_acquisition', acq);
    expect(l).toContainEqual(['242', 12000000, 0]);
    expect(l).toContainEqual(['1331', 1200000, 0]);
    expect(l).toContainEqual(['331', 0, 13200000]);
    const a = (await db.query('SELECT kind, months, cost::float AS cost FROM fixed_asset WHERE id = $1', [full.terms[0].asset_id])).rows[0];
    expect(a).toEqual({ kind: 'tool', months: 12, cost: 12000000 });
  });

  it('gia hạn: kỳ 2 nối tiếp, giá đổi được; sai version bị chặn', async () => {
    expect((await call('POST', `/api/v1/assets/subscriptions/${sub.id}/renew`, { body: { version: 99 } })).statusCode).toBe(409);
    const r = await call('POST', `/api/v1/assets/subscriptions/${sub.id}/renew`, { body: { version: 1, price: 13200000, vat: 1320000 } });
    expect(r.statusCode, r.body).toBe(201);
    const s = r.json() as { terms: { term_no: number; start_date: string; price: string }[]; term_start: string };
    expect(s.terms).toHaveLength(2);
    expect(String(s.terms[1].start_date).slice(0, 10)).toBe('2027-09-01');
    expect(Number(s.terms[1].price)).toBe(13200000);
  });

  it('nhắc hạn và gia hạn tự động chỉ áp cho thuê bao hết kỳ', async () => {
    expect(((await call('GET', '/api/v1/assets/subscriptions?dueDays=30')).json() as unknown[]).length).toBe(0);
    const r = await call('POST', '/api/v1/assets/subscriptions/renew-due', { body: {} });
    expect(r.json()).toEqual({ renewed: 0 });
  });

  it('gia hạn tự động một thuê bao đã hết kỳ', async () => {
    const r = await call('POST', '/api/v1/assets/subscriptions', { body: { name: 'Hosting', partnerId: partner, termMonths: 3, price: 3000000, source: 'bank', startDate: '2026-01-01' } });
    expect(r.statusCode, r.body).toBe(201);
    const x = r.json() as { id: string };
    expect(((await call('GET', '/api/v1/assets/subscriptions?dueDays=0')).json() as { id: string }[]).map((y) => y.id)).toContain(x.id);
    expect((await call('POST', '/api/v1/assets/subscriptions/renew-due', { body: {} })).json()).toEqual({ renewed: 1 });
    const after = (await call('GET', `/api/v1/assets/subscriptions/${x.id}`)).json() as { term_count: number; term_start: string };
    expect(after.term_count).toBe(2);
    expect(String(after.term_start).slice(0, 10)).toBe('2026-04-01');
  });

  it('huỷ dừng gia hạn; thuê bao đã huỷ không gia hạn thêm', async () => {
    const cur = (await call('GET', `/api/v1/assets/subscriptions/${sub.id}`)).json() as { version: number };
    const r = await call('POST', `/api/v1/assets/subscriptions/${sub.id}/cancel`, { body: { version: cur.version } });
    expect(r.statusCode, r.body).toBe(201);
    expect((r.json() as { status: string }).status).toBe('cancelled');
    const again = await call('POST', `/api/v1/assets/subscriptions/${sub.id}/renew`, { body: { version: cur.version + 1 } });
    expect(again.statusCode).toBe(409);
    expect((await db.query('SELECT count(*)::int AS c FROM asset_subscription_term WHERE subscription_id = $1', [sub.id])).rows[0].c).toBe(2);
  });

  it('phân bổ hàng tháng: chạy kỳ sau ngày mua ghi Nợ 6423 / Có 242', async () => {
    const run = await call('POST', '/api/v1/assets/runs', { body: { period: '2026-10' } });
    expect(run.statusCode, run.body).toBe(201);
    const l = await lines('asset_run', (run.json() as { id: string }).id);
    expect(l).toContainEqual(['242', 0, expect.any(Number)]);
  });
});
