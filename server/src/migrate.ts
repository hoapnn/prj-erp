// npm run migrate: chạy migration còn thiếu trên DATABASE_URL
import { createPool, migrate } from './db';

const db = createPool();
const ran = await migrate(db);
console.log(ran.length ? `Đã chạy: ${ran.join(', ')}` : 'Không có migration mới');
await db.end();
