// Nhật ký sự kiện (0036) với PostgreSQL thật: ghi theo yêu cầu, che mật khẩu, đăng nhập sai gán đúng tenant, RLS, lưu trữ phân vùng cũ.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { dailyMaintenance } from '../src/platform/maintenance';
import { createEventLogger } from '../src/platform/eventlog';
import { TODAY, freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let logger: ReturnType<typeof createEventLogger>;
const H = { 'x-tenant': 'anphu', 'x-user': 'u-owner' };
const rows = async (sql: string, p: unknown[] = []) => {
  await logger.flush();
  return (await db.query(sql, p)).rows;
};

beforeAll(async () => {
  ({ db } = await freshDb());
  logger = createEventLogger(db, { dir: undefined, intervalMs: 60_000 });
  app = buildApp({ db, today: TODAY, eventLog: logger });
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('event_log (0036)', () => {
  it('ghi yêu cầu đọc/ghi với request_id, thời gian xử lý, người dùng; không ghi health', async () => {
    await app.inject({ method: 'GET', url: '/api/v1/health' });
    const r = await app.inject({ method: 'GET', url: '/api/v1/products', headers: H });
    const rid = String(r.headers['x-request-id']);
    expect(rid).toHaveLength(36);
    await app.inject({ method: 'POST', url: '/api/v1/products', headers: { ...H, 'idempotency-key': 'ev-test-0001' }, payload: { code: 'EV-1', name: 'Hàng thử', unitPrice: 1000 } });
    const d = await rows("SELECT * FROM event_log WHERE category = 'data' AND target LIKE '%products%'");
    expect(d[0]).toMatchObject({ action: 'post.products', status: 201, level: 'info' });
    expect(d[0].actor).not.toBeNull();
    expect(d[0].duration_ms).toBeGreaterThanOrEqual(0);
    expect(await rows("SELECT 1 FROM event_log WHERE target LIKE '%health%'")).toHaveLength(0);
  });

  it('đăng nhập sai ghi access/warn, gán đúng tenant, tuyệt đối không có mật khẩu', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenant: 'anphu', login: 'ava', password: 'Sai-mat-khau-123' } });
    expect(r.statusCode).toBeGreaterThanOrEqual(400);
    const e = await rows("SELECT e.*, t.code FROM event_log e JOIN tenant t ON t.id = e.tenant_id WHERE action = 'auth.login'");
    expect(e[0]).toMatchObject({ category: 'access', level: 'warn', code: 'anphu' });
    expect(e[0].meta).toMatchObject({ login: 'ava', ok: false });
    expect(JSON.stringify(await rows('SELECT * FROM event_log'))).not.toContain('Sai-mat-khau-123');
  });

  it('lỗi 4xx ghi warn; thân yêu cầu thay đổi được che', async () => {
    await app.inject({ method: 'POST', url: '/api/v1/products', headers: { ...H, 'idempotency-key': 'ev-test-0002' }, payload: { code: '', salary: 99 } });
    const e = await rows("SELECT * FROM event_log WHERE level = 'warn' AND category = 'data' ORDER BY id DESC LIMIT 1");
    expect(e[0].status).toBe(400);
    expect(e[0].meta.body.salary).toBe('***');
  });

  it('RLS: tenant chỉ đọc được sự kiện của mình; erp_relay đọc được toàn nền tảng', async () => {
    await logger.flush();
    const other = (await db.query("SELECT id FROM tenant WHERE code = 'minhlong'")).rows[0].id;
    logger.log({ category: 'system', action: 'probe', tenantId: other });
    await logger.flush();
    const c = await db.connect();
    try {
      await c.query('BEGIN');
      await c.query('SET LOCAL ROLE erp_app');
      await c.query("SELECT set_config('app.tenant_id', $1, true)", [other]);
      const mine = (await c.query('SELECT action FROM event_log')).rows;
      expect(mine.map((x) => x.action)).toEqual(['probe']);
      await expect(c.query("INSERT INTO event_log (category, action) VALUES ('system', 'forged')")).rejects.toThrow();
      await c.query('ROLLBACK');
      await c.query('BEGIN');
      await c.query('SET LOCAL ROLE erp_relay');
      expect(Number((await c.query('SELECT count(*) FROM event_log')).rows[0].count)).toBeGreaterThan(3);
      await c.query('ROLLBACK');
    } finally {
      c.release();
    }
  });

  it('bảo trì tạo phân vùng và lưu trữ phân vùng cũ hơn 12 tháng ra ngoài event_log', async () => {
    await db.query("SELECT ensure_month_partitions('event_log', (now() - interval '14 months')::date, 0)");
    const old = (await db.query("SELECT to_char(date_trunc('month', now() - interval '14 months'), 'YYYYMM') AS m")).rows[0].m;
    await db.query(`INSERT INTO event_log (at, category, action) VALUES (now() - interval '14 months', 'system', 'old')`);
    const r = await dailyMaintenance(db);
    expect(r.archivedEventLog).toBeGreaterThanOrEqual(1);
    expect((await db.query('SELECT count(*)::int AS n FROM event_log_default')).rows[0].n).toBeGreaterThanOrEqual(0);
    expect((await db.query("SELECT count(*)::int AS n FROM event_log WHERE action = 'old'")).rows[0].n).toBe(0);
    expect((await db.query(`SELECT count(*)::int AS n FROM event_log_arch_${old} WHERE action = 'old'`)).rows[0].n).toBe(1);
  });
});
