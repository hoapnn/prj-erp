# Vạn Vật Số · ERP (prototype frontend)

ERP SaaS đa tổ chức cho doanh nghiệp Việt Nam: CRM, Bán hàng, Tài chính (thu và chi), Nhân sự, Kho, Mua hàng, Dự án, Tài liệu, Tài sản, Quản trị và portal thu phí của Vạn Vật Số. Mỗi phân hệ là một module cắm vào nền tảng chung (shell, quyền, phê duyệt, số chứng từ, sự kiện).

Hiện là **frontend với dữ liệu mẫu**, chạy hoàn toàn trong trình duyệt, lưu localStorage theo tổ chức. Chưa có backend.

**Stack:** React 18 · Vite 5 · zustand · Tailwind CSS 3 · framer-motion · lucide-react · Vitest · Playwright.

## Chạy

```bash
npm install
npm run dev            # http://localhost:5173, chọn một người demo để đăng nhập (chỉ phần chạy trong trình duyệt)
npm run dev:full       # đầy đủ: PostgreSQL nhúng + API + web (Ctrl+C dừng hết); hiện thêm ~40 màn cần server: sổ cái, trả hàng, hợp đồng, ngân hàng, HĐĐT…
npm run build:single   # một file HTML → dist-single/index.html (bản demo)
npm run build:all      # micro-frontend: thư viện chung, host và từng module

# nối backend nhắn tin thật cho CRM (mặc định chạy mock trong trình duyệt)
VITE_API_URL=https://api.example.com/api npm run dev
```

## Kiểm thử

```bash
npm run lint           # ESLint
npm run check          # ranh giới module
npm test               # unit test các quy tắc tiền, thuế, kho, khấu hao, thu phí
npm run test:e2e       # Playwright, cần build:single trước
npm run verify         # tất cả những thứ trên
```

CI chạy các bước này trên mọi PR. Xem [tests/README.md](tests/README.md).

## Tài liệu

Bắt đầu từ [handoff.md](handoff.md) → [structure.md](structure.md) → [spec.md](spec.md) → [jobs-processing.md](jobs-processing.md) → [memory.md](memory.md) → [PROGRESS.md](PROGRESS.md). Kiến trúc: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Đa ngôn ngữ: [docs/I18N.md](docs/I18N.md). Hợp đồng backend kênh liên lạc: [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md). Hướng dẫn sử dụng cho người dùng (19 phân hệ, VI/EN, sáng/tối): mở [docs/user-guide/index.html](docs/user-guide/index.html) bằng trình duyệt.
