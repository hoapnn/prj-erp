# Backend: Bán hàng → Hoá đơn → Thu tiền

Lát cắt đầu tiên của backend theo DB Plan v2 (`CLAUDE OUTPUTS/ERP-VVS/ERP-VVS-DB_Plan_v2.md`): Node.js + TypeScript, Fastify,
PostgreSQL 16 với Row Level Security, outbox cho sự kiện. Giao diện gọi API này qua adapter `http` của Bán hàng và Tài chính
khi bản dựng đặt `VITE_ERP_API` (mục "Giao diện trên API" bên dưới); không đặt thì giao diện chạy bằng dữ liệu trong trình duyệt như cũ.

## Chạy
```bash
cd server
npm install
export DATABASE_URL=postgres://erp:erp@localhost:5432/erp_dev   # người dùng có quyền tạo bảng và role
npm run migrate        # migrations/*.sql theo thứ tự
npm run seed           # tenant anphu, minhlong (5 người dùng, ~3 tháng mua bán tiếng Việt) + vvs (khớp dữ liệu mẫu của giao diện)
ERP_TODAY=2026-11-23 ERP_CORS=null,http://localhost:5173 npm start   # API http://localhost:3000/api/v1, relay outbox mỗi giây
npm test               # cần DATABASE_URL tới một CSDL riêng cho test: test xoá sạch schema public
npm run typecheck
```
Đăng nhập tạm (chỉ dev): header `x-tenant: anphu`, `x-user: u-sales`. Keycloak thay thế ở giai đoạn G2. Với `NODE_ENV=production` máy chủ không khởi động, trừ khi đặt `ERP_DEV_AUTH=1`.

Người dùng mẫu: `u-owner` (admin cả hai), `u-sales` (Bán hàng member, Tài chính viewer), `u-acct` (Tài chính manager),
`u-cashier` (Tài chính member, không có Bán hàng), `u-view` (chỉ xem).

## Triển khai Ubuntu và API cho app mobile

- Runbook từng bước (PostgreSQL 16, vai trò, migrate, seed, systemd, nginx, HTTPS, backup): [`deploy/RUNBOOK.md`](deploy/RUNBOOK.md). Script và mẫu cấu hình ở `deploy/` (`db-setup.sh`, `erp-api.env.example`, `erp-api.service`, `nginx-erp.conf`, `smoke.sh`).
- `NODE_ENV=production` mặc định đăng nhập **session** (chỉ Bearer token từ `/auth/login`); header `x-user` bị từ chối. `ERP_AUTH=dev|session` chọn rõ; production + dev phải đặt thêm `ERP_DEV_AUTH=1`.
- `npm run seed` nạp 3 tenant + dữ liệu đầy đủ cho `anphu` (`src/seed-full.ts`: mua hàng, trả hàng, hợp đồng, ticket, ngân hàng, HĐĐT, tài sản, bút toán tay). Mọi người dùng demo dùng chung mật khẩu `ERP_DEMO_PASSWORD` (mặc định `Demo-VVS-2026`, **đặt riêng trên máy có Internet**). Seed từ chối chạy nếu CSDL có tenant ngoài bộ demo (`ERP_SEED_FORCE=1` để ghi đè).
- OpenAPI 3.0: [`openapi.json`](openapi.json), sinh từ `src/app.ts` bằng `npm run openapi`; `test/openapi.test.ts` kiểm file khớp route.

## Cấu trúc
| Đường dẫn | Nội dung |
|---|---|
| `migrations/0001_platform.sql` | tenant, người dùng, vai trò theo module, đối tác, sản phẩm, số chứng từ (`next_doc_number`), outbox, processed_event, idempotency, audit, RLS |
| `migrations/0002_sales.sql` | `sales_order`, `sales_order_line` (chặn giao vượt bằng CHECK), `delivery`, `delivery_line` |
| `migrations/0003_finance.sql` | `invoice` (một đơn một hoá đơn trừ hoá đơn huỷ), `invoice_line`, `invoice_queue`, `receipt` |
| `migrations/0004_session.sql` | `resolve_session` (SECURITY DEFINER) cho đăng nhập |
| `migrations/0005_lockdown.sql` | khoá chặt chứng từ ở CSDL: không xoá, bất biến sau phát hành, máy trạng thái, version bắt buộc, tổng = tổng dòng, năm tài chính + kỳ tháng + khoá kỳ, chặn huỷ hoá đơn đã gửi CQT, `app_user.status/kind`, `erp_readonly`, tắt đăng nhập dev mặc định |
| `migrations/0006_org.sql` | pháp nhân (`legal_entity`, một dòng mặc định), chi nhánh (`branch`, MST `-NNN`), `business_settings` (cờ `accounting_regime` mặc định TT99, `fx_mode`, `invoice_order_mode`, `costing_method`, `credit_policy`, loại tỷ giá VCB), `create_tenant` (bắt buộc năm tài chính), `legal_entity_id/branch_id/external_ref/custom` trên chứng từ, `custom_field_def`, số chứng từ theo chi nhánh |
| `migrations/0007_money.sql` | `fx_rate_fetch` + `fx_rate` (VCB hằng ngày, sửa tay = dòng mới có lý do, chỉ thêm), `fx_rate_at`; `*_base` trên đơn/hoá đơn/phiếu thu, chặn ngoại tệ khi `fx_mode = vnd_only`; `tax_rate` có hiệu lực theo ngày (VAT 8% đến 31/12/2026) + `line_tax` tự giữ khớp; `receipt_allocation`, phiếu thu đảo (E4); quan hệ đơn – hoá đơn theo `invoice_order_mode` (bỏ chỉ mục một đơn một hoá đơn) |
| `migrations/0008_access.sql` | `module`, `permission` (nạp từ ma trận quyền frontend + quyền server), `role` (4 vai trò có sẵn mỗi module + vai trò riêng của tenant, `level`, `scope`), `role_permission`, `role_scope`, `user_module_role` (`user_access` thành view), `department`, `user_department`, `approval_rule/step/delegation`, `approval_rule_for` |
| `src/db.ts` | pool, migrate, `inTenant` (giao dịch dưới vai trò `erp_app` + `app.tenant_id`) |
| `src/platform/` | số chứng từ, outbox, audit, quyền, khoá lạc quan (`core.ts`); tiền (`money.ts`, dùng lại `src/ui/lines.js`); relay (`outbox.ts`) |
| `src/modules/sales/service.ts` | tạo, xác nhận, huỷ đơn; giao nhiều lần |
| `src/modules/finance/service.ts` | hàng đợi lập hoá đơn, hoá đơn từ đơn, phát hành, huỷ, phiếu thu, công nợ và tuổi nợ (dùng lại `src/modules/finance/logic.js`) |
| `src/app.ts` | REST `/api/v1`, Idempotency-Key, lỗi `{ code, message, details }` |
| `test/` | luồng dịch vụ, cách ly tenant, số chứng từ đồng thời, API |

## API
| Phương thức | Đường dẫn | Quyền |
|---|---|---|
| GET | `/api/v1/sales/orders?status=&limit=&cursor=` | sales viewer |
| POST | `/api/v1/sales/orders` (Idempotency-Key) | sales member |
| GET | `/api/v1/sales/orders/:id` | sales viewer |
| POST | `/api/v1/sales/orders/:id/confirm`, `/cancel` (`{ version }`) | sales member |
| POST | `/api/v1/sales/orders/:id/deliveries` (Idempotency-Key) | sales member |
| GET | `/api/v1/finance/invoice-queue` | finance viewer |
| GET | `/api/v1/finance/invoices?status=&overdue=true&partnerId=` | finance viewer |
| POST | `/api/v1/finance/invoices` `{ orderId }` (Idempotency-Key; chỉ đơn đã giao đủ) | finance member |
| GET | `/api/v1/finance/invoices/:id` | finance viewer |
| POST | `/api/v1/finance/invoices/:id/issue` (`{ version }`) | finance manager |
| POST | `/api/v1/finance/invoices/:id/void` (`{ reason, version }`) | finance manager |
| POST | `/api/v1/finance/receipts` `{ invoiceId, amount, method, date? }` (Idempotency-Key; ngày từ ngày phát hành đến hôm nay) | finance member |
| POST | `/api/v1/finance/receipts` `{ partnerId, amount, allocations: [{ invoiceId, amount }] }` (phân bổ nhiều hoá đơn, phần dư là trả trước; 0007) | finance member |
| POST | `/api/v1/finance/receipts/:id/reverse` `{ reason, date? }` (Idempotency-Key; huỷ bằng phiếu đảo, hoá đơn lùi trạng thái thu) | finance manager |
| GET | `/api/v1/finance/receivables` | finance viewer |
| GET | `/api/v1/finance/periods` | finance viewer |
| POST | `/api/v1/finance/fiscal-years` `{ code, startDate, months? }` (Idempotency-Key; năm bắt đầu ngày bất kỳ, 1–15 tháng) | finance admin |
| POST | `/api/v1/finance/periods/:id/close` (`{ version }`; kỳ trước phải khoá trước) | finance manager |
| POST | `/api/v1/finance/periods/:id/reopen` (`{ reason, version }`; kỳ sau phải còn mở) | finance admin |

## Quy tắc đã cài
- Server quyết định số chứng từ (khoá theo năm, không trùng khi đồng thời), tổng tiền (làm tròn từng dòng theo tiền tệ), trạng thái.
- RLS trên mọi bảng nghiệp vụ, `FORCE` để chủ bảng cũng bị lọc; test kiểm đọc, sửa và ghi chéo tenant.
- Sự kiện giữ tên như bus trong trình duyệt: `sales.order.confirmed`, `sales.delivery.posted`, `sales.order.delivered`,
  `finance.invoice.issued`, `finance.invoice.voided`, `finance.payment.recorded`, `finance.invoice.paid`.
  Consumer `finance.invoice-queue` nghe `sales.order.delivered`, ghi `processed_event` cùng giao dịch.
- "Quá hạn" và tuổi nợ tính khi đọc từ `due_date` và ngày nghiệp vụ (giờ Việt Nam), không lưu.
- Chứng từ đã phát hành không xoá; hoá đơn đã thu tiền không huỷ được.

## Khoá chặt ở CSDL (0005)
Các quy tắc dưới đây do PostgreSQL giữ, nên một câu SQL viết tay hay một endpoint mới quên kiểm tra cũng không phá được sổ.
Lỗi trả về SQLSTATE lớp `VV`, API đổi thành `{ code: 'state' | 'conflict' | 'unauthorized', message, details: { sqlstate } }`.

| Quy tắc | Cách giữ | Mã |
|---|---|---|
| Chứng từ không xoá, chỉ huỷ | `erp_app` không còn DELETE trên đơn, hoá đơn, dòng, phiếu giao, phiếu thu, bộ đếm số; trigger chặn xoá với mọi vai trò khi đã rời nháp. Huỷ hoá đơn nháp → `cancelled` | VV005 |
| Bất biến sau phát hành | UPDATE chỉ cấp theo cột; trigger đóng băng khách, tiền, số, ngày và dòng khi rời nháp | VV001 |
| Trạng thái không quay ngược | bảng `doc_status_transition` | VV002 |
| Khoá lạc quan bắt buộc | API thiếu `version` → 400; mọi UPDATE phải tăng `version` đúng 1 | VV006 |
| Tổng khớp | lúc COMMIT: tổng đầu phiếu = tổng dòng; `paid_amount` = tổng phiếu thu; trạng thái thu khớp số đã thu; `delivered_qty` = tổng phiếu giao | VV003 |
| Khoá kỳ (Q9) | `fiscal_year` (bắt đầu ngày bất kỳ, ≤ 15 tháng) + `fiscal_period` tháng; khoá theo thứ tự, mở lại cần lý do; phát hành, huỷ, thu, giao có ngày trong kỳ khoá bị chặn. Tenant chưa khai báo năm nào thì chưa áp | VV004 |
| Hoá đơn đã gửi CQT (Q12) | `einvoice_ref` có rồi thì không `void`; phải lập hoá đơn `kind` điều chỉnh/thay thế với `original_invoice_id` | VV007 |
| Phiếu thu | cùng tiền tệ, cùng khách với hoá đơn, không trước ngày phát hành | VV001 |
| Đăng nhập dev | `system_setting.dev_login` mặc định `false`; chỉ `npm run seed` bật. Người dùng `locked/disabled` không đăng nhập được | VV010 |

Vai trò kết nối ở production (tạo một lần bằng superuser, ngoài migration):
```sql
CREATE ROLE erp_api LOGIN PASSWORD '...' NOSUPERUSER NOBYPASSRLS NOCREATEROLE IN ROLE erp_app, erp_relay;  -- API + relay outbox
CREATE ROLE erp_report LOGIN PASSWORD '...' NOSUPERUSER NOBYPASSRLS IN ROLE erp_readonly;            -- bản sao đọc, báo cáo
```
Migration chạy bằng vai trò chủ schema. Với `NODE_ENV=production`, `npm start` từ chối chạy nếu `DATABASE_URL` là superuser hoặc BYPASSRLS. Relay outbox chạy dưới `erp_relay` (đọc sự kiện mọi tenant, chỉ cập nhật `published_at`).

## Chưa làm (bước tiếp)
- Liên hệ đối tác/địa chỉ, danh mục sản phẩm đầy đủ, kho (P1 hoãn), Mua hàng/phải trả và Tài sản lên server.
- pg-boss cho relay và retry có dead letter; SSE `/api/v1/events`.
- Báo giá và luồng CRM → Bán hàng (`sales.handoff`), hoa hồng (`crm.commission`), phạm vi dữ liệu own/team/department.
- Ghi sổ cái (`src/platform/accounting`) và hoá đơn điện tử (`src/platform/einvoice`) từ `finance.invoice.issued` và `finance.payment.recorded`.

Idempotency-Key gắn với đường dẫn thật (có id): dùng lại một khoá cho đơn khác trả 409, không trả kết quả của đơn trước. Từ 0011 khoá còn gắn người gửi và băm SHA-256 nội dung (khác người hoặc khác nội dung trả 409) và hết hạn sau 24 giờ.

## Tổ chức và cờ tenant (0006)
| Quy tắc | Cách giữ | Mã |
|---|---|---|
| Tenant đủ cấu hình | `create_tenant(code, name, fy_start, …)` tạo tenant + pháp nhân mặc định + trụ sở + `business_settings` + năm tài chính trong một giao dịch; thiếu thứ nào thì COMMIT bị từ chối. Khoá kỳ vì thế luôn áp dụng | VV009 |
| Cờ chỉ mở rộng | đã có chứng từ thì không đổi `accounting_regime`, `costing_method`; `invoice_order_mode` chỉ rời `one_per_order`; `fx_mode` không hạ khi đã có chứng từ ngoại tệ | VV008 |
| Chi nhánh | chứng từ con thừa hưởng `legal_entity_id/branch_id` từ chứng từ nguồn; chi nhánh phải thuộc pháp nhân; MST chi nhánh bắt đầu bằng MST pháp nhân; ghi lúc tạo, không sửa | VV001 |
| Số theo chi nhánh | chi nhánh có `doc_sequence_setting` riêng thì có bộ đếm riêng, không thì dùng chung bộ đếm tenant | |
| Trường tuỳ chỉnh | `custom` kiểm theo `custom_field_def` (khoá đã khai báo, kiểu, bắt buộc) | 23514 |

## Tiền, tỷ giá, thuế (0007)
- Mọi phép tính tiền đi qua `src/platform/decimal.js` (BigInt, làm tròn half-up, có unit test); `numeric` đọc thành Number chỉ khi chính xác tuyệt đối, không thì giữ chuỗi (Report P0 #9).
- Tỷ giá: `src/platform/fx/vcb.js` đọc XML Vietcombank, `fx/job.ts` ghi log + tỷ giá chung dưới vai trò `erp_fx`; máy chủ chạy job khi `ERP_FX_FETCH=1` (sau 8 giờ sáng, mỗi giờ kiểm). Mặc định phải thu dùng tỷ giá mua chuyển khoản, phải trả dùng tỷ giá bán (E2, `business_settings.fx_kind_*`). Cần kế toán xác nhận.
- Thuế: `tax_rate` danh mục chung (VAT10/5/0, KCT, VAT8 theo NĐ 15/2022 và 01/07/2023–31/12/2026). Dòng chứng từ tự có `line_tax`; thuế suất sai danh mục → VV012, hết hiệu lực ở ngày chứng từ/ngày phát hành → VV014.
- Phiếu thu: `receipt_allocation` (một phiếu nhiều hoá đơn, phần dư = trả trước). Huỷ = phiếu đảo âm trỏ phiếu gốc, đảo đủ từng dòng; hoá đơn lùi `paid → partial → issued` chỉ qua phiếu đảo.
- Đơn – hoá đơn: `one_per_order` chặn hoá đơn thứ hai (VV013); mọi chế độ giữ tổng SL đã lập ≤ đã giao (VV003).

## Phân quyền (0008)
- Đăng nhập trả `access` (cấp theo module, như cũ), `perms` (quyền chi tiết `module.resource.action`) và `scopes` (own/team/department/all).
- `needPerm(ctx, 'finance.invoices.issue', 'manager')`: người dùng đăng nhập xét quyền chi tiết; consumer/test dịch vụ không có danh sách quyền thì xét theo cấp. Đang dùng cho phát hành/huỷ hoá đơn, đảo phiếu thu, khoá/mở kỳ.
- Vai trò có sẵn không sửa được (VV015); quyền khác "view" cần "view" cùng tài nguyên; vai trò không xoá, sửa phải tăng version.
- Uỷ quyền phê duyệt: bảng có sẵn, chỉ ghi được khi `business_settings.approval_delegation = true` (VV016).
- Phạm vi dữ liệu (`scope`, `role_scope`) đã lưu; lọc dòng theo phạm vi làm cùng các module dùng nó.

## Sổ cái (0009)
- Hệ thống tài khoản theo chế độ: `gl_chart_account` có TT99/2025 (mặc định cho tenant mới, E1), TT200, TT133. Tenant dữ liệu cũ giữ TT200. Danh mục TT99 nạp từ Phụ lục II: **kế toán cần soát lại**.
- `gl_account`: bản tài khoản của tenant, dựng lại khi đổi chế độ (chỉ được khi chưa có chứng từ). Tenant mở tài khoản chi tiết (`custom`) dưới tài khoản chưa có phát sinh; chỉ hạch toán vào tài khoản chi tiết (VV018).
- `gl_posting_rule`: vai trò → tài khoản (mặc định theo chế độ, tenant ghi đè). `gl_accounts_map()` trả bảng cho tenant hiện tại.
- `journal_entry` / `journal_line`: chỉ thêm, số tiền nguyên theo đơn vị nhỏ nhất của tiền hạch toán, chiều cố định (chi nhánh, phòng ban, đối tác, mặt hàng) + 5 chiều tuỳ chỉnh (`analytic_dimension/value`, Q8 = C). Bút toán cân và ≥ 2 dòng kiểm lúc COMMIT (VV017).
- Bút toán tự động (`src/modules/finance/ledger.ts`, định khoản thuần ở `src/platform/accounting/posting.js`): phát hành hoá đơn Nợ 131 / Có 511 / Có 33311; huỷ hoá đơn đã phát hành → bút toán đảo; phiếu thu Nợ 111/112 / Có 131, chênh lệch tỷ giá 515/635; phiếu thu đảo → đảo bút toán phiếu gốc. CSDL chặn hoá đơn phát hành/huỷ và phiếu thu không có bút toán đúng số quy đổi.
- Khung sẵn: `fx_revaluation` (đánh giá lại cuối kỳ, cần `fx_mode = multi_reval`), `gl_export_profile/batch` (xuất sang MISA, Fast, Excel; chưa có adapter).

## Hoá đơn điện tử, điều chỉnh/thay thế, POS (0010)
- `einvoice_provider` (danh mục chung, khớp `PROVIDERS` ở `src/platform/einvoice`), `einvoice_config` nhiều cấu hình song song theo pháp nhân, chi nhánh, mục đích (`sale`/`pos`; POS dùng ký hiệu loại M); một cấu hình mặc định mỗi phạm vi; production cần `secret_ref`.
- `einvoice_submission`: lần gửi, khoá idempotency, thử lại có giãn cách, `failed` khi lỗi dữ liệu. Số, mã tra cứu, mã CQT không đổi sau khi cấp; cấp số thì hoá đơn phải mang `einvoice_ref` (kiểm lúc COMMIT). Consumer `finance.einvoice` xếp hàng khi hoá đơn phát hành (bỏ qua nếu tenant chưa cấu hình); `processSubmission` gửi qua adapter.
- Hoá đơn điều chỉnh/thay thế (`POST /finance/invoices/:id/successors`) chỉ cho hoá đơn đã gửi CQT. Thay thế: hoá đơn gốc → `replaced` + bút toán đảo (gốc chưa thu tiền); điều chỉnh giảm: định khoản ngược, cấn trừ ngay vào hoá đơn gốc qua `invoice_credit` (phần dư chờ hoàn tiền); điều chỉnh tăng: hoá đơn thường; điều chỉnh thông tin: không tiền, không bút toán.
- `einvoice_error_notice` (+ dòng): mẫu 04/SS-HĐĐT, số `TB-SS-{YYYY}-`, chốt nội dung khi gửi.
- `pos_session`: ca theo quầy, cần `invoice_order_mode = pos`; bán lẻ = hoá đơn gắn ca → phát hành → thu đủ; đóng ca tính tiền mặt kỳ vọng và chênh lệch. Gộp hoá đơn cuối ngày (`pos_daily_summary`) vẫn tắt, chờ tư vấn thuế (E3).
- Lỗi: VV019 (quy tắc HĐĐT/điều chỉnh/cấn trừ), VV020 (ca POS).

## Nhập dữ liệu, ngân hàng, lưu trữ (0011)
- Nhập (Q25): `POST /imports` (tệp đã đọc thành dòng + sha256) → `/validate` (lỗi từng dòng, dòng đã nhập thì bỏ qua) → `/commit` (`dryRun: true` để chạy thử rồi lùi lại). Loại: `partner`, `invoice`, `receipt`, `journal`. Một tệp chỉ ghi một lần; nhập lại cùng mã nguồn không trùng (`import_row_map`).
- Chứng từ lịch sử đi qua `import_invoice/receipt/journal` (SECURITY DEFINER, tự kiểm tenant): cờ `imported`, chỉ trong kỳ đã khoá (VV021), không sinh bút toán tự động; số dư sổ cái nhập bằng bút toán `opening`. erp_app không ghi được cột `imported`.
- Ngân hàng (Q26): `bank_account` (hạch toán 112 hoặc chi tiết), `bank_statement(_line)` (số dư đầu + phát sinh = số dư cuối, mã giao dịch không trùng giữa các sao kê), `reconciliation` chỉ thêm, gỡ bằng dòng đảo; phiếu thu đã đối soát không đảo được (VV022). Đọc số tiền/ngày/nội dung VietQR và gợi ý khớp: `src/platform/bank/match.js`.
- Lưu trữ (Q29): `retention_policy` + cột `retention_class` (chứng từ kế toán 120 tháng, audit 24 tháng, outbox đã phát 1 tháng).
- Phân vùng (Q30): `audit_log`, `event_outbox` phân vùng theo tháng (+ phân vùng DEFAULT); `processed_event` bỏ khoá ngoại tới outbox. Server chạy `dailyMaintenance` mỗi ngày (vai trò erp_relay): tạo trước 3 tháng phân vùng, dọn outbox đã phát quá 30 ngày. `journal_line` chưa phân vùng (làm khi vượt vài chục triệu dòng).
- Report P1: relay outbox thử tối đa 10 lần (`attempts`, `last_error`), quá thì đặt `dead_at` (hàng chết, chờ người xem); `processed_event` có `tenant_id` + RLS; trigger `zz_audit_change` ghi cột đổi `[trước, sau]` vào `audit_log` khi sửa hoá đơn, đơn bán, kỳ kế toán, cài đặt, cấu hình HĐĐT, tài khoản ngân hàng, hệ thống tài khoản.

## Giao diện trên API (0012, adapter http)
Bản dựng có `VITE_ERP_API` thì Bán hàng và Tài chính của các tenant trong `VITE_ERP_API_TENANTS` (mặc định `vvs`) đọc/ghi server;
tenant khác, phải trả (hoá đơn mua từ Mua hàng), tài sản và điều khoản thanh toán mặc định vẫn ở trình duyệt.
```bash
VITE_ERP_API=http://127.0.0.1:3000 VITE_ERP_API_TENANTS=vvs npx vite build --mode single --outDir /tmp/dist-http --emptyOutDir
DATABASE_URL=... bash tests/legacy/run_http.sh      # dựng bản http, chạy API, nạp lại dữ liệu trước mỗi lượt erp_sales / erp_finance
```
Cách adapter làm (`src/platform/api.js`, `src/modules/sales/http.js`, `src/modules/finance/http.js`):
- Trang không đổi: store giữ nguyên dạng, hành động giữ tên. Hành động sửa store ngay rồi gọi server theo hàng đợi tuần tự của tenant;
  kết quả server (số chứng từ, tổng tiền, trạng thái, version) thay bản trong trình duyệt. Server từ chối thì hiện lý do và đọc lại từ server.
- Id do trình duyệt đặt (`so…`, `inv…`, `pay…`, `dv…`) gửi làm `external_ref` (duy nhất theo tenant), nên id không đổi; khoá Idempotency-Key cố định theo id.
- Đăng nhập dev: `x-tenant` = tenant, `x-user` = người đăng nhập hoặc người đang xem thử (viewAs). Người dùng phải có trên server (seed vvs có đủ danh bạ demo).
- Xoá phiếu thu ở giao diện = phiếu thu đảo trên server (E4); cặp phiếu gốc + phiếu đảo không hiện trong danh sách. Xoá hoá đơn nháp = huỷ nháp (giữ dòng, không số).

| Thay đổi 0012 | Cách giữ |
|---|---|
| `external_ref` của giao diện, người liên hệ, cơ hội CRM (`deal_ref`), báo giá (`quote_ref`) trên đơn; người bán (`owner_id`) trên hoá đơn (CRM tính hoa hồng); số tham chiếu ngân hàng `receipt.ref` | cột mới, quyền INSERT/UPDATE theo cột |
| Giao hai bước: `POST …/deliveries { status: 'shipped' }` rồi `POST …/deliveries/:dv/confirm` | phiếu giao chỉ đi `shipped → delivered` (VV002); đơn `delivered` khi giao đủ và không còn phiếu chờ nhận (VV003 lúc COMMIT). Mặc định vẫn giao một bước |
| Sửa/xoá đơn nháp `PATCH/DELETE /sales/orders/:id`, sửa hoá đơn nháp `PATCH /finance/invoices/:id` | erp_app vẫn không có DELETE (0005); xoá dòng nháp chỉ qua `draft_order_delete`, `draft_invoice_lines_delete` (SECURITY DEFINER, tự kiểm tenant + nháp) |
| Hoá đơn lập tay `POST /finance/invoices { partnerId, ownerId?, lines }` (không `orderId`); `orderId` nhận cả mã client của đơn | như hoá đơn từ đơn: phát hành, bút toán, khoá kỳ |
| Xác nhận đơn nháp đã giữ số (dữ liệu chuyển sang) dùng lại số đó | |
| `GET /refs` (người dùng, khách, sản phẩm: mã ↔ id), `POST /partners` (thêm khách theo mã, gửi lại trả bản cũ), `?full=1` cho danh sách đơn/hoá đơn (kèm dòng, phiếu giao, phiếu thu), hàng chờ lập hoá đơn kèm dòng | |
| CORS cho giao diện ở nguồn khác: `ERP_CORS` (danh sách nguồn, `null` cho file://) | chỉ dev/demo; production đặt giao diện cùng nguồn |

## Đối tác: liên hệ, địa chỉ, ngân hàng (0013)
| Thành phần | Quy tắc | Mã |
|---|---|---|
| `partner` | thêm loại (công ty/cá nhân), điện thoại, website, `version`, dấu vết tạo/sửa; `roles` chỉ `customer`/`supplier`; MST duy nhất theo tenant; ngừng giao dịch (`active = false`) bắt buộc có lý do; không xoá | VV005, VV006 |
| `partner_contact` | nhiều người liên hệ, đúng một người chính (người đầu tiên tự là chính; đổi người chính chuyển cờ; ngừng liên hệ bỏ cờ chính) | |
| `partner_address` | loại `billing`/`shipping`/`office`, một địa chỉ mặc định mỗi loại; địa chỉ xuất hoá đơn mặc định được chép vào `partner.address` (dạng cũ giao diện và hoá đơn điện tử đọc) | |
| `partner_bank_account` | không trùng (ngân hàng, số tài khoản), một tài khoản mặc định mỗi tiền tệ | |
| `invoice_party` | ảnh chụp người mua (tên, MST, địa chỉ xuất hoá đơn, email, liên hệ) lúc phát hành, chỉ thêm; hoá đơn điện tử đọc từ đây, sửa hồ sơ về sau không đổi hoá đơn đã phát hành | VV001 |
| Đối tác ngừng giao dịch | không lên đơn bán, hoá đơn mới (hoá đơn nhập lịch sử vẫn được) | VV023 |

Mọi sửa đều gửi `version`; sửa trực tiếp bằng SQL không tăng version bị `guard_master_row` chặn (trigger dùng chung cho các danh mục sau). Thay đổi vào `audit_log` qua `audit_row_change`.

| Phương thức | Đường dẫn | Quyền |
|---|---|---|
| GET | `/api/v1/partners?q=&role=&active=&limit=` | viewer ở một module dùng đối tác (sales, finance, crm, procurement, inventory) |
| POST | `/api/v1/partners` `{ code, name, taxCode?, roles?, … }` (gửi lại cùng mã trả bản cũ, 200) | member |
| GET / PATCH | `/api/v1/partners/:id` (PATCH cần `version`; kèm `contacts`, `addresses`, `bankAccounts`) | viewer / member |
| POST / PATCH | `/api/v1/partners/:id/contacts[/:cid]`, `/addresses[/:cid]`, `/bank-accounts[/:cid]` | member |


## Hàng hoá: nhóm hàng, đơn vị, bảng giá (0014)
| Thành phần | Quy tắc | Mã |
|---|---|---|
| `product` | thêm loại (hàng/dịch vụ), nhóm hàng, mã vạch (duy nhất theo tenant), `sellable`/`purchasable`, mô tả, `version`, dấu vết; ngừng bán (`active = false`) bắt buộc có lý do; không xoá | VV005, VV006 |
| `product_category` | cây nhóm hàng, chặn vòng lặp cha–con | VV001 |
| `uom_conversion` | 1 đơn vị phụ = `factor` đơn vị cơ sở; không trùng đơn vị cơ sở của hàng | VV001 |
| `partner_group`, `price_list`, `price_list_item` | bảng giá theo tiền tệ, hiệu lực từ–đến, bậc số lượng (`min_qty`); một bảng mặc định đang dùng mỗi tiền tệ | |
| Dòng đơn bán / hoá đơn mới | không trỏ tới hàng đã ngừng hoặc `sellable = false` (hoá đơn nhập lịch sử vẫn được) | VV024 |

**Chọn giá** khi dòng không gửi `unitPrice` (hàm thuần `src/platform/pricing/resolve.js`, có unit test): bảng giá của đối tác > của nhóm đối tác > mặc định theo tiền tệ > giá niêm yết trên hàng. Bảng giá hết hạn, ngừng dùng hoặc sai tiền tệ bị bỏ qua; trong một bảng lấy bậc `min_qty` cao nhất mà số lượng đạt. Chứng từ ngoại tệ không có bảng giá thì dùng giá niêm yết như trước.

| Phương thức | Đường dẫn | Quyền |
|---|---|---|
| GET / POST | `/api/v1/products?q=&categoryId=&kind=&active=&sellable=` (q khớp tên, mã, mã vạch; POST gửi lại cùng mã trả bản cũ) | viewer / member |
| GET / PATCH | `/api/v1/products/:id` (kèm `uoms`, `prices`), PATCH cần `version` | viewer / member |
| POST / PATCH | `/api/v1/products/:id/uoms[/:cid]` | member |
| GET / POST / PATCH | `/api/v1/product-categories[/:id]`, `/api/v1/partner-groups[/:id]` | viewer / member |
| GET / POST / PATCH | `/api/v1/price-lists[/:id]` (POST kèm `items`), `/price-lists/:id/items[/:cid]` | viewer / member |
| PATCH | `/api/v1/partners/:id/pricing` `{ version, groupId?, priceListId? }` | member |
| GET | `/api/v1/price?productId=&partnerId=&qty=&currency=&date=` → `{ unitPrice, source }` | viewer |

## Kho và tồn kho (0015)
| Thành phần | Quy tắc | Mã |
|---|---|---|
| `warehouse` | kho đầu tiên tự là mặc định, một mặc định mỗi tenant; ngừng kho cần lý do và kho phải hết tồn; không xoá | VV005, VV006 |
| `stock_move` + `stock_move_line` | phiếu nhập (`receipt`, cần đơn giá), xuất (`issue`), chuyển kho (`transfer`), điều chỉnh (`adjust`, cần lý do, quyền manager, số lượng âm là hao hụt), đảo (`reversal`); chỉ thêm, không sửa, không xoá; ngày phải thuộc kỳ kế toán đang mở | VV001, VV004 |
| Hàng | chỉ hàng `goods` đang dùng vào kho; dịch vụ bị từ chối | VV024 |
| `stock_ledger` → `stock_balance` | số dư do trigger cộng từ sổ biến động nên luôn bằng tổng sổ; ứng dụng chỉ đọc; không âm tồn, xuất quá tồn rollback cả phiếu | VV025 |
| Giá vốn | bình quân gia quyền di động theo (kho, hàng), hàm thuần `src/platform/stock/cost.js` có unit test; xuất hết tồn lấy đúng toàn bộ giá trị còn lại; chuyển kho giữ nguyên giá trị | |
| Đảo phiếu | đảo đúng từng dòng sổ (cùng số lượng, cùng giá trị); một phiếu chỉ đảo một lần; phiếu đảo không đảo lại; hàng đã xuất hết thì không đảo được phiếu nhập | |
| Xuất theo phiếu giao | `business_settings.stock_on_delivery` (mặc định tắt). Bật thì consumer `inventory.issue-on-delivery` xuất các dòng hàng của phiếu giao từ kho mặc định; mỗi phiếu giao xuất một lần. Thiếu tồn thì sự kiện lỗi, thử lại, quá số lần thì vào hàng chết chờ nhập hàng rồi phát lại | VV025 |

`costing_method = periodic_avg` chưa hỗ trợ: hiện mọi tenant dùng bình quân di động. Quyền: module `inventory` (xem = viewer, lập phiếu = member, kho, điều chỉnh, đảo phiếu = manager).

| Phương thức | Đường dẫn | Quyền |
|---|---|---|
| GET / POST / PATCH | `/api/v1/warehouses[/:id]` (PATCH cần `version`) | viewer / manager |
| GET | `/api/v1/stock/balances?warehouseId=&productId=` (kèm `avg_cost`) | viewer |
| GET | `/api/v1/stock/card?productId=&warehouseId=` (thẻ kho: biến động và số dư luỹ kế) | viewer |
| GET / POST | `/api/v1/stock/moves?kind=&warehouseId=&productId=&from=&to=` · POST `{ kind, date?, warehouseId, toWarehouseId?, reason?, lines: [{ productId, qty, unitCost? }] }` (cần `Idempotency-Key`) | viewer / member |
| GET | `/api/v1/stock/moves/:id` | viewer |
| POST | `/api/v1/stock/moves/:id/reverse` `{ reason }` | manager |

## Hạch toán kho vào sổ cái (0016)
- Cờ `business_settings.stock_gl` (mặc định tắt). Chỉ đổi được khi chưa có phiếu kho (VV008).
- Khi bật, mỗi phiếu kho sinh bút toán tự động (`source_type = 'stock_move'`) trong cùng giao dịch: nhập kho Nợ 156 (theo từng mặt hàng) / Có 3388; xuất kho Nợ 632 / Có 156 theo giá bình quân; điều chỉnh thừa Có 3381, thiếu Nợ 1381; chuyển kho không có bút toán. Đảo phiếu sinh bút toán đảo của bút toán gốc.
- Ràng buộc COMMIT `stock_move_posted`: phiếu có giá trị mà thiếu bút toán hoặc lệch số tiền bị chặn (VV017). Kỳ đã khoá chặn phiếu kho.
- Quy tắc thuần ở `src/platform/accounting/posting.js` (`stockLines`), ghi sổ ở `server/src/modules/finance/ledger.ts` (`postStockMove`). Tài khoản theo `gl_posting_rule` (inventory, cogs, stock_offset, stock_gain, stock_loss) của từng bộ tài khoản.

## Giá vốn bình quân theo kỳ (0017)
- Áp dụng khi `business_settings.costing_method = 'periodic_avg'` (chọn lúc tạo tenant, không đổi sau khi có chứng từ). Trong tháng phiếu xuất vẫn ghi giá tạm (bình quân di động) để tồn và sổ cái luôn khớp.
- `POST /api/v1/stock/period-close {period: 'YYYY-MM'}` (quyền inventory manager, có Idempotency-Key) chốt giá vốn tháng: với từng (kho, hàng) tính bình quân tháng = (đầu kỳ + nhập − chuyển đi) / số lượng; mỗi kho lập một phiếu `revalue` (số lượng 0, `value_sign` ±1) đưa giá xuất về bình quân. Bật `stock_gl` thì phiếu sinh bút toán Nợ 156 / Có 632 (hoặc ngược lại). `GET` cùng đường dẫn liệt kê các kỳ đã chốt.
- Quy tắc: chỉ chốt kỳ đã kết thúc, chốt tuần tự từ kỳ đầu tiên có phiếu, một kỳ chốt một lần. Kỳ đã chốt không nhận phiếu kho mới và phiếu `revalue` không đảo được (VV026). Hàm thuần `periodClose` ở `src/platform/stock/cost.js`.
- Nhóm dòng sổ khi chốt: nhập (nhập kho, điều chỉnh tăng, chuyển đến), giữ giá (chuyển đi), xuất theo bình quân kỳ (xuất bán/giao hàng, hao hụt); phiếu đảo thừa hưởng nhóm của dòng gốc.

## Mua hàng (0018)
- Luồng: đơn mua nháp → gửi duyệt (từ `business_settings.po_approval_limit` trở lên chờ người có quyền manager, người lập không tự duyệt; hạn mức 0 = mọi đơn cần duyệt; `PUT /purchasing/settings`) → gửi nhà cung cấp → nhận hàng (`POST /purchasing/orders/:id/receipts`) → hoá đơn người bán (`/bills`) → trả tiền (`/purchasing/bills/:id/payments`, quyền manager). `GET /purchasing/payables` cho công nợ phải trả theo nhà cung cấp.
- Đối chiếu ba bên: `0 ≤ đã lập hoá đơn ≤ đã nhận ≤ đã đặt` trên từng dòng (hàm thuần `src/platform/purchasing/match.js`, CHECK `po_line_three_way` ở CSDL). Số hoá đơn người bán không trùng trong một nhà cung cấp. Hoá đơn lệch giá so với đơn được cho nhưng trả cờ `priceDiff`.
- Nhận hàng: dòng hàng hoá tạo phiếu nhập kho (giá theo đơn mua, kho của đơn hoặc kho mặc định), dòng dịch vụ chỉ ghi nhận đã nhận. Đơn đã nhận hàng không huỷ được; đơn quá nháp không sửa nội dung (VV027).
- Sổ cái: hoá đơn mua Nợ 3388 (hàng, khi `stock_gl` bật; tắt thì Nợ 156) hoặc 6427/6422 (dịch vụ) + Nợ 1331 / Có 331; trả tiền Nợ 331 / Có 111-112. Chênh lệch giá nhận và giá hoá đơn nằm lại ở 3388. CSDL chặn lúc COMMIT nếu thiếu bút toán (VV017).
- Lát đầu chỉ dùng tiền hạch toán của tenant (chưa ngoại tệ), chưa có yêu cầu mua và trả hàng. Vai trò người dùng demo: sales member (người mua), acct manager (duyệt, chi tiền).

## Tài sản cố định và công cụ dụng cụ (0019)
- Nhóm tài sản (`/assets/categories`: TSCĐ chọn tài khoản nguyên giá 211x/213x, công cụ luôn 242), sổ tài sản (`/assets/items`), chạy khấu hao (`POST /assets/runs {period}`), thanh lý (`POST /assets/items/:id/dispose`).
- Khấu hao đường thẳng theo tháng, tháng cuối nhận phần làm tròn (hàm thuần `src/platform/assets/depreciation.js`, test so khớp với module Assets ở giao diện). Chạy tuần tự từng tháng, mỗi tháng một lần, chỉ kỳ đã kết thúc; `UNIQUE (asset_id, period)` chặn khấu hao hai lần. Tài sản mới phải bắt đầu khấu hao sau tháng đã chạy gần nhất (chưa hỗ trợ hao mòn đầu kỳ).
- Sổ cái: TSCĐ Nợ 6424 / Có 2141 (2143 nếu nguyên giá thuộc 213), công cụ Nợ 6423 / Có 242; TT133 dùng 6422. Thanh lý: Nợ hao mòn + Nợ 811 (giá trị còn lại) / Có nguyên giá; công cụ Nợ 811 / Có 242; tiền thu Nợ 131 / Có 711; chi phí thanh lý Nợ 811 / Có 331. CSDL chặn lúc COMMIT nếu thiếu bút toán (VV017). Nguyên giá, kế hoạch và nhóm của tài sản không đổi sau khi đăng ký (VV028).
- Chưa làm: nghiệp vụ mua tài sản (ghi Nợ 211 từ hoá đơn mua), thuê bao, cấp phát, bảo trì, yêu cầu, chi phí bán hàng 641x, adapter http cho giao diện Assets.
