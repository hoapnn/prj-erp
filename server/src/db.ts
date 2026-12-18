// Kết nối PostgreSQL, migration và giao dịch theo tenant (RLS qua app.tenant_id, vai trò erp_app)
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { cmp, dec } from './platform/decimal.js';

const sameDecimal = (n: number, s: string) => cmp(dec(n), dec(s)) === 0;

// numeric: đọc thành Number chỉ khi chính xác tuyệt đối, không thì giữ chuỗi (Report P0 #9). Mọi phép tính tiền đi qua
// platform/decimal.js (BigInt), nhận cả số lẫn chuỗi, nên không có giá trị nào bị làm tròn âm thầm.
pg.types.setTypeParser(1700, (v) => {
  const n = Number(v);
  return Number.isFinite(n) && sameDecimal(n, v) ? n : v;
});
pg.types.setTypeParser(20, (v) => Number(v));
pg.types.setTypeParser(1082, (v) => v); // date giữ dạng 'YYYY-MM-DD'

export type Db = pg.Pool;
export type Tx = pg.PoolClient;

export const createPool = (url = process.env.DATABASE_URL) => new pg.Pool({ connectionString: url, max: 10 });

const MIGRATIONS = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

/** Chạy các file migrations/NNNN_*.sql chưa chạy, theo thứ tự, mỗi file một giao dịch */
export async function migrate(db: Db): Promise<string[]> {
  await db.query('CREATE TABLE IF NOT EXISTS schema_migration (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const done = new Set((await db.query('SELECT name FROM schema_migration')).rows.map((r) => r.name));
  const ran: string[] = [];
  for (const file of readdirSync(MIGRATIONS).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort()) {
    if (done.has(file)) continue;
    const c = await db.connect();
    try {
      await c.query('BEGIN');
      await c.query(readFileSync(join(MIGRATIONS, file), 'utf8'));
      await c.query('INSERT INTO schema_migration (name) VALUES ($1)', [file]);
      await c.query('COMMIT');
      ran.push(file);
    } catch (e) {
      await c.query('ROLLBACK');
      throw new Error(`${file}: ${(e as Error).message}`);
    } finally {
      c.release();
    }
  }
  return ran;
}

/** Ngữ cảnh của một yêu cầu: tenant, người dùng, vai trò theo module, ngày nghiệp vụ (giờ Việt Nam) */
export interface Ctx {
  tenantId: string;
  userId: string;
  access: Record<string, 'viewer' | 'member' | 'manager' | 'admin'>;
  /** Quyền chi tiết 'module.resource.action' từ vai trò (0008); bỏ trống (consumer, test dịch vụ) thì xét theo cấp */
  perms?: string[];
  /** Phạm vi dữ liệu theo module: own/team/department/all (0008, Q21) */
  scopes?: Record<string, string>;
  /** Phiên đăng nhập (đăng nhập thật); bỏ trống ở chế độ dev */
  sessionId?: string;
  /** Thay đổi nghiệp vụ trong yêu cầu này (audit + trước/sau); móc nhật ký sự kiện đưa vào event_log */
  changes?: { module: string; action: string; target: string; meta: Record<string, unknown> }[];
  today: string;
}

/** Ngày hôm nay theo Asia/Ho_Chi_Minh, dạng YYYY-MM-DD */
export const todayVN = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);

/**
 * Chạy fn trong một giao dịch dưới vai trò erp_app với app.tenant_id: RLS chặn mọi dòng của tenant khác,
 * kể cả khi truy vấn quên điều kiện tenant_id.
 */
export async function inTenant<T>(db: Db, ctx: Pick<Ctx, 'tenantId' | 'userId'>, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    await c.query('SET LOCAL ROLE erp_app');
    await c.query("SELECT set_config('app.tenant_id', $1, true), set_config('app.user_id', $2, true)", [ctx.tenantId, ctx.userId]);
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
