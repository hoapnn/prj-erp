// Relay outbox → consumer. Khoá FOR NO KEY UPDATE để consumer (giao dịch khác) vẫn ghi processed_event có khoá ngoại tới sự kiện.
// Relay outbox → consumer. Mỗi consumer ghi processed_event trong cùng giao dịch với việc nó làm, nên chạy lại không làm hai lần.
// Đây là bản tối giản chạy trong tiến trình; khi lên máy chủ, relay đẩy sang hàng đợi pg-boss của từng consumer (DB Plan v2, mục 1.5).
import { type Ctx, type Db, type Tx, inTenant, todayVN } from '../db';

export interface OutboxEvent {
  id: number;
  tenant_id: string;
  type: string;
  payload: Record<string, unknown>;
  actor: string | null;
}
export interface Consumer {
  name: string;
  on: string[];
  handle: (tx: Tx, ctx: Ctx, e: OutboxEvent) => Promise<void>;
}

/** Ngữ cảnh hệ thống cho consumer: chạy dưới RLS của tenant phát sự kiện, quyền admin mọi module */
const systemCtx = (e: OutboxEvent, today: string): Ctx => ({ tenantId: e.tenant_id, userId: e.actor || '00000000-0000-0000-0000-000000000000', access: new Proxy({}, { get: () => 'admin' }) as Ctx['access'], today });

/** Số lần thử tối đa của một sự kiện; quá thì chuyển hàng chết (dead_at), chờ người xem (0011, Report P1) */
export const MAX_ATTEMPTS = 10;

/** Xử lý các sự kiện chưa phát; trả về số sự kiện đã phát. Consumer lỗi thì sự kiện ở lại để lần sau thử lại (tối đa MAX_ATTEMPTS). */
export async function drainOutbox(db: Db, consumers: Consumer[], { batch = 100, today = todayVN() } = {}): Promise<{ published: number; failed: { event: number; consumer: string; error: string }[] }> {
  const c = await db.connect();
  const failed: { event: number; consumer: string; error: string }[] = [];
  let published = 0;
  try {
    await c.query('BEGIN');
    // vai trò erp_relay: thấy sự kiện mọi tenant, chỉ được đặt published_at (migrations/0005_lockdown.sql)
    await c.query('SET LOCAL ROLE erp_relay');
    const events: OutboxEvent[] = (await c.query('SELECT id, tenant_id, type, payload, actor FROM event_outbox WHERE published_at IS NULL AND dead_at IS NULL ORDER BY id LIMIT $1 FOR NO KEY UPDATE SKIP LOCKED', [batch])).rows;
    for (const e of events) {
      let ok = true;
      for (const k of consumers.filter((x) => x.on.includes(e.type))) {
        const ctx = systemCtx(e, today);
        try {
          await inTenant(db, ctx, async (tx) => {
            const fresh = await tx.query('INSERT INTO processed_event (tenant_id, consumer, event_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING event_id', [e.tenant_id, k.name, e.id]);
            if (fresh.rowCount) await k.handle(tx, ctx, e);
          });
        } catch (err) {
          ok = false;
          failed.push({ event: e.id, consumer: k.name, error: (err as Error).message });
        }
      }
      if (ok) {
        await c.query('UPDATE event_outbox SET published_at = now() WHERE id = $1', [e.id]);
        published += 1;
      } else {
        const err = failed.filter((f) => f.event === e.id).map((f) => `${f.consumer}: ${f.error}`).join('; ');
        await c.query('UPDATE event_outbox SET attempts = attempts + 1, last_error = $2, dead_at = CASE WHEN attempts + 1 >= $3 THEN now() END WHERE id = $1', [e.id, err.slice(0, 2000), MAX_ATTEMPTS]);
      }
    }
    await c.query('COMMIT');
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  return { published, failed };
}
