# ERP-VVS — Runbook dựng database Ubuntu + nối backend + dữ liệu demo

Ngày soạn: 10/12/2026 · Dành cho: Hòa (tự dựng ngày 11/12) · Nhánh code: `vanvatso-erp` (repo `hoapnn/prj-erp`)

Mọi lệnh dưới đây **đã được chạy thật** trên Ubuntu 24.04 + PostgreSQL 16 + Node 22 (migrate 30 file → seed → API production → smoke test 27/27). Các bẫy tôi đã đụng được ghi ở mục 11.

## 0. Giả định (chưa có thông tin nên tôi tự đặt, đổi được)

| Mục | Giả định | Nếu khác |
|---|---|---|
| Ubuntu | 22.04 hoặc 24.04 LTS, có sudo | 24.04 có sẵn PostgreSQL 16; 22.04 thêm kho PGDG (bước 1) |
| PostgreSQL | 16 (CI của repo chạy 16) | Bản 14/15 chưa kiểm; đừng dùng < 14 |
| Node.js | 22 LTS (NodeSource). Tối thiểu 20 | Ubuntu apt mặc định quá cũ, **đừng** dùng |
| Domain / SSL | chưa có → dùng `erp.example.vn` làm ví dụ | Chưa có domain: chạy qua IP + mạng nội bộ/VPN, **không** mở demo ra Internet khi chưa có HTTPS |
| Mobile | chưa rõ framework; API là REST JSON + Bearer token nên framework nào cũng gọi được | Xem `ERP-VVS-API_Report_v1.md` |
| Thư mục cài | `/opt/erp/prj-erp`, user hệ thống `erp` | |

Điểm cần biết trước khi làm:
- Server **không có bước build**: chạy thẳng TypeScript bằng `tsx`. Và nó import code dùng chung ở `src/platform/...` ngoài thư mục `server/`, nên phải **clone cả repo**, không chỉ copy `server/`.
- Có 3 vai trò PostgreSQL, đừng gộp: `erp_owner` (chạy migrate/seed), `erp_api` (API dùng, bị RLS chặn chéo tenant), `postgres` (chỉ để tạo vai trò). API production từ chối chạy nếu bạn nhét superuser vào `DATABASE_URL`.

## 1. Chuẩn bị máy

```bash
sudo apt update && sudo apt install -y curl git ca-certificates gnupg nginx openssl python3

# Node 22
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs && node -v        # v22.x

# PostgreSQL 16 (24.04 có sẵn; 22.04 cần thêm PGDG)
sudo apt install -y postgresql-common
sudo /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y
sudo apt install -y postgresql-16
sudo systemctl enable --now postgresql
sudo -u postgres psql -c 'select version()'  # PostgreSQL 16.x
```

Tạo user hệ thống và lấy code:

```bash
sudo useradd --system --create-home --home-dir /opt/erp --shell /bin/bash erp
sudo -u erp git clone --branch vanvatso-erp https://github.com/hoapnn/prj-erp.git /opt/erp/prj-erp
cd /opt/erp/prj-erp/server && sudo -u erp npm ci
```

Sinh sẵn 3 mật khẩu (lưu vào trình quản lý mật khẩu, **đừng** commit):

```bash
export ERP_OWNER_PW="$(openssl rand -base64 24 | tr -d '/+=')"
export ERP_API_PW="$(openssl rand -base64 24 | tr -d '/+=')"
export ERP_DEMO_PASSWORD="Demo-$(openssl rand -hex 4)-VVS26"   # mật khẩu đăng nhập chung của MỌI user demo (≥10 ký tự, có chữ và số)
echo "$ERP_OWNER_PW $ERP_API_PW $ERP_DEMO_PASSWORD"
```

## 2. Dựng vai trò + CSDL (script `server/deploy/db-setup.sh`, chạy lại nhiều lần an toàn)

```bash
cd /opt/erp/prj-erp/server
# pha 1: erp_owner + CSDL "erp" (UTF8)
sudo -u postgres env ERP_OWNER_PW="$ERP_OWNER_PW" bash deploy/db-setup.sh pre

# migrate 35 file (0001 → 0035), mỗi file một giao dịch
sudo -u erp env DATABASE_URL="postgres://erp_owner:$ERP_OWNER_PW@127.0.0.1:5432/erp" npm run migrate
# kỳ vọng: "Đã chạy: 0001_platform.sql, … 0035_production_ledger.sql"

# pha 2: vai trò erp_api + quyền cho seed (phải SAU migrate vì migration tạo erp_app/erp_relay/erp_fx)
sudo -u postgres env ERP_API_PW="$ERP_API_PW" bash deploy/db-setup.sh post
```

Vì sao hai pha: migration tự tạo các vai trò `erp_app`, `erp_relay`, `erp_fx`, `erp_readonly` nên `erp_owner` cần `CREATEROLE`; migration `0016` và seed ghi vào bảng có RLS nên cần `BYPASSRLS` (nếu thiếu, lỗi `new row violates row-level security policy for table "gl_posting_rule"`).

## 3. Nạp dữ liệu demo đầy đủ

```bash
cd /opt/erp/prj-erp/server
sudo -u erp env DATABASE_URL="postgres://erp_owner:$ERP_OWNER_PW@127.0.0.1:5432/erp" ERP_DEMO_PASSWORD="$ERP_DEMO_PASSWORD" npm run seed
# ~2 giây. Kỳ vọng cuối: "Đã nạp tenant demo: anphu, minhlong, vvs"
```

Seed **xoá sạch dữ liệu nghiệp vụ** rồi nạp lại. Để an toàn, nó tự từ chối nếu CSDL có tenant ngoài `anphu / minhlong / vvs` (ghi đè bằng `ERP_SEED_FORCE=1` — chỉ khi bạn chắc). Chạy lại seed là cách “reset demo”.

### Dữ liệu có gì (đã đối chiếu bằng truy vấn sau khi nạp)

| Tenant | Tiền | Vai trò demo | Nội dung |
|---|---|---|---|
| **anphu** (khuyên dùng cho demo mobile) | VND, TT99 | Công ty CP An Phú | **Đầy đủ nhất.** Xem bảng dưới |
| minhlong | VND, TT99 | Công ty TNHH Minh Long (logistics) | Bán hàng 3 tháng, hoá đơn, thu tiền, tồn kho, tài sản; không có mua hàng/ngân hàng |
| vvs | USD | Vạn Vật Số (khớp dữ liệu giao diện web) | 4 đơn, 4 hoá đơn, 3 phiếu thu, 23 người dùng đúng danh bạ web, HĐĐT chờ gửi |

Người dùng (mật khẩu chung = `ERP_DEMO_PASSWORD`, đăng nhập bằng `tenant` + mã `login`):

| login | Quyền theo module | Dùng để demo |
|---|---|---|
| `u-owner` | admin tất cả | xem mọi thứ, quản trị người dùng |
| `u-sales` | bán hàng/kho/mua/tài sản = member, tài chính = viewer | nhân viên kinh doanh, lập đơn mua |
| `u-acct` | tài chính/mua/tài sản = manager, bán hàng = viewer | kế toán trưởng: duyệt đơn mua, phát hành hoá đơn |
| `u-cashier` | tài chính = member | thu ngân |
| `u-view` | chỉ xem | kiểm tra phân quyền (ghi sẽ 403) |
| `u-team` (anphu) | member CRM/Nhân sự/Dự án/Tài liệu | nhân viên thường trên 4 module mới |
| `u-guest` (anphu) | viewer 4 module mới | kiểm tra quyền chỉ xem |
| vvs: `ava` (admin), `u-trang` (tài chính admin), `marcus`, `lena`, `diego`, `u-thinh`… | theo danh bạ web | demo web |

Phủ nghiệp vụ của **anphu** (qua dịch vụ thật nên số chứng từ, bút toán TT99 đều đúng):

| Module | Dữ liệu |
|---|---|
| Tổ chức | pháp nhân (MST + địa chỉ), chi nhánh Hà Nội, 4 phòng ban có trưởng phòng, quy tắc duyệt “huỷ hoá đơn” |
| Danh mục | 12 đối tác (liên hệ, địa chỉ, ngân hàng), 8 hàng, nhóm hàng, quy đổi đơn vị, 2 bảng giá bậc thang, nhóm khách đại lý |
| Bán hàng | 14 đơn (nháp, đã xác nhận, giao một phần, đã giao), hoá đơn đã thu đủ / thu một phần / quá hạn, 1 trả hàng đã ghi giảm (điều chỉnh HĐĐT), 2 hợp đồng định kỳ (tháng, năm) + hoá đơn tự lập, 4 phiếu hỗ trợ (mở, đang xử lý, đã giải quyết) |
| Mua hàng | 4 đơn mua đủ trạng thái: nháp, chờ duyệt, đã nhận một phần + hoá đơn còn nợ, đã nhận đủ + trả tiền + trả hàng NCC |
| Kho | 2 kho, tồn đầu kỳ, chuyển kho, nhập/xuất từ mua và trả hàng |
| Tài chính | sổ cái TT99 (184 tài khoản mở cho tenant), bút toán tự động từ mọi chứng từ, 1 bút toán tay đã ghi + 1 nháp, tỷ giá USD nhập tay, năm tài chính 2026 (12 kỳ tháng) |
| Ngân hàng | tài khoản VCB, sao kê tháng 11 (5 dòng) đã đối soát 1 dòng, còn lại để demo gợi ý khớp |
| HĐĐT | cấu hình sandbox mock, các hoá đơn đã “gửi CQT” (có số, mã tra cứu) |
| CRM | anphu: 6 liên hệ, 6 cơ hội, 2 báo giá, 4 việc (tiếng Việt, VND). vvs: 24 liên hệ, 21 cơ hội, 2 báo giá (khớp dữ liệu web) |
| Nhân sự | anphu: 6 hồ sơ, 3 đơn nghỉ, chấm công 15 ngày, 1 kỳ lương. vvs: 23 hồ sơ, 7 đơn nghỉ, 296 dòng chấm công, kỳ lương T10 đã trả |
| Dự án | anphu: 2 dự án (có TẾT 2027), 6 việc, 4 dòng giờ công, 1 chi phí. vvs: 4 dự án, 24 việc, 7 mốc, 20 dòng giờ công, 5 bảng chấm giờ |
| Tài liệu | anphu: 3 thư mục, 4 tài liệu (hợp đồng Co.opmart chờ duyệt). vvs: 7 thư mục, 14 tài liệu (chính sách, hợp đồng, có hạn sắp hết) |
| Tài sản | 3 tài sản/công cụ, chạy khấu hao T11, 1 bảo trì đã xong + 1 đã lên lịch, 1 thuê bao trả trước (Dr 242) |

### Chưa có trong database (nói thẳng để khỏi bất ngờ)

**Từ v2, CRM, Nhân sự, Dự án, Tài liệu đã có bảng + API** (migration 0032–0033, `/api/v1/crm|hr|projects|docs/*`, xem `ERP-VVS-API_Report_v2.md` mục 5A) và `npm run seed` nạp dữ liệu cho cả hai tenant (mục bảng trên). Chưa có trên server: **upload tệp nhị phân của Tài liệu** (chỉ lưu siêu dữ liệu), Cổng thuê bao/billing, CRM task nối với work store chung của giao diện (chỉ web đồng bộ contacts/deals/quotes).

Cũng chưa có: POS (cờ `invoice_order_mode` một chiều, đặt lúc tạo tenant), đa tiền tệ cho mua hàng, đăng nhập SSO thật (chỉ có cầu nối HMAC), dịch vụ gửi email (thư mời/quên mật khẩu chỉ ghi vào outbox).

## 4. Biến môi trường và chạy thử

```bash
sudo mkdir -p /etc/erp
sudo cp /opt/erp/prj-erp/server/deploy/erp-api.env.example /etc/erp/erp-api.env
sudo chown root:root /etc/erp/erp-api.env && sudo chmod 600 /etc/erp/erp-api.env
sudoedit /etc/erp/erp-api.env     # thay DOI_MAT_KHAU bằng $ERP_API_PW (in ra bằng: echo $ERP_API_PW)
```

Ý nghĩa các biến (đã đọc trong `server/src/server.ts`, `app.ts`):

| Biến | Giá trị | Ghi chú |
|---|---|---|
| `NODE_ENV` | `production` | Bật kiểm tra: từ chối superuser/BYPASSRLS; mặc định đăng nhập `session` |
| `DATABASE_URL` | `postgres://erp_api:…@127.0.0.1:5432/erp` | **erp_api**, không phải erp_owner |
| `PORT` | `3000` | |
| `ERP_AUTH` | `session` | Chỉ nhận Bearer token từ `/auth/login`. **Không** đặt `dev` (header `x-user` giả mạo được) |
| `ERP_CORS` | trống | Mobile native không cần CORS; chỉ đặt khi có web/Expo Web ở nguồn khác |
| `ERP_FX_FETCH` | `1` (tuỳ chọn) | Tự lấy tỷ giá Vietcombank sau 8h sáng; cần ra Internet |
| `ERP_TODAY` | trống | Cố định ngày nghiệp vụ cho demo (vd `2026-11-23`); trống = hôm nay giờ VN |
| `ERP_SSO_SECRET` | trống | Bật cầu nối SSO nếu có |

Chạy thử ở foreground trước khi làm service:

```bash
cd /opt/erp/prj-erp/server
sudo -u erp bash -c 'set -a; . /etc/erp/erp-api.env; set +a; npm start'
# kỳ vọng: "API http://localhost:3000/api/v1 (đăng nhập: session)"
# terminal khác:
curl -s http://127.0.0.1:3000/api/v1/health        # {"ok":true}
BASE=http://127.0.0.1:3000 PASSWORD="$ERP_DEMO_PASSWORD" bash deploy/smoke.sh   # kỳ vọng "27 đạt, 0 lỗi"
```

## 5. Chạy thường trực bằng systemd

```bash
sudo cp /opt/erp/prj-erp/server/deploy/erp-api.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now erp-api
sudo systemctl status erp-api --no-pager
journalctl -u erp-api -f            # log: "maintenance {...}" mỗi lần khởi động là bình thường
```

Dùng pm2 cũng được, nhưng systemd đã có sẵn restart, log và không cần cài thêm.

## 6. Reverse proxy + HTTPS (nginx)

```bash
sudo cp /opt/erp/prj-erp/server/deploy/nginx-erp.conf /etc/nginx/sites-available/erp
sudoedit /etc/nginx/sites-available/erp        # đổi server_name sang domain thật
sudo ln -s /etc/nginx/sites-available/erp /etc/nginx/sites-enabled/erp
sudo nginx -t && sudo systemctl reload nginx
sudo apt install -y certbot python3-certbot-nginx && sudo certbot --nginx -d erp.example.vn   # cần DNS trỏ về máy
sudo ufw allow 'Nginx Full' && sudo ufw allow OpenSSH && sudo ufw enable   # KHÔNG mở cổng 3000 và 5432 ra ngoài
```

Base URL cho app mobile: **`https://erp.example.vn/api/v1`**. App native chạy trên Android bản mới **chặn HTTP thường**, nên cần HTTPS thật (hoặc cấu hình riêng khi dev nội bộ).

## 7. (Tuỳ chọn) Giao diện web trên cùng máy

Web hiện nói chuyện với API cho Bán hàng/Tài chính của tenant `vvs`; dùng bản dựng đăng nhập thật:

```bash
cd /opt/erp/prj-erp && sudo -u erp npm ci
sudo -u erp env VITE_ERP_API=https://erp.example.vn VITE_ERP_AUTH=session VITE_ERP_API_TENANTS=vvs npm run build:single
# kết quả: dist-single/ (index.html một file). KHÔNG dùng `npm run build`: đó là bản micro-frontend, cần thêm shared/ và build từng module nên trang trắng.
sudo rsync -a --delete dist-single/ /var/www/erp-demo/   # nginx đọc ở đây (www-data không vào được thư mục home)
# rồi bỏ comment khối `location /` trong nginx trỏ root tới /var/www/erp-demo
```

## 8. Backup, cập nhật, reset

```bash
# backup hằng đêm (cron của postgres hoặc root)
sudo -u postgres pg_dump -Fc erp > /var/backups/erp_$(date +%F).dump
# khôi phục: createdb rồi pg_restore -d erp_moi file.dump

# cập nhật code: lấy bản mới, cài lại, migrate, khởi động lại
cd /opt/erp/prj-erp && sudo -u erp git pull --ff-only && cd server && sudo -u erp npm ci
sudo -u erp env DATABASE_URL="postgres://erp_owner:$ERP_OWNER_PW@127.0.0.1:5432/erp" npm run migrate
sudo systemctl restart erp-api

# reset về dữ liệu demo gốc: chạy lại bước 3 (xoá sạch rồi nạp lại)
```

Migration chỉ thêm, chạy mỗi file một lần (bảng `schema_migration`); không có lệnh rollback — backup trước khi cập nhật.

## 9. Checklist kiểm tra sau khi dựng

Tự động: `deploy/smoke.sh` (27 phép thử: health, header giả bị 401, sai mật khẩu 401, đăng nhập, 20 GET qua mọi module, không token 401, POST có/không Idempotency-Key). Thêm phần làm tay:

- [ ] `journalctl -u erp-api` không có `error`, có dòng `đăng nhập: session`.
- [ ] Đăng nhập `anphu` / `u-owner` → `GET /auth/me` trả `access` đủ 6 module.
- [ ] `GET /finance/trial-balance?from=2026-01-01&to=2026-12-31` → tổng Nợ = tổng Có.
- [ ] `GET /sales/orders` có 14+ đơn; `GET /finance/receivables` có công nợ theo khách; `GET /purchasing/payables` có 1 NCC còn nợ.
- [ ] Luồng demo bán hàng (mỗi bước một request, mẫu ở API Report mục 6): tạo đơn → xác nhận → giao hàng → lập hoá đơn → phát hành → thu tiền → xem bút toán.
- [ ] Luồng duyệt: `u-sales` tạo đơn mua > 20 triệu → `submit` (sang `pending`); `u-acct` `decide` {approve:true} → `approved`; rồi `send`, `receipts` (nhận hàng), `bills`, `payments`. Đơn dưới 20 triệu tự duyệt ngay khi `submit`.
- [ ] Phân quyền: `u-view` thử `POST /sales/orders` → 403 `forbidden`.
- [ ] Cách ly tenant: token của `anphu` không đọc được dữ liệu `minhlong` (mọi truy vấn đã qua RLS).
- [ ] Sau reboot máy: `systemctl is-active erp-api postgresql nginx` đều `active`.
- [ ] Tài khoản bị khoá sau 5 lần sai mật khẩu (15 phút): nếu lỡ khoá lúc test, chạy lại seed hoặc đợi.

## 10. Rủi ro và việc Hòa phải tự làm

**Việc của Hòa (tôi không làm thay được):**
1. Mua/trỏ domain, tạo DNS A record, chạy certbot (mục 6). Chưa có thì chỉ chạy nội bộ/VPN.
2. Đặt và lưu 3 mật khẩu mục 1; chặn cổng 3000/5432 ở firewall.
3. Chọn framework mobile (React Native/Flutter/…): API trung lập, nhưng cần quyết định cách lưu token (Keychain/Keystore).
4. Kế toán soát lại danh mục TT99 đã nạp (ghi trong `server/README.md` mục 0009: nạp từ Phụ lục II, **chưa được kế toán xác nhận**) và tỷ giá mua chuyển khoản/bán (quyết định E2) trước khi dùng số liệu thật.
5. Nếu cần hoá đơn điện tử thật: chọn nhà cung cấp và cấp tài khoản sandbox; hiện chỉ có adapter `mock`.

**Rủi ro kỹ thuật cần biết:**

| Rủi ro | Mức | Cách xử lý |
|---|---|---|
| Mật khẩu demo mặc định (`Demo-VVS-2026`) công khai trong repo | Cao nếu máy có Internet | Luôn đặt `ERP_DEMO_PASSWORD` khi seed (mục 1) |
| Token truy cập sống 12 giờ (nhàn rỗi 120 phút); **đã có `/auth/refresh`** (refresh token xoay vòng, sống 30 ngày, dùng lại token cũ thì thu hồi cả phiên) | Thấp | App lưu hai token trong Keychain/Keystore, không lưu mật khẩu; biometric làm phía app (xem API v2 mục 2.3) |
| Một tiến trình chạy cả API lẫn relay outbox/cron | Thấp (demo) | Khi tải thật, tách worker (kế hoạch DB Plan v2 mục 1.3) |
| Adapter HĐĐT `mock` đếm số trong bộ nhớ: khởi động lại server rồi bấm “gửi” có thể trùng số | Thấp, chỉ demo | Dùng nhà cung cấp thật khi có |
| Định dạng phản hồi chưa đồng nhất (danh sách đơn trả `snake_case`, công nợ trả `camelCase`, phân trang chỉ có ở đơn bán) | Trung bình cho mobile | Ghi rõ ở API Report mục 4; nên chuẩn hoá trước khi app lớn |
| Chỉ có tenant `vvs` nối web ↔ API; web mặc định vẫn dùng dữ liệu trình duyệt | Thấp | Đã giải thích ở mục 7 |
| Seed xoá sạch dữ liệu | Cao nếu chạy nhầm | Đã có chốt chặn tenant lạ; vẫn nên backup trước |
| `npm ci` kéo cả devDependencies (cần `tsx`) | Không | Bình thường |

## 11. Sự cố đã gặp khi chạy thử thật (để bạn khỏi mất thời gian)

| Triệu chứng | Nguyên nhân | Cách sửa |
|---|---|---|
| `0016_stock_gl.sql: new row violates row-level security policy for table "gl_posting_rule"` | chủ schema không có `BYPASSRLS` | dùng `db-setup.sh pre` (đã cấp) |
| `permission denied to set role "erp_app"` khi seed | PostgreSQL 16: vai trò tạo vai trò khác không tự có quyền `SET` | `db-setup.sh post` (đã `GRANT … WITH SET TRUE`) |
| `Từ chối nạp dữ liệu mẫu: CSDL có tenant ngoài bộ demo` | chốt chặn seed | đúng ý: đừng seed vào DB thật; hoặc `ERP_SEED_FORCE=1` nếu cố ý |
| API thoát ngay: `DATABASE_URL đang dùng superuser/BYPASSRLS` | dùng `postgres`/`erp_owner` làm API | dùng `erp_api` |
| 401 `Cần đăng nhập` khi gọi bằng header `x-user` | production chỉ nhận Bearer | đúng thiết kế; đăng nhập lấy token |
| 423 `locked` | 5 lần sai mật khẩu | đợi 15 phút hoặc seed lại |
