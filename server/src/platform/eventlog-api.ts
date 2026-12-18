// API xem nhật ký sự kiện: admin tenant (chỉ tenant mình) và master (toàn nền tảng, chỉ tenant nền tảng + quản trị viên).
import { AppError } from '../errors';
import type { Ctx, Db } from '../db';
import { inTenant } from '../db';
import { need } from './core';

export interface EventQuery {
  category?: string; level?: string; actor?: string; module?: string; q?: string; request?: string;
  from?: string; to?: string; before?: string; limit?: string; tenant?: string;
}
const CATS = new Set(['data', 'access', 'view', 'error', 'system', 'ui']);
const LEVELS = new Set(['debug', 'info', 'warn', 'error']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const empty = (v?: string) => (v && v.trim() ? v.trim() : null);

function args(q: EventQuery, tenantId: string | null, limit: number) {
  const category = empty(q.category), level = empty(q.level), actor = empty(q.actor);
  if (category && !CATS.has(category)) throw new AppError('invalid', 'Nhóm sự kiện không hợp lệ');
  if (level && !LEVELS.has(level)) throw new AppError('invalid', 'Mức độ không hợp lệ');
  if (actor && !UUID.test(actor)) throw new AppError('invalid', 'Người dùng không hợp lệ');
  for (const k of ['from', 'to'] as const) if (q[k] && Number.isNaN(Date.parse(q[k]!))) throw new AppError('invalid', `Thời gian "${k}" không hợp lệ`);
  const before = empty(q.before);
  if (before && !/^\d{1,18}$/.test(before)) throw new AppError('invalid', 'Con trỏ không hợp lệ');
  return [tenantId, category, level, actor, empty(q.module), empty(q.q)?.slice(0, 100) ?? null, empty(q.request), empty(q.from), empty(q.to), before, limit];
}
const SQL = 'SELECT * FROM query_events($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)';

/** Admin tenant: đọc qua inTenant (hàm tự khoá về tenant của phiên) */
export async function listEvents(db: Db, ctx: Ctx, q: EventQuery) {
  need(ctx, 'admin', 'admin');
  const limit = Math.min(Number(q.limit) || 100, 500);
  const rows = await inTenant(db, ctx, async (tx) => (await tx.query(SQL, args(q, ctx.tenantId, limit + 1))).rows);
  return { items: rows.slice(0, limit), next: rows.length > limit ? String(rows[limit - 1].id) : null };
}
export async function exportEvents(db: Db, ctx: Ctx, q: EventQuery) {
  need(ctx, 'admin', 'admin');
  return csv(await inTenant(db, ctx, async (tx) => (await tx.query(SQL, args(q, ctx.tenantId, 10000))).rows));
}
export async function overview(db: Db, ctx: Ctx) {
  need(ctx, 'admin', 'admin');
  return shape(await inTenant(db, ctx, async (tx) => (await tx.query('SELECT * FROM event_overview($1, 24)', [ctx.tenantId])).rows));
}

/** Master: phải thuộc tenant nền tảng (ERP_PLATFORM_TENANT, mặc định 'vvs') và là quản trị viên; đọc dưới vai trò erp_relay */
async function platform<T>(db: Db, ctx: Ctx, fn: (c: import('pg').PoolClient) => Promise<T>): Promise<T> {
  need(ctx, 'admin', 'admin');
  const code = process.env.ERP_PLATFORM_TENANT || 'vvs';
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    // tenant có RLS riêng (tenant_self): tra mã tenant của phiên bằng vai trò ứng dụng, rồi mới chuyển sang erp_relay
    await c.query('SET LOCAL ROLE erp_app');
    await c.query("SELECT set_config('app.tenant_id', $1, true)", [ctx.tenantId]);
    const own = (await c.query('SELECT code FROM tenant WHERE id = $1', [ctx.tenantId])).rows[0]?.code;
    if (own !== code) throw new AppError('forbidden', 'Chỉ nhân viên nền tảng được xem nhật ký toàn hệ thống');
    await c.query("SELECT set_config('app.tenant_id', '', true)");
    await c.query('RESET ROLE');
    await c.query('SET LOCAL ROLE erp_relay');
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
async function tenantByCode(c: import('pg').PoolClient, code?: string) {
  if (!code) return null;
  const r = (await c.query('SELECT id FROM tenant_code_id($1)', [code])).rows[0];
  return r?.id ?? '00000000-0000-0000-0000-000000000000';
}
export async function platformEvents(db: Db, ctx: Ctx, q: EventQuery) {
  const limit = Math.min(Number(q.limit) || 100, 500);
  return platform(db, ctx, async (c) => {
    const rows = (await c.query(SQL, args(q, await tenantByCode(c, q.tenant), limit + 1))).rows;
    return { items: rows.slice(0, limit), next: rows.length > limit ? String(rows[limit - 1].id) : null };
  });
}
export const platformExport = (db: Db, ctx: Ctx, q: EventQuery) => platform(db, ctx, async (c) => csv((await c.query(SQL, args(q, await tenantByCode(c, q.tenant), 10000))).rows));
export const platformOverview = (db: Db, ctx: Ctx) => platform(db, ctx, async (c) => shape((await c.query('SELECT * FROM event_overview(NULL, 24)')).rows));

function shape(rows: { kind: string; subject: string; tenant_code: string | null; n: string | number; first_at: string; last_at: string }[]) {
  const counts: Record<string, Record<string, number>> = {};
  const alerts: unknown[] = [];
  for (const r of rows) {
    if (r.kind.startsWith('count:')) (counts[r.kind.slice(6)] ??= {})[r.subject] = Number(r.n);
    else alerts.push({ kind: r.kind.slice(6), subject: r.subject, tenant: r.tenant_code, n: Number(r.n), firstAt: r.first_at, lastAt: r.last_at });
  }
  return { hours: 24, counts, alerts };
}
const COLS = ['at', 'tenant_code', 'actor_name', 'category', 'level', 'module', 'action', 'target', 'status', 'duration_ms', 'request_id', 'ip', 'meta'];
function csv(rows: Record<string, unknown>[]) {
  const cell = (v: unknown) => {
    let s = v == null ? '' : v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // chống chèn công thức khi mở bằng Excel
    return `"${s.replace(/"/g, '""')}"`;
  };
  return '\uFEFF' + [COLS.join(','), ...rows.map((r) => COLS.map((k) => cell(r[k])).join(','))].join('\r\n');
}
