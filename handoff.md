# Handoff — Vạn Vật Số ERP

Tài liệu bắt đầu từ đây. Đọc theo thứ tự: **handoff.md** (trạng thái, cách chạy, cách chuyển tài khoản) → **structure.md** (bản đồ mã) → **spec.md** (nghiệp vụ) → **jobs-processing.md** (tiến trình nền) → **memory.md** (quy ước và cạm bẫy).

## 1. Dự án là gì

ERP SaaS đa tổ chức cho doanh nghiệp Việt Nam, xây từ CRM của Vạn Vật Số. Mỗi phân hệ là một module cắm vào một nền tảng chung (shell, store gốc, phê duyệt, quyền, số chứng từ, sự kiện). Hiện là frontend với dữ liệu mẫu, chạy trong trình duyệt.

## 2. Trạng thái hiện tại (26/11/2026)

| Module | Trạng thái | Commit |
|---|---|---|
| Nền tảng (platform, shell, console, admin) | Xong | 562527a, 5c44b26… |
| CRM | Xong | 576be19 |
| Sales | Xong | 70c8f98 |
| Finance | Xong | 73d6a72 |
| HR (Nhân sự) | Xong | 7d1e814 |
| Inventory (Kho) | Xong | 265f423 |
| Purchasing (Mua hàng) | Xong (nhánh `vanvatso-erp`) | xem `git log` |
| Projects (Dự án) | Xong (PR riêng, phụ thuộc PR #1 Mua hàng) | xem `git log` |
| Documents (Tài liệu) | Xong (PR riêng) | xem `git log` |
| CRM: Leads, hồ sơ lead, This quarter | Xong (PR riêng) | `PROGRESS.md` Phase 11 |
| Thu phí tenant + portal quản trị VVS | Xong (PR riêng) | `PROGRESS.md` Phase 12 |
| Tài sản (Assets): TSCĐ, CCDC, thuê bao | Xong (PR riêng) | `PROGRESS.md` Phase 13 |

Commit mới nhất: `265f423`. Nhánh `main`. Working tree sạch trước khi viết các file này; các file `.md` mới chưa commit.

Kiểm thử gần nhất (trên commit 265f423):

| Suite | Kết quả |
|---|---|
| erp_assets.py (Tài sản) | 87/87 (1512 và 390) |
| erp_billing.py (thu phí + portal VVS) | 56/56 (1512 và 390) |
| erp_leads.py (CRM lead) | 43/43 (1512 và 390) |
| erp_docs.py (Tài liệu) | 57/57 (1512), 56/56 (390) |
| erp_proj.py (Dự án) | 60/60 (1512), 59/59 (390) |
| erp_proc.py (Mua hàng) | 54/54 (1512 và 390) |
| erp_inv.py (Kho) | 21/21 (1512 và 390) |
| erp_hr.py (HR) | 35/35 (1512 và 390) |
| erp_finance.py | 23/23 |
| erp_sales.py | 17/17 |
| erp_smoke.py | 11/11 |
| erp_crm3.py | 17/17 |
| au_flow4.py (Admin) | 56/56 |
| ac_flow2.py x (CRM quyền) | 37/37 |
| ar_flow2.py | 21/21 |
| Boundary check (`npm run check`) | 230 file, OK |
| Build MFE (`build:all`) | OK; module Kho nạp từ xa không lỗi |

## 3. Cách chạy

Yêu cầu: Node.js (dùng bản LTS mới), npm, Google Chrome (cho test), Python 3 với Playwright.

```bash
cd vanvatso-erp
npm install
npm run dev                 # http://localhost:5173, đăng nhập bằng người demo
npm run check               # kiểm tra ranh giới module
npm run build               # host micro-frontend → dist/
npm run build:single        # một file → dist-single/index.html (artifact)
npm run build:all           # tất cả: shared, host, crm, sales, finance, hr, inventory, procurement, projects, docs, assets, admin
```

Chạy thử micro-frontend: sau `build:all`, `dist/modules.remote.json` phải liệt kê đủ module. File này do tay viết khi thử nghiệm, cần liệt kê `crm, sales, finance, hr, inventory, procurement, projects, docs`. Phục vụ bằng `python3 -m http.server 8765` trong `dist/`.

Chạy test: `cd /home/claude/tools && python3 erp_inv.py` (hoặc suite khác). Test đọc `dist-single/index.html`, nên phải `npm run build:single` trước.

## 4. Chuyển tài khoản — checklist

Repo **không có remote**. Có ba cách chuyển, chọn một:

1. **Git bundle (khuyên dùng, giữ lịch sử):**
   ```bash
   cd /home/claude/vanvatso-erp
   git bundle create vanvatso-erp.bundle --all
   ```
   Bên nhận: `git clone vanvatso-erp.bundle vanvatso-erp`.
2. **Zip mã nguồn** (không có lịch sử): `git archive -o vanvatso-erp-source.zip HEAD`. Đã gửi kèm bản `265f423`.
3. **Thư mục làm việc đầy đủ**: copy cả `/home/claude/vanvatso-erp` (gồm `.git`, không cần `node_modules`).

Sau khi chuyển, theo thứ tự này:

- [ ] Mang theo **bộ test** `/home/claude/tools/` (khoảng 70 file, gồm `legacy_shim.py`). Các test không nằm trong repo. Có thể chép vào `tests/e2e/` của repo mới và sửa đường dẫn `O = '/home/claude/tools/'` và `U = 'file:///home/claude/vanvatso-erp/dist-single/index.html'`.
- [ ] `npm install` và `npm run build:single`; chạy `npm run check` và ít nhất `erp_inv.py`, `erp_hr.py`.
- [ ] **Artifact không chuyển được** — nó thuộc tài khoản cũ. Trong tài khoản mới: tạo artifact mới (`publish_files` không có `slug`) từ `dist-single/index.html` và `logo-64-D9bRqjz3.webp`; sau đó cập nhật link trong `PROGRESS.md` và báo người phụ trách link mới. Link cũ `https://claude.ai/artifact/TfAdJDrBXxYrVQgGfoTPbs` sẽ không còn cập nhật.
- [ ] Kiểm tra quyền truy cập Claude trong tài khoản mới: không có sẵn lịch sử hội thoại, nên toàn bộ ngữ cảnh phải đọc từ năm file `.md` này và `PROGRESS.md`.
- [ ] Chạy `git log` để xác nhận lịch sử, và xem `memory.md` mục 6 về trailer commit.

## 5. Cách làm việc (tóm tắt, chi tiết trong memory.md)

- Không dùng sub-agent (hết quota).
- Làm liên tục; chỉ báo cáo khi một module xong; báo cáo bằng tiếng Việt.
- Đề xuất module kế tiếp và **chờ "ok"** trước khi bắt đầu.
- Mỗi module: store riêng theo tenant, trang theo thiết kế CRM, dịch vụ nền nếu cần, kiểm thử E2E, cập nhật `PROGRESS.md`, commit, cập nhật artifact cũ, gửi zip.
- Không chỉnh giao diện CRM.

## 6. Việc tiếp theo

1. **Mua hàng (Purchasing)** — đã xong (Phase 8 trong `PROGRESS.md`). Test: `erp_proc.py` 54/54.
   **Dự án (Projects)** — đã xong (Phase 9). Test: `erp_proj.py` 60/60. **Tài liệu (Documents)** — đã xong (Phase 10). Test: `erp_docs.py` 57/57. Tiếp theo đề xuất: bản dịch VI/ZH.
2. Dịch sang tiếng Việt và tiếng Trung: CRM vẫn viết chuỗi tiếng Anh trực tiếp, cần chuyển sang `t()`.
3. Tài liệu API backend (hợp đồng sự kiện và endpoint) từ `jobs-processing.md`.
4. Các điểm mở trong HR: giao diện sửa giờ chấm công (`fixPunch` chưa có UI); danh sách ngày lễ chỉ sửa được trong dữ liệu.
5. Nối HR → Finance (chi phí lương) — chưa làm.

## 7. Điểm cần biết (rủi ro và giới hạn)

- **Không có backend.** Mọi số liệu là mẫu, lưu localStorage. Xoá dữ liệu trình duyệt là mất.
- **Sự kiện và dịch vụ nền chạy trong trình duyệt.** Khi chuyển sang server, xem `jobs-processing.md` mục 10.
- **Khoá đánh số dùng chung**: không thêm khoá trùng giữa các module (đã từng gây lỗi).
- **Quy tắc lương 2026** nằm trong `RULES` (HR); phải cập nhật khi luật đổi.
- **Ngày demo cố định** là 23/11/2026; nhiều tính toán dựa vào đó.
- **MFE:** `modules.remote.json` không do build sinh ra; phải liệt kê đủ module.
- **Chưa dịch**: toàn bộ giao diện tiếng Anh; i18n VI/ZH chưa bật.
- **Chưa kiểm tra bảo mật thật:** SSO, MFA, phiên, IP chỉ là cấu hình hiển thị.

## 8. Tệp trong repo

| File | Nội dung |
|---|---|
| `handoff.md` | File này: trạng thái, chạy, chuyển tài khoản, việc tiếp theo |
| `structure.md` | Bản đồ thư mục, module, lớp platform, quy tắc phụ thuộc, build |
| `spec.md` | Đặc tả nghiệp vụ và quy tắc của từng phân hệ, thuật ngữ |
| `jobs-processing.md` | Dịch vụ nền, sự kiện, phê duyệt, đánh số, thông báo, việc theo lịch |
| `memory.md` | Quy ước làm việc, quyết định kỹ thuật, cạm bẫy, tài khoản demo |
| `PROGRESS.md` | Nhật ký tiến độ theo phase |
| `README.md` | Hướng dẫn chạy và các trang của bản CRM gốc |
| `docs/ARCHITECTURE.md` | Kiến trúc platform và module, sự kiện, build |
| `docs/I18N.md` | Cách bật đa ngôn ngữ |
| `docs/INTEGRATIONS.md` | Hợp đồng backend kênh liên lạc |
