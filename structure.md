# Structure — Vạn Vật Số ERP

Bản đồ cấu trúc mã nguồn: thư mục nào làm gì, module nằm ở đâu, dữ liệu lưu ở đâu, và quy tắc phụ thuộc.
Đọc cùng `spec.md` (nghiệp vụ) và `handoff.md` (trạng thái hiện tại).

## 1. Cây thư mục

```
vanvatso-erp/
  index.html                  điểm vào Vite
  package.json                scripts: dev, build*, check, lint, test, test:e2e, test:legacy, verify
  vite.config.js              build thường, build một file (single), build micro-frontend (shared/module)
  vitest.config.js            unit test (tests/unit)
  playwright.config.js        E2E (tests/e2e), dự án desktop 1512 và phone 390
  eslint.config.js            lint: tên chưa định nghĩa, thứ tự hook
  scripts/check-boundaries.mjs  kiểm tra quy tắc phụ thuộc (npm run check)
  .github/workflows/          ci.yml (lint, check, unit, build, E2E), pages.yml (deploy demo)
  tests/
    unit/                     Vitest: quy tắc tiền, thuế, kho, khấu hao, thu phí, đồng hồ demo
    e2e/                      Playwright JS: smoke và quét mọi trang
    legacy/                   bộ test Python theo module (chạy tay hoặc Run workflow)
  PROGRESS.md                 nhật ký tiến độ theo phase + quyết định đã chốt
  README.md                   hướng dẫn chạy và trang của bản CRM gốc
  docs/
    ARCHITECTURE.md           kiến trúc platform/module, sự kiện, build
    I18N.md                   cách bật EN/VI/ZH
    INTEGRATIONS.md           hợp đồng backend kênh liên lạc (REST, SSE, webhook, từng nền tảng)
    ACCOUNTING.md             sổ cái kép, hệ thống tài khoản TT200/TT133
    EINVOICE.md               lớp adapter hoá đơn điện tử
  server/                     backend (Fastify + TypeScript + PostgreSQL/RLS): lát Bán hàng → Hoá đơn → Thu tiền, xem server/README.md
  src/
    main.jsx                  khởi động React
    index.css                 Tailwind + biến màu theme
    assets/brand/             logo Vạn Vật Số (64/128/256 webp)
    shell/                    lớp ERP chung: đăng nhập, Home, tài khoản, console vận hành, sidebar, thông báo
    platform/                 lõi dùng chung cho mọi module (không chứa nghiệp vụ)
    ui/                       bộ UI dùng chung (Drawer, Kpi, LinesEditor, charts, Toasts…)
    modules/                  mỗi phân hệ một thư mục, có manifest.jsx
      index.js                danh sách module được build vào bản host
      crm/                    CRM
      sales/                  Bán hàng
      finance/                Tài chính (hóa đơn, thanh toán, công nợ)
      hr/                     Nhân sự (hồ sơ, nghỉ phép, chấm công, bảng lương)
      inventory/              Kho (hàng hóa, kho, chứng từ kho, kiểm kê)
      procurement/            Mua hàng (yêu cầu mua, đơn mua, nhà cung cấp, nhận hàng, hóa đơn mua)
      projects/               Dự án (dự án, nhiệm vụ kanban/danh sách, mốc, timesheet, ngân sách và chi phí)
      docs/                   Tài liệu (thư mục, tệp và phiên bản, thẻ, chia sẻ, liên kết bản ghi, duyệt)
      assets/                 Tài sản (TSCĐ, CCDC, thuê bao, bàn giao/thu hồi, bảo trì, kiểm kê, khấu hao, thanh lý)
      admin/                  Quản trị (người dùng, tổ chức, vai trò, licence, bảo mật, audit)
```

## 2. Lớp platform (`src/platform/`)

| File | Vai trò |
|---|---|
| `data/erp.js` | Dữ liệu mẫu của tổ chức vvs: MODULES (licence, màu, built), PERMISSIONS (tài nguyên và hành động theo module), ROLES (vai trò theo module, có `scope`), USERS (`access: {module: roleId}`), DEPARTMENTS, SECURITY, AUDIT |
| `data/tenants.js` | Danh sách tenant (vvs, anphu, minhlong, hoabinh) và gói licence |
| `data/masterdata.js` | Dữ liệu chung của mỗi tenant: đối tác, sản phẩm, nhà cung cấp, cấu hình kinh doanh, số chứng từ |
| `data/vn.js` | Dữ liệu Việt Nam (tỉnh/thành, mã số thuế…) |
| `store.jsx` | Store gốc (tenant, directory, master data, approvals, notifications, tasks, audit, ui) + `useAccess`, `useApprovals`, `useMasterData`, `useNotifications`, `useAudit`, `useUi` |
| `access.js` | `access.can(module, resource, action)`, `role(module)`, `scopeFor` |
| `registry.js` | `defineModule(...)`: chuẩn hoá manifest (id, nav, pages, services, slots, useBadges, useSearch, seed) |
| `router.js` | Router hash `#/<module>/<page>/<id>`; `#/<module>` là trang chủ của module |
| `events.js` | Bus sự kiện trong trình duyệt: `publish(name, payload)`, `useEvent(pattern, handler)` |
| `i18n/` | `useI18n()`, từ điển theo locale và namespace (`locales/en/*.js`, `locales/vi/*.js`); phân hệ có `messages.js` + `messages.vi.js` |
| `themes.js` | Bảng theme màu theo module (emerald, indigo, ocean, teal, clay, violet, sand, rose, graphite) |
| `clock.js` | Nơi duy nhất khai báo ngày demo: `DEMO_DATE`, `TODAY_ISO`, `QUARTER_START/END`, `demoAt`, `demoNow` |
| `people.js`, `format.js` | Tra cứu người; định dạng tiền/ngày (`format.js` re-export `TODAY_ISO` từ clock) |
| `billing.js` | Quy tắc thu phí tenant, hàm thuần (báo giá, proration, hoá đơn kỳ, job nhắc nợ, khoá/mở) |
| `contracts.ts` | Hợp đồng kiểu cho manifest module |

## 3. Shell (`src/shell/`)

- `App.jsx`: chọn module theo hash, chạy `services` của mọi module được bật (kể cả khi người dùng khác đăng nhập), bọc `Provider` của module.
- `Login.jsx`: chọn người demo; `Home.jsx`: launcher module, việc cần duyệt, tác vụ, tìm kiếm chéo module.
- `Sidebar.jsx`: menu theo `module.nav` và quyền; `NotificationBell.jsx`, `AppSwitcher.jsx`, `Account.jsx`, `Console.jsx` (vận hành tenant và licence).

## 4. Các module

Mỗi module có cấu trúc giống nhau: `manifest.jsx`, `messages.js` (từ điển EN), `data/seed.js`, `store.jsx` (zustand, persist theo tenant), `components/Topbar.jsx`, `pages/`.

Quy tắc thuần (không React, không storage, có unit test): `ui/lines.js` (dòng chứng từ, VAT), `finance/logic.js` (số dư hoá đơn/hoá đơn mua, tuổi nợ), `inventory/logic.js` (tồn kho, giá vốn bình quân), `hr/data/calc.js` (lương, thuế TNCN, ngày công, phép), `assets/logic.js` (khấu hao, thuê bao, khoá sổ, bút toán), `platform/billing.js`, `platform/einvoice/` (hoá đơn điện tử: mô hình chuẩn, số tiền bằng chữ, adapter mock; xem `docs/EINVOICE.md`), `platform/accounting/` (hệ thống tài khoản TT200/TT133, sổ cái kép, bảng cân đối số phát sinh, kết chuyển; xem `docs/ACCOUNTING.md`).

| Module | Store (localStorage) | Trang chính | Sự kiện nghe | Sự kiện phát |
|---|---|---|---|---|
| CRM | `vvs-crm-v2:<tenant>` (store riêng, reducer) | Dashboard, Inbox, Contacts, Companies, Deals, Tasks, Calendar, Reports, Commission, Settings, Integrations, Help | crm.deals.request | crm.contact.created, crm.deal.created/moved/won, crm.quote.accepted, crm.deals.snapshot |
| Sales | `vvs-sales-v1:<tenant>` | Overview, Orders, Deliveries, Price list, Customers | crm.deal.won, crm.quote.accepted, sales.orders.request | sales.order.created/confirmed/delivered, sales.orders.snapshot |
| Finance | `vvs-finance-v1:<tenant>` | Overview, Invoices, Payments, Receivables, Payables | sales.order.delivered, procurement.bill.recorded, procurement.bills.snapshot | finance.invoice.issued/paid, finance.payment.recorded/deleted, finance.payments.snapshot, finance.bill.payment.recorded, finance.bills.snapshot, procurement.bills.request |
| HR | `vvs-hr-v1:<tenant>` | Overview, Employees, Leave, Attendance, Payroll | platform.approval.decided | hr.payroll.paid |
| Inventory | `vvs-inventory-v1:<tenant>` | Overview, Items, Stock, Documents, Stock counts | sales.order.delivered, procurement.receipt.posted, inventory.catalog.request, platform.approval.decided | inventory.stock.low, inventory.receipt.posted, inventory.catalog.snapshot |
| Purchasing | `vvs-procurement-v1:<tenant>` | Overview, Requests, Purchase orders, Vendors, Vendor bills | platform.approval.decided, inventory.catalog.snapshot, inventory.receipt.posted, inventory.stock.low, finance.bills.snapshot, procurement.bills.request | procurement.po.submitted/sent, procurement.receipt.posted, procurement.bill.recorded, procurement.bills.snapshot, inventory.catalog.request |
| Projects | `vvs-projects-v1:<tenant>` | Overview, Projects, Project (overview, tasks, milestones, time, budget), My tasks, Timesheets | platform.approval.decided, crm.deals.snapshot, crm.deal.created/moved/won, sales.orders.snapshot, sales.order.created/confirmed/delivered, procurement.bills.snapshot, procurement.bill.recorded | projects.project.created/status, projects.task.completed, projects.milestone.reached, projects.timesheet.submitted/approved, projects.expense.recorded, crm.deals.request, sales.orders.request, procurement.bills.request |
| Documents | `vvs-docs-v1:<tenant>` | Overview, Library, Document, Reviews | platform.approval.decided, crm.deals.snapshot, crm.deal.created/moved/won, sales.orders.snapshot, sales.order.created, projects.projects.snapshot, projects.project.created, hr.contracts.snapshot | docs.document.created/shared/linked/approved/rejected/expiring/deleted, docs.version.added, docs.review.submitted, crm.deals.request, sales.orders.request, projects.projects.request, hr.contracts.request |
| Assets | `vvs-assets-v1:<tenant>` | Overview, Asset register, Asset, Subscriptions, Subscription, People, Requests, Maintenance, Stock counts, Period close, Reports, Settings | platform.approval.decided, procurement.bills.snapshot, procurement.bill.recorded, hr.contracts.snapshot, docs.document.linked/unlinked/created/deleted, docs.assets.snapshot, assets.assets.request, assets.journal.request | assets.asset.registered/assigned/returned/lost, assets.subscription.registered/renewed/expired/cancelled, assets.seat.assigned/revoked, assets.request.submitted/approved/rejected, assets.disposal.posted, assets.maintenance.done, assets.count.closed, assets.period.posted/reopened, assets.return.due, assets.assets.snapshot, assets.journal.snapshot, procurement.bills.request, hr.contracts.request, docs.assets.request |
| Admin | dữ liệu trong `vvs-platform-v2` | Overview, Users, Org, Roles, Modules, Plan & billing, Security, Audit, Business, Integrations | — | platform.reset |
| Portal VVS (chỉ nhân sự VVS) | `vvs-portal-v1:<tenant>` (licence on-premise, góp ý); dữ liệu thu phí trong `vvs-platform-v2` → `vvs` | Overview, Organizations, Organization, Plans & prices, Subscriptions, Invoices, Licences, VVS staff, System, Operations audit | platform.reset | — (ghi audit vận hành qua platform) |

Thu phí tenant: dữ liệu `state.vvs` (`platform/data/vvs.js`), logic thuần `platform/billing.js`, job `platform/BillingJobs.jsx` (shell gắn cả khi chưa đăng nhập), hook `useVvs()` (portal) và `useBilling()` (trang Plan & billing của tenant). Tenant bị khoá: `access.readOnly`, `can()` chỉ cho view/export.

Lưu ý: CRM giữ store riêng (reducer), các module mới dùng zustand persist. Platform lưu `vvs-platform-v2`; bản cũ `vvs-erp-v1` chỉ còn để đọc khi di chuyển dữ liệu.

## 5. Quy tắc phụ thuộc (kiểm tra bằng `npm run check`)

1. Module không import module khác. Giao tiếp qua sự kiện, approvals, slots và dữ liệu chung ở platform.
2. `platform/` và `ui/` không import module hay shell.
3. Shell chỉ import manifest của module, không import store hay trang bên trong.

Chạy trong CI trên mọi PR.

## 6. Build

| Lệnh | Kết quả |
|---|---|
| `npm run dev` | Chạy thử ở cổng 5173 |
| `npm run build` | `dist/` (host micro-frontend, import map cho React và `@vvs/*`) |
| `npm run build:single` | `dist-single/index.html`, một file, dùng để publish artifact |
| `npm run build:shared` | Thư viện dùng chung cho module từ xa |
| `MODULE=<id> npm run build:module` | Module riêng (`dist/modules/<id>/index.js` và `style.css`) |
| `npm run build:all` | Tất cả: shared, host, crm, sales, finance, hr, inventory, procurement, projects, docs, assets, admin |

Host đọc `dist/modules.remote.json` để nạp module từ xa, dạng `[{"id":"hr","url":"./modules/hr/index.js"}]`.
Lưu ý: file này được tạo tay khi thử nghiệm, không do build sinh ra. Khi triển khai, cần liệt kê đủ các module.

## 7. Kiểm thử

Tất cả nằm trong repo, thư mục `tests/`. Xem `tests/README.md`.
