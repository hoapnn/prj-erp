// npm start: API + relay outbox chạy định kỳ trong cùng tiến trình (bản đầu; worker riêng ở DB Plan v2 mục 1.3)
import { buildApp } from './app';
import { CONSUMERS } from './consumers';
import { createPool } from './db';
import { drainOutbox } from './platform/outbox';

const db = createPool();
const app = buildApp({ db, auth: 'dev', today: process.env.ERP_TODAY });
const timer = setInterval(() => drainOutbox(db, CONSUMERS, { today: process.env.ERP_TODAY }).catch((e) => console.error('outbox', e)), 1000);
const port = Number(process.env.PORT || 3000);
await app.listen({ port, host: '0.0.0.0' });
console.log(`API http://localhost:${port}/api/v1`);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { clearInterval(timer); await app.close(); await db.end(); process.exit(0); });
