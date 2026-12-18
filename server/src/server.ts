// npm start: API + relay outbox chạy định kỳ trong cùng tiến trình (bản đầu; worker riêng ở DB Plan v2 mục 1.3)
import { buildApp } from './app';
import { CONSUMERS } from './consumers';
import { createPool } from './db';
import { fetchVcbRates } from './platform/fx/job';
import { dailyMaintenance } from './platform/maintenance';
import { createEventLogger } from './platform/eventlog';
import { drainOutbox } from './platform/outbox';

// Chế độ đăng nhập: 'session' = chỉ Bearer token từ /auth/login (production, app mobile); 'dev' = thêm header x-tenant/x-user (chỉ dev/demo nội bộ).
// ERP_AUTH=session|dev chọn rõ; không đặt thì production là 'session', còn lại là 'dev'. Production + 'dev' phải cố ý bật bằng ERP_DEV_AUTH=1.
const production = process.env.NODE_ENV === 'production';
const authMode: 'dev' | 'session' = process.env.ERP_AUTH === 'dev' || process.env.ERP_AUTH === 'session' ? process.env.ERP_AUTH : production ? 'session' : 'dev';
if (production && authMode === 'dev' && process.env.ERP_DEV_AUTH !== '1') {
  console.error('Chế độ đăng nhập dev tin header x-user, không dùng ở production. Dùng ERP_AUTH=session, hoặc đặt ERP_DEV_AUTH=1 nếu cố ý.');
  process.exit(1);
}
const db = createPool();
// Kết nối bằng superuser hoặc vai trò BYPASSRLS thì một truy vấn quên SET ROLE sẽ bỏ qua RLS: không chạy production như vậy
if (process.env.NODE_ENV === 'production') {
  const r = (await db.query('SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = session_user')).rows[0];
  if (r?.rolsuper || r?.rolbypassrls) {
    console.error('DATABASE_URL đang dùng superuser/BYPASSRLS. Dùng vai trò đăng nhập chỉ là thành viên erp_app (server/README.md).');
    process.exit(1);
  }
}
// ERP_CORS: nguồn giao diện được gọi API (vd. http://localhost:5173,null); bỏ trống = cùng nguồn
const eventLog = createEventLogger(db); // ERP_LOG_DIR: thêm file JSON thô (events-YYYY-MM-DD.jsonl)
const app = buildApp({ db, eventLog, auth: authMode, today: process.env.ERP_TODAY, corsOrigins: (process.env.ERP_CORS || '').split(',').map((s) => s.trim()).filter(Boolean) });
const timer = setInterval(() => drainOutbox(db, CONSUMERS, { today: process.env.ERP_TODAY }).catch((e) => console.error('outbox', e)), 1000);
// Tỷ giá VCB (Q4): mỗi giờ kiểm, sau 8 giờ sáng (giờ Việt Nam) mà hôm nay chưa lấy được thì lấy. Bật bằng ERP_FX_FETCH=1.
let fxTimer: NodeJS.Timeout | undefined;
if (process.env.ERP_FX_FETCH === '1') {
  const tick = async () => {
    const now = new Date(Date.now() + 7 * 3600e3);
    if (now.getUTCHours() < 8) return;
    const today = now.toISOString().slice(0, 10);
    const done = (await db.query("SELECT 1 FROM fx_rate_fetch WHERE status = 'ok' AND rate_date = $1", [today])).rowCount;
    if (!done) console.log('fx', await fetchVcbRates(db));
  };
  tick().catch((e) => console.error('fx', e));
  fxTimer = setInterval(() => tick().catch((e) => console.error('fx', e)), 3600e3);
}
// Phân vùng tháng tới và dọn outbox (0011): lúc khởi động và mỗi ngày
const maintain = () => dailyMaintenance(db).then((r) => console.log('maintenance', r)).catch((e) => console.error('maintenance', e));
maintain();
const maintTimer = setInterval(maintain, 24 * 3600e3);
const port = Number(process.env.PORT || 3000);
await app.listen({ port, host: process.env.ERP_HOST || '0.0.0.0' }); // ERP_HOST=127.0.0.1 khi chạy sau nginx/tunnel
console.log(`API http://localhost:${port}/api/v1 (đăng nhập: ${authMode})`);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { clearInterval(timer); clearInterval(fxTimer); clearInterval(maintTimer); await app.close(); await db.end(); process.exit(0); });
