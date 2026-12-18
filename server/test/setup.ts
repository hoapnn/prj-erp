// Mỗi file test dùng một CSDL sạch: xoá schema public, chạy lại migration, nạp dữ liệu mẫu
import { type Db, createPool, migrate } from '../src/db';
import { seedDemo } from '../src/seed';

export const TODAY = '2026-11-23';

export async function freshDb(): Promise<{ db: Db; ids: Awaited<ReturnType<typeof seedDemo>> }> {
  if (!process.env.DATABASE_URL) throw new Error('Đặt DATABASE_URL tới một PostgreSQL dùng riêng cho test (sẽ bị xoá sạch)');
  const db = createPool();
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public; GRANT ALL ON SCHEMA public TO public');
  await migrate(db);
  return { db, ids: await seedDemo(db) };
}
