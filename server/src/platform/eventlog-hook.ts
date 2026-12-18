// Móc Fastify ghi event_log cho mọi yêu cầu API: phân loại, che dữ liệu, gộp lượt xem danh sách.
import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { EventLogger, LogEvent } from './eventlog';
import { redact } from './redact';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AUTH = /^\/api\/v1\/auth\/([a-z/-]+)$/;

interface Timed { startedAt?: number; reqId?: string; errInfo?: { name: string; message: string; stack: string } }

/** Phân loại một yêu cầu đã xong thành sự kiện; null = không ghi riêng (lượt xem danh sách được gộp ở nơi gọi) */
export function classify(method: string, path: string, status: number): { category: LogEvent['category']; action: string; module: string; list?: boolean } {
  const parts = path.replace(/^\/api\/v1\//, '').split('/').filter(Boolean);
  const module = parts[0] ?? '';
  const a = AUTH.exec(path);
  if (a) return { category: 'access', action: `auth.${a[1].replace(/\//g, '.')}`, module: 'auth' };
  if (method !== 'GET') return { category: 'data', action: `${method.toLowerCase()}.${parts.filter((x) => !UUID.test(x)).join('.')}`, module };
  const last = parts[parts.length - 1] ?? '';
  if (/export|print|csv|download|pdf/i.test(path)) return { category: 'view', action: 'export', module };
  if (UUID.test(last)) return { category: 'view', action: 'open', module };
  return { category: 'view', action: 'list', module, list: true };
}

export function registerEventLog(app: FastifyInstance, log: EventLogger) {
  const lists = new Map<string, { n: number; ev: LogEvent }>();
  const flushLists = () => {
    for (const { n, ev } of lists.values()) log.log({ ...ev, meta: { ...ev.meta, count: n } });
    lists.clear();
  };
  const timer = setInterval(flushLists, 60_000);
  timer.unref();
  app.addHook('onClose', async () => {
    clearInterval(timer);
    flushLists();
    await log.close();
  });
  app.addHook('onRequest', async (req, reply) => {
    const t = req as FastifyRequest & Timed;
    t.startedAt = Date.now();
    const h = req.headers['x-request-id'];
    t.reqId = typeof h === 'string' && /^[\w.-]{8,80}$/.test(h) ? h : randomUUID();
    reply.header('x-request-id', t.reqId);
  });
  app.addHook('onResponse', async (req, reply) => {
    const t = req as FastifyRequest & Timed;
    const path = req.url.split('?')[0];
    if (req.method === 'OPTIONS' || !path.startsWith('/api/v1/') || path === '/api/v1/health') return;
    const status = reply.statusCode;
    const c = classify(req.method, path, status);
    const ctx = req.ctx as { tenantId?: string; userId?: string } | null;
    const body = (req.body ?? undefined) as Record<string, unknown> | undefined;
    const base: LogEvent = {
      tenantId: ctx?.tenantId ?? null, actor: ctx?.userId ?? null, category: c.category, module: c.module, action: c.action,
      target: req.routeOptions?.url ?? path, status, durationMs: Date.now() - (t.startedAt ?? Date.now()), requestId: t.reqId,
      ip: req.ip, userAgent: String(req.headers['user-agent'] ?? ''),
      level: status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info', meta: {},
    };
    if (c.category === 'access') {
      // chỉ tổ chức và tên đăng nhập; mật khẩu không bao giờ vào nhật ký
      base.meta = { method: req.method, path, tenant: body?.tenant, login: body?.login, ok: status < 400 };
    } else if (c.category === 'data') {
      base.meta = { method: req.method, path, id: path.split('/').find((x) => UUID.test(x)), body: body ? redact(body) : undefined, changes: ctx && (ctx as { changes?: unknown[] }).changes?.length ? redact((ctx as { changes?: unknown[] }).changes) : undefined };
    } else if (c.list) {
      base.level = status >= 400 ? base.level : 'debug';
      if (status < 400) {
        const key = `${base.tenantId}|${base.actor}|${base.target}`;
        const cur = lists.get(key);
        if (cur) cur.n++; else lists.set(key, { n: 1, ev: { ...base, durationMs: undefined, requestId: undefined, meta: { path } } });
        return;
      }
      base.meta = { path, query: redact(req.query) };
    } else {
      base.meta = { path, query: redact(req.query) };
    }
    log.log(base);
    // lỗi máy chủ: thêm một sự kiện lỗi có chi tiết, cùng request_id
    if (status >= 500) log.log({ ...base, category: 'error', action: 'api.error', meta: { method: req.method, path, error: t.errInfo } });
  });
}
