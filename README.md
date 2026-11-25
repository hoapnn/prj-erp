# Vạn Vật Số · ERP (frontend)

Giao diện CRM dựng lại từ video "CRM dashboard V10": sidebar xanh thu/mở được, thanh active màu trắng "nối liền" vào panel nội dung và co giãn khi chuyển trang, skeleton + hiệu ứng blur-in khi đổi trang.

**Stack:** React 18 · Vite 5 · Tailwind CSS 3 · framer-motion 11 · lucide-react · font Plus Jakarta Sans (self-host qua @fontsource).

## Chạy

```bash
npm install
npm run dev            # http://localhost:5173
npm run build          # bản build thường → dist/
npm run build:single   # một file HTML duy nhất → dist-single/index.html

# nối backend nhắn tin thật (mặc định chạy mock trong trình duyệt)
VITE_API_URL=https://api.example.com/api npm run dev
```

Hợp đồng backend cho phần kênh liên lạc (REST, SSE, webhook, quy định từng nền tảng): [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md).

## Các trang

| Trang | Hash | Ghi chú |
|---|---|---|
| Dashboard | `#dashboard` | KPI + sparkline, Insights, Revenue vs target (Revenue/Deals), Quarter forecast, Closing soon, Today's agenda, nút Customize ẩn/hiện widget |
| Inbox | `#inbox` | Hộp thư hợp nhất Zalo OA, SMS, Messenger, WhatsApp, Telegram; banner khung trả lời theo kênh (24h/48h/7 ngày), mẫu tin đã duyệt, trạng thái gửi, panel liên hệ |
| Contacts | `#contacts` | Tìm kiếm, lọc trạng thái, sắp xếp, drawer chi tiết (log call/email, kênh liên lạc, nhắn tin) |
| Deals | `#deals` | Kanban 5 cột, kéo-thả hoặc chọn stage; mọi số liệu ở Dashboard/Reports cập nhật theo |
| Tasks | `#tasks` | Thêm nhanh (Enter), lọc theo loại, nhóm Overdue/Today/Upcoming/Completed, Undo, Daily progress, Up next |
| Calendar | `#calendar` | Lịch tuần từ task có giờ + sự kiện nội bộ |
| Reports | `#reports` | KPI, Deals created vs won (6/12 tháng), Lead sources, Leaderboard, Conversion funnel, Export CSV |
| Settings | `#preferences` | Kênh & tích hợp, 6 theme màu, độ bo góc, quota quý, định dạng giờ, đầu tuần, thông báo, reset dữ liệu |
| Channels | `#integrations` | Kết nối / quản lý / ngắt Zalo OA, SMS, Messenger, WhatsApp, Telegram, Slack; webhook; quy tắc thông báo Slack |
| Help center | `#help` | FAQ, phím tắt |

Phím tắt: `⌘K` / `Ctrl+K` mở command palette (tìm cả hội thoại). Nút **+** ở topbar có "New message" để nhắn một contact trên kênh phù hợp.

## Cấu trúc

```
src/
  App.jsx               layout, điều hướng theo hash, skeleton chuyển trang
  store.jsx             state (useReducer + localStorage), useMetrics() tính mọi số liệu
  data/seed.js          dữ liệu mẫu (ngày "hôm nay" = Mon, Nov 23, 2026)
  data/channels.js      kênh liên lạc: metadata, kết nối mẫu, hội thoại mẫu, template, câu trả lời nhanh
  lib/format.js         định dạng ngày/tiền
  lib/themes.js         bảng màu theme → CSS variables
  lib/messaging.js      đồng hồ demo, replyWindow() (khung trả lời từng kênh), đếm SMS, bỏ dấu
  services/messaging/
    index.js            chọn adapter theo VITE_API_URL
    mock.js             giả lập OAuth, kết nối, receipt, tin trả lời
    http.js             REST + SSE tới backend thật
  components/
    Sidebar.jsx         sidebar + indicator co giãn (2 lớp chữ, clip-path)
    Topbar.jsx          ngày, search, thông báo, nút +, command palette
    charts.jsx          RevenueChart, Gauge, BarsChart, Donut (SVG tự vẽ)
    ChannelIcon.jsx     ô màu + icon chung cho từng kênh, trạng thái kết nối
    inbox/              thành phần của Inbox
    channels/           luồng kết nối từng nền tảng
    ui.jsx, Kpi.jsx, Modals.jsx (deal, task, contact, new message)
  pages/                Dashboard, Inbox, Contacts, Deals, Tasks, Calendar, Reports, Settings, Integrations, Help
docs/INTEGRATIONS.md    hợp đồng backend + quy định nền tảng
```

Dữ liệu là mẫu và lưu trong localStorage của trình duyệt. Để nối API thật, thay `reducer`/`load()` trong `store.jsx` bằng lời gọi API — các trang chỉ đọc qua `useStore()` và `useMetrics()`. Phần nhắn tin đã tách sẵn lớp service: đặt `VITE_API_URL` là frontend gọi backend thay cho mock.

Biểu tượng kênh là icon chung trên ô màu, không dùng logo thương hiệu.
