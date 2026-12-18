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

describe('event viewer API (0037)', () => {
  const get = (url: string, user = 'u-owner', tenant = 'anphu') => app.inject({ method: 'GET', url, headers: { 'x-tenant': tenant, 'x-user': user } });
  it('admin tenant xem được sự kiện của mình, lọc theo nhóm/mức, có tên người thực hiện, phân trang', async () => {
    await logger.flush();
    const r = await get('/api/v1/events?category=data&limit=1');
    expect(r.statusCode).toBe(200);
    const j = r.json() as { items: { category: string; actor_name: string; tenant_code: string }[]; next: string | null };
    expect(j.items[0]).toMatchObject({ category: 'data', tenant_code: 'anphu' });
    expect(j.items[0].actor_name).toBeTruthy();
    expect(j.next).not.toBeNull();
    expect((await get('/api/v1/events?level=bogus')).statusCode).toBe(400);
  });
  it('người không phải quản trị bị từ chối; tenant khác không thấy log của anphu', async () => {
    expect((await get('/api/v1/events', 'u-view')).statusCode).toBe(403);
    await logger.flush();
    const r = await get('/api/v1/events?limit=500', 'u-owner', 'minhlong');
    expect(r.statusCode).toBe(200);
    expect((r.json() as { items: { tenant_code: string }[] }).items.every((x) => x.tenant_code === 'minhlong')).toBe(true);
  });
  it('xuất CSV có BOM, tự thoát công thức, và việc xuất cũng được ghi lại', async () => {
    logger.log({ category: 'system', action: 'probe.formula', tenantId: (await db.query("SELECT id FROM tenant WHERE code='anphu'")).rows[0].id, target: '=HYPERLINK("x")' });
    await logger.flush();
    const r = await get('/api/v1/events/export.csv?q=probe.formula');
    expect(r.headers['content-type']).toContain('text/csv');
    expect(r.body.startsWith('\uFEFFat,')).toBe(true);
    expect(r.body).toContain(`"'=HYPERLINK`);
    await logger.flush();
    expect((await db.query("SELECT 1 FROM event_log WHERE category = 'view' AND action = 'export'")).rowCount).toBeGreaterThan(0);
  });
  it('tổng quan đếm theo nhóm và cảnh báo đăng nhập sai ≥ 5 lần', async () => {
    for (let i = 0; i < 5; i++) await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenant: 'anphu', login: 'ava', password: `sai-${i}-xxxxxxx` } });
    await logger.flush();
    const o = (await get('/api/v1/events/overview')).json() as { counts: Record<string, Record<string, number>>; alerts: { kind: string; subject: string; n: number }[] };
    expect(o.counts.data).toBeDefined();
    expect(o.alerts.find((a) => a.kind === 'failed_logins')).toMatchObject({ subject: 'ava' });
  });
  it('master: chỉ tenant nền tảng; không phải nền tảng thì 403', async () => {
    expect((await get('/api/v1/platform/events')).statusCode).toBe(403);
    process.env.ERP_PLATFORM_TENANT = 'anphu';
    try {
      const r = await get('/api/v1/platform/events?limit=500');
      expect(r.statusCode).toBe(200);
      const codes = new Set((r.json() as { items: { tenant_code: string }[] }).items.map((x) => x.tenant_code));
      expect(codes.has('anphu') && codes.has('minhlong')).toBe(true);
      const one = (await get('/api/v1/platform/events?tenant=minhlong&limit=500')).json() as { items: { tenant_code: string }[] };
      expect(one.items.every((x) => x.tenant_code === 'minhlong')).toBe(true);
      expect((await get('/api/v1/platform/events/overview')).statusCode).toBe(200);
    } finally {
      delete process.env.ERP_PLATFORM_TENANT;
    }
  });
  it('sự kiện từ giao diện: chỉ hành động cho phép, che dữ liệu, gắn người dùng', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/v1/events/client', headers: H, payload: { events: [{ action: 'ui.error', target: '/crm', message: 'boom', meta: { token: 'abc' } }, { action: 'data.delete_everything' }] } });
    expect(r.json()).toEqual({ accepted: 1 });
    await logger.flush();
    const e = (await db.query("SELECT * FROM event_log WHERE action = 'ui.error'")).rows[0];
    expect(e).toMatchObject({ category: 'ui', level: 'error' });
    expect(e.meta).toMatchObject({ message: 'boom', token: '[redacted]' });
  });
  it('sửa bản ghi CRM ghi giá trị trước và sau trong event_log', async () => {
    const c = await app.inject({ method: 'POST', url: '/api/v1/crm/contacts', headers: { ...H, 'idempotency-key': 'ev-test-contact1' }, payload: { name: 'Nguyễn Văn A', email: 'a@example.vn' } });
    expect(c.statusCode).toBe(201);
    const rec = c.json() as { id: string; version: number };
    const p = await app.inject({ method: 'PATCH', url: `/api/v1/crm/contacts/${rec.id}`, headers: H, payload: { version: rec.version, name: 'Nguyễn Văn B' } });
    expect(p.statusCode).toBe(200);
    await logger.flush();
    const e = (await db.query("SELECT meta FROM event_log WHERE action = 'patch.crm.contacts' ORDER BY id DESC LIMIT 1")).rows[0];
    expect(e.meta.changes[0]).toMatchObject({ action: 'contacts.updated', meta: { before: { name: 'Nguyễn Văn A' }, after: { name: 'Nguyễn Văn B' } } });
  });
});
