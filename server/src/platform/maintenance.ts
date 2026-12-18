// Bảo trì hằng ngày (0011): tạo trước phân vùng tháng cho audit_log/event_outbox (Q30), dọn sự kiện outbox đã phát quá hạn (Q29, lớp 'ops').
import type { Db } from '../db';

export async function dailyMaintenance(db: Db, { monthsAhead = 3, keepEventsDays = 30, keepEventLogMonths = 12 } = {}) {
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    await c.query('SET LOCAL ROLE erp_relay');
    const made: Record<string, number> = {};
    for (const t of ['audit_log', 'event_outbox', 'event_log']) made[t] = (await c.query('SELECT ensure_month_partitions($1, current_date, $2) AS n', [t, monthsAhead])).rows[0].n;
    const purged = Number((await c.query("SELECT purge_published_events(now() - make_interval(days => $1)) AS n", [keepEventsDays])).rows[0].n);
    const archived = Number((await c.query("SELECT archive_event_log((date_trunc('month', now()) - make_interval(months => $1))::date) AS n", [keepEventLogMonths])).rows[0].n);
    await c.query('COMMIT');
    return { partitions: made, purgedEvents: purged, archivedEventLog: archived };
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}
