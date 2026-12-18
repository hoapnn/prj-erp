// Ghi nhật ký sự kiện: gom lô trong bộ nhớ, ghi vào event_log (DB) và file JSON thô (ERP_LOG_DIR). Ghi nhật ký không bao giờ làm hỏng yêu cầu.
import { appendFile, mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { Db } from '../db';
import { redact } from './redact';

export type EventCategory = 'data' | 'access' | 'view' | 'error' | 'system' | 'ui';
export interface LogEvent {
  at?: string;
  tenantId?: string | null;
  actor?: string | null;
  category: EventCategory;
  level?: 'debug' | 'info' | 'warn' | 'error';
  module?: string;
  action: string;
  target?: string;
  status?: number;
  durationMs?: number;
  requestId?: string;
  ip?: string;
  userAgent?: string;
  meta?: Record<string, unknown>;
}

export interface EventLogger {
  log(e: LogEvent): void;
  /** Ghi ngay các sự kiện đang chờ (gọi khi tắt máy chủ và trong test) */
  flush(): Promise<void>;
  close(): Promise<void>;
}

export function createEventLogger(db: Db, { dir = process.env.ERP_LOG_DIR, intervalMs = 1000, keepFileDays = 400 }: { dir?: string; intervalMs?: number; keepFileDays?: number } = {}): EventLogger {
  let queue: LogEvent[] = [];
  let flushing: Promise<void> = Promise.resolve();
  const sink = async (batch: LogEvent[]) => {
    try {
      const c = await db.connect();
      try {
        await c.query('BEGIN');
        await c.query('SET LOCAL ROLE erp_app');
        await c.query('SELECT log_events($1::jsonb)', [JSON.stringify(batch)]);
        await c.query('COMMIT');
      } catch (e) {
        await c.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    } catch (e) {
      console.error('eventlog.db', (e as Error).message);
    }
    if (dir) {
      try {
        await mkdir(dir, { recursive: true });
        const day = new Date().toISOString().slice(0, 10);
        await appendFile(join(dir, `events-${day}.jsonl`), batch.map((e) => JSON.stringify(e)).join('\n') + '\n');
      } catch (e) {
        console.error('eventlog.file', (e as Error).message);
      }
    }
  };
  const flush = () => {
    if (!queue.length) return flushing;
    const batch = queue;
    queue = [];
    flushing = flushing.then(() => sink(batch));
    return flushing;
  };
  const timer = setInterval(() => void flush(), intervalMs);
  timer.unref();
  // xoá file thô quá hạn (mỗi lần mở logger)
  if (dir) {
    void readdir(dir).then((names) => {
      const cut = new Date(Date.now() - keepFileDays * 864e5).toISOString().slice(0, 10);
      return Promise.all(names.filter((n) => /^events-\d{4}-\d{2}-\d{2}\.jsonl$/.test(n) && n.slice(7, 17) < cut).map((n) => rm(join(dir, n))));
    }).catch(() => {});
  }
  return {
    log(e) {
      queue.push({ ...e, at: e.at ?? new Date().toISOString(), meta: e.meta ? (redact(e.meta) as Record<string, unknown>) : {} });
      if (queue.length >= 200) void flush();
    },
    flush,
    async close() {
      clearInterval(timer);
      await flush();
    },
  };
}
