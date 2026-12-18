# Handoff — Vạn Vật Số ERP

Tài liệu bắt đầu từ đây. Đọc theo thứ tự: **handoff.md** (trạng thái, cách chạy, cách kiểm thử) → **structure.md** (bản đồ mã) → **spec.md** (nghiệp vụ) → **jobs-processing.md** (tiến trình nền) → **memory.md** (quy ước và cạm bẫy) → **PROGRESS.md** (nhật ký theo phase) → **tests/README.md** (các lớp kiểm thử).

## 1. Dự án là gì

ERP SaaS đa tổ chức cho doanh nghiệp Việt Nam, xây từ CRM của Vạn Vật Số. Mỗi phân hệ là một module cắm vào một nền tảng chung (shell, store gốc, phê duyệt, quyền, số chứng từ, sự kiện). Hiện là **prototype frontend** với dữ liệu mẫu, chạy hoàn toàn trong trình duyệt (React 18 + zustand, lưu localStorage). Chưa có backend; thiết kế backend nằm ở `CLAUDE OUTPUTS/ERP-VVS/ERP-VVS-DB_Plan_v2.md` (thư mục dự án, ngoài repo).

## 2. Trạng thái (29/11/2026)

Mã nằm trên GitHub `hoapnn/prj-erp`, nhánh **`vanvatso-erp`** (không ghi đè `main`). Mỗi phần việc là một nhánh `claude/...` và một PR vào `vanvatso-erp`.

| Phần | Trạng thái | Ghi chú |
|---|---|---|
| Nền tảng (platform, shell, console, admin) | Xong | |
| CRM (kể cả Leads, hồ sơ lead, This quarter) | Xong | PR #5 |
| Bán hàng, Tài chính (thu + chi), Nhân sự, Kho | Xong | |
| Mua hàng, Dự án, Tài liệu | Xong | PR #1, #2, #3 |
| Thu phí tenant + portal VVS | Xong (bản demo) | PR #6 |
| Tài sản (TSCĐ, CCDC, thuê bao) | Xong | PR #8 |
| Deploy demo lên GitHub Pages | Workflow có sẵn | PR #7; cần bật Settings → Pages → Source = GitHub Actions |
| Test trong repo + CI | Đang review | PR #9 |
| Đồng hồ demo một nguồn | Đang review | PR #10 (xếp chồng trên #9) |
| Tài liệu khớp với mã | Đang review | PR #11 |
| Bản dịch tiếng Việt | Đang review | PR #12 |
| Sổ cái kép + TT200/TT133 (logic thuần) | Đang review | PR #13 |
| Thiết kế adapter hoá đơn điện tử + mock | Đang review | PR #14 |
| Backend lát đầu: Bán hàng → Hoá đơn → Thu tiền | Đang review | PR #15, `server/README.md` |

**Kế hoạch củng cố đang làm** (không thêm module mới): test + CI → tài liệu → đồng hồ demo → bản dịch tiếng Việt → sổ cái kép + hệ thống tài khoản TT200/TT133 (logic thuần có test) → thiết kế lớp adapter hoá đơn điện tử → backend cho luồng Bán hàng → Hoá đơn → Thu tiền theo DB Plan v2.

## 3. Cách chạy

Yêu cầu: Node.js 20+, npm. Python 3 + Playwright chỉ cần cho bộ test cũ.

```bash
npm install
npm run dev             # http://localhost:5173, đăng nhập bằng người demo (chỉ phần chạy trong trình duyệt)
npm run dev:full        # đầy đủ: PostgreSQL 16 nhúng (.devdb/) + migrate + seed + API :3000 + web :5173; thêm --reseed để nạp lại, --no-web chỉ chạy API
npm run build:single    # một file → dist-single/index.html (bản demo, artifact, GitHub Pages)
npm run build:all       # micro-frontend: shared, host và từng module
```

## 4. Kiểm thử

| Lệnh | Nội dung | CI |
|---|---|---|
| `npm run lint` | ESLint: tên chưa định nghĩa, thứ tự hook | có |
| `npm run check` | Ranh giới module | có |
| `npm test` | Unit test (Vitest) cho quy tắc tiền: lương và thuế TNCN, bảo hiểm, phép năm, khấu hao và phân bổ, thanh lý và bút toán TT200, thuê bao, giá vốn bình quân, dòng chứng từ và VAT, công nợ, thu phí tenant, đồng hồ demo | có |
| `npm run test:e2e` | Playwright (JS): đăng nhập, console, mọi trang của 11 module ở 1512 và 390px, không lỗi console, không cuộn ngang | có |
| `npm run test:legacy` | Bộ test Python dài theo từng module (`tests/legacy/`) | chạy tay (Actions → CI → Run workflow → legacy) |
| `npm run verify` | lint + check + unit + build + E2E | |

CI: `.github/workflows/ci.yml` chạy trên mọi PR và mỗi lần push vào `vanvatso-erp`. Chi tiết, biến môi trường và kết quả gần nhất của bộ test cũ: `tests/README.md`.

Quy tắc: logic tiền hoặc thuế mới viết trong file `.js` thuần (không React, không storage) và có unit test, để backend dùng lại được.

## 5. Cách làm việc (tóm tắt, chi tiết trong memory.md)

- Không dùng sub-agent trừ khi người phụ trách yêu cầu.
- Báo cáo bằng tiếng Việt; người phụ trách đã cho phép tự chọn phương án và làm liên tục.
- Mỗi bước một PR nhỏ vào `vanvatso-erp`; CI phải xanh.
- Không đổi giao diện CRM. Mọi màn hình phải dùng được ở 390px.

## 6. Điểm cần biết (rủi ro và giới hạn)

- **Backend mới có lát đầu** (`server/`, PostgreSQL + RLS, chưa nối giao diện). Giao diện vẫn dùng dữ liệu mẫu, lưu localStorage theo tenant; xoá dữ liệu trình duyệt là mất. Sự kiện và dịch vụ nền chạy trong trình duyệt (xem `jobs-processing.md` mục 10 khi chuyển lên server).
- **Kế toán:** đã có sổ cái kép và hệ thống tài khoản TT200/TT133 dạng logic thuần (`src/platform/accounting/`, `docs/ACCOUNTING.md`) nhưng chưa nối vào màn hình. Tài sản và thu phí sinh bút toán TT200 để hiển thị, chưa ghi vào sổ cái. Hoá đơn điện tử mới có thiết kế và adapter giả lập (`docs/EINVOICE.md`); chưa có tờ khai VAT/TNCN, hồ sơ BHXH.
- **Ngày demo** là Thứ Hai 23/11/2026, khai báo duy nhất ở `src/platform/clock.js` (`DEMO_DATE`, `TODAY_ISO`, `demoAt`, `demoNow`). Dữ liệu mẫu viết quanh ngày này; mã ngoài seed không được ghi ngày cứng (có unit test chặn).
- **Quy tắc lương 2026** nằm trong `RULES` (HR, chỉnh được trên giao diện): thuế TNCN 5 bậc theo luật 109/2025/QH15. Danh sách ngày lễ `HOLIDAYS` chưa có Tết âm lịch và ngày nghỉ liền kề Quốc khánh.
- **Đa ngôn ngữ:** tiếng Việt đủ cho mọi chuỗi qua `t()` (chọn ở Tài khoản → Tuỳ chọn), có test chặn thiếu khoá. Còn lại: chữ viết cứng ở các trang CRM cũ và một số toast; tiếng Trung chưa dịch. Xem `docs/I18N.md`.
- **MFE:** `modules.remote.json` không do build sinh ra; phải liệt kê đủ module.
- **Bảo mật** (SSO, MFA, phiên, IP) chỉ là cấu hình hiển thị.

## 7. Tệp trong repo

| File | Nội dung |
|---|---|
| `handoff.md` | File này |
| `structure.md` | Bản đồ thư mục, module, lớp platform, quy tắc phụ thuộc, build, test |
| `spec.md` | Đặc tả nghiệp vụ và quy tắc của từng phân hệ, thuật ngữ |
| `jobs-processing.md` | Dịch vụ nền, sự kiện, phê duyệt, đánh số, thông báo, việc theo lịch |
| `memory.md` | Quy ước làm việc, quyết định kỹ thuật, cạm bẫy, tài khoản demo |
| `PROGRESS.md` | Nhật ký tiến độ theo phase |
| `tests/README.md` | Các lớp kiểm thử và cách chạy |
| `README.md` | Giới thiệu ngắn và lệnh chạy |
| `docs/ARCHITECTURE.md`, `docs/I18N.md`, `docs/INTEGRATIONS.md` | Kiến trúc, đa ngôn ngữ, hợp đồng backend kênh liên lạc |
