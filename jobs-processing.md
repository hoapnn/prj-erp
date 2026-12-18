# Jobs & processing — Vạn Vật Số ERP

Mô tả mọi tiến trình chạy ngầm hiện có: dịch vụ nền, sự kiện, phê duyệt, đánh số, thông báo, đồng bộ kênh liên lạc, và các việc theo lịch. Tài liệu này dùng để chuyển các tiến trình đó sang backend thật.

Hiện tại mọi thứ chạy **trong trình duyệt**. Không có job server, không có hàng đợi thật. Các sự kiện và dịch vụ được thiết kế với đúng tên và đúng ngữ nghĩa để có thể chuyển sang hàng đợi phía server.

## 1. Dịch vụ nền (`manifest.services`)

Component khai báo trong `services` của manifest được shell gắn cho **mọi module đã được tổ chức licence và bật**, bất kể ai đang đăng nhập. Lý do: sự kiện không được bỏ lỡ khi người nhận chưa mở module. Phần giao diện (`Provider`) chỉ gắn khi người dùng có vai trò trong module đó.

| Dịch vụ | Module | Nghe | Làm gì |
|---|---|---|---|
| `SalesService` | Sales | crm.deal.won, crm.quote.accepted | Tạo đơn bán nháp từ deal thắng hoặc báo giá được chấp nhận; báo cho người phụ trách |
| `FinanceService` | Finance | sales.order.delivered, finance.payments.request | Đưa đơn đã giao đủ vào hàng đợi lập hóa đơn; gửi thông báo; trả lời yêu cầu ảnh chụp thanh toán |
| `CommissionService` | CRM | finance.payment.recorded/deleted, finance.payments.snapshot | Ghi nhận tiền thực thu để tính hoa hồng cho người bán |
| `HrService` | HR | platform.approval.decided | Cập nhật trạng thái nghỉ phép/bảng lương theo quyết định; tạo phê duyệt cho đơn nghỉ đang chờ; lần đầu chạy tạo bảng lương mẫu và chấm công |
| `InventoryService` | Inventory | sales.order.delivered, platform.approval.decided | Xuất kho một lần cho mỗi đơn đã giao; tạo phê duyệt cho kiểm kê đang chờ; cập nhật chứng từ theo quyết định; báo mặt hàng xuống mức đặt lại |
| `ProcurementService` | Purchasing | platform.approval.decided, inventory.catalog.snapshot, inventory.receipt.posted, inventory.stock.low, finance.bills.snapshot, procurement.bills.request | Tạo phê duyệt cho đơn mua chờ duyệt và yêu cầu mua; áp quyết định; lưu danh mục hàng/kho từ Kho; gắn số phiếu nhập GR- vào lần nhận hàng; báo người mua khi hàng xuống mức đặt lại; cập nhật số đã trả của hóa đơn mua; gửi danh sách hóa đơn mua cho Finance khi khởi động |
| `InventoryService` (bổ sung) | Inventory | procurement.receipt.posted, inventory.catalog.request | Ghi phiếu nhập GR- một lần cho mỗi lần nhận hàng của Mua hàng (`received[]`); gửi danh mục hàng và kho (kèm tồn) khi khởi động, khi được hỏi và khi thay đổi |
| `FinanceService` (bổ sung) | Finance | procurement.bill.recorded, procurement.bills.snapshot | Ghi hóa đơn mua vào công nợ phải trả (idempotent theo id); trả lại số đã trả `finance.bills.snapshot` |
| `ProjectsService` | Projects | platform.approval.decided, crm.deals.snapshot, crm.deal.created/moved/won, sales.orders.snapshot, sales.order.created/confirmed/delivered, procurement.bills.snapshot, procurement.bill.recorded, platform.reset | Tạo phê duyệt cho bảng giờ đã nộp (người duyệt = quản lý dự án); áp quyết định (duyệt: giờ được duyệt; từ chối: giờ trở lại nháp); lưu danh sách deal, đơn bán, hóa đơn mua để gắn vào dự án; báo khi deal thắng; gắn đơn bán mới vào dự án của deal; khi khởi động hỏi crm.deals.request, sales.orders.request, procurement.bills.request |
| `DocsService` | Documents | platform.approval.decided, crm.deals.snapshot, crm.deal.created/moved/won, sales.orders.snapshot, sales.order.created, projects.projects.snapshot, projects.project.created, hr.contracts.snapshot, platform.reset | Tạo phê duyệt cho tài liệu đang chờ duyệt (`ap-docs-<doc>-v<n>`, làm lại nếu thiếu); áp quyết định (Approved hoặc Changes asked, giữ lịch sử); báo chủ sở hữu một lần khi tài liệu hết hạn trong 45 ngày; lưu danh sách deal, đơn bán, dự án, hợp đồng lao động để liên kết; khi khởi động hỏi crm.deals.request, sales.orders.request, projects.projects.request, hr.contracts.request |
| `AssetsService` | Assets | platform.approval.decided, procurement.bills.snapshot, procurement.bill.recorded, hr.contracts.snapshot, docs.document.linked/unlinked/created/deleted, docs.assets.snapshot, assets.assets.request, assets.journal.request, platform.reset | Tạo lại phê duyệt yêu cầu (`ap-asset-req-<id>`) và thanh lý (`ap-asset-disp-<id>`) còn thiếu; áp quyết định (thanh lý được duyệt thì ghi sổ và phát assets.disposal.posted); cập nhật thuê bao đến hạn (tự gia hạn, hết hạn, kết thúc khi đã huỷ); nhắc một lần: gia hạn thuê bao (chủ sở hữu), thuê bao vừa kết thúc, bảo hành và bảo trì sắp đến (người giữ tài sản), người sắp nghỉ còn giữ tài sản/seat (và phát assets.return.due); lưu hóa đơn mua (kèm dòng), hợp đồng lao động, tài liệu gắn tài sản; khi khởi động hỏi procurement.bills.request, hr.contracts.request, docs.assets.request và gửi assets.assets.snapshot, assets.journal.snapshot |
| `FinanceService` (bổ sung 2) | Finance | assets.journal.snapshot, assets.period.posted, assets.period.reopened, assets.disposal.posted | Giữ nhật ký chi phí tài sản (các kỳ khoá sổ và thanh lý) để hiện trên tổng quan Finance; báo khi có kỳ mới |
| `CrmDealsService` | CRM | crm.deals.request | Đọc bản lưu của CRM và trả crm.deals.snapshot (id, tên, công ty, giai đoạn, người phụ trách) |
| `SalesService` (bổ sung) | Sales | sales.orders.request | Phát sales.orders.snapshot (số, khách, deal, trạng thái, tiền chưa VAT và có VAT) khi khởi động, khi được hỏi và khi đơn thay đổi |
| `platform.reset` (lắng nghe trong store, không phải dịch vụ) | Sales, Finance, HR, Inventory, CRM | platform.reset | Đưa store của module về dữ liệu mẫu |
| CRM store: `platform.approval.decided` | CRM | platform.approval.decided | Cập nhật chiết khấu báo giá theo quyết định |

## 2. Bus sự kiện (`platform/events.js`)

- `publish(name, payload)` gọi đồng bộ mọi người nghe đã đăng ký theo tên, mẫu `*` hoặc tiền tố `module.*`.
- `useEvent(pattern, handler)` đăng ký trong vòng đời component; handler luôn là bản mới nhất.
- Nhật ký gần nhất giữ tối đa 200 sự kiện (`recentEvents()`).
- Payload luôn có `tenantId`. Mọi người nghe **phải bỏ qua sự kiện của tenant khác**.

### Danh mục sự kiện

| Sự kiện | Phát bởi | Người nhận | Payload chính |
|---|---|---|---|
| crm.contact.created, crm.deal.created, crm.deal.moved | CRM | — | deal / contact |
| crm.deal.won | CRM | SalesService | deal |
| crm.quote.accepted | CRM | SalesService | quote |
| sales.order.created, sales.order.confirmed | Sales | — | order |
| sales.order.delivered | Sales (khi giao đủ) | FinanceService, InventoryService | `order` (lines có `delivered`) |
| finance.invoice.issued, finance.invoice.paid | Finance | — | invoice |
| finance.payment.recorded, finance.payment.deleted | Finance | CommissionService | `payment` (có `net` không VAT) |
| finance.payments.request | CRM (Commission) | Finance | — (Finance trả lời bằng snapshot) |
| finance.payments.snapshot | Finance (khi mở và khi có yêu cầu) | CommissionService | danh sách thanh toán |
| hr.payroll.paid | HR | — | run bảng lương |
| inventory.stock.low | Inventory | — | item |
| inventory.catalog.request / inventory.catalog.snapshot | Purchasing / Inventory | Inventory / Purchasing | items (id, code, name, unit, cost, reorder, onHand), warehouses |
| procurement.po.submitted, procurement.po.sent | Purchasing | — | po |
| procurement.receipt.posted | Purchasing (nhận hàng) | InventoryService | `receipt` {id, po, poNumber, vendorName, warehouse, date, lines [{item, qty, cost}]} |
| inventory.receipt.posted | Inventory | ProcurementService | receiptId, moveId, number (GR-) |
| procurement.bill.recorded | Purchasing | FinanceService | `bill` {id, number, vendorInvoice, po, vendor, currency, date, dueDate, net, vat, total} |
| procurement.bills.request / procurement.bills.snapshot | Finance / Purchasing | Purchasing / Finance | danh sách hóa đơn mua |
| finance.bill.payment.recorded, finance.bills.snapshot | Finance | ProcurementService | payment; `paid` {billId: số đã trả} |
| crm.deals.request / crm.deals.snapshot | Projects / CRM | CRM / Projects | deals (id, name, company, stage, owner, close) |
| sales.orders.request / sales.orders.snapshot | Projects / Sales | Sales / Projects | orders (id, number, company, partner, deal, status, currency, net, total) |
| projects.project.created, projects.project.status | Projects | — | project (id, number, code, name, status, client, deal, orders, manager, dates, budget) |
| projects.task.completed, projects.milestone.reached | Projects | — | task / milestone, project |
| projects.timesheet.submitted, projects.timesheet.approved | Projects | — | sheet {id, project, user, week, status}, hours |
| projects.expense.recorded | Projects | — | expense {id, project, date, description, amount, currency} (để Finance dùng sau) |
| projects.projects.request / projects.projects.snapshot | Documents / Projects | Projects / Documents | projects (id, code, name, client, clientName, status) |
| hr.contracts.request / hr.contracts.snapshot | Documents / HR | HR / Documents | contracts (user, contract, contractEnd) — không có lương |
| docs.document.created, docs.document.shared, docs.document.linked, docs.document.deleted | Documents | — | document (id, number, name, category, status, version, owner, folder, links, expires) |
| docs.document.approved, docs.document.rejected, docs.review.submitted, docs.document.expiring, docs.version.added | Documents | — | document, version, by / approvers / days |
| assets.assets.request / assets.assets.snapshot | Documents / Assets | Assets / Documents | assets (id, code, name, kind, category, status, holder, dept, location, cost) |
| docs.assets.request / docs.assets.snapshot, docs.document.unlinked | Assets / Documents | Documents / Assets | documents (id, number, name, status, assets[]) |
| assets.journal.request / assets.journal.snapshot, assets.period.posted, assets.period.reopened, assets.disposal.posted | Finance / Assets | Assets / Finance | runs (id, number, period, total, entries [debit, credit, amount]); disposals (number, date, asset, nbv, proceeds, gain) |
| assets.asset.registered/assigned/returned/lost, assets.subscription.*, assets.seat.*, assets.request.*, assets.maintenance.done, assets.count.closed, assets.return.due | Assets | — | asset facts, handover {number, type, user, from, date}, subscription, request, user + assets + seats |
| platform.approval.decided | Platform | CRM, HR, Inventory, Purchasing, Projects, Documents, Assets | `approval` (status, decidedBy, payload) |
| platform.reset | Platform | Sales, Finance, HR, Inventory, CRM | — |

## 3. Phê duyệt như một tiến trình

Vòng đời: `pending` → `approved` / `rejected` / `withdrawn`.

1. Module tạo yêu cầu (`dispatch approval/add`) với `module`, `resource`, `requester`, `approvers` (tuỳ chọn), `payload` (id chứng từ), `ref` (trang và tham số để mở lại).
2. Yêu cầu hiện trên Home và trong trang module. Chỉ người có `approve` và thuộc `approvers` (nếu có) mới quyết định được; người gửi không tự duyệt.
3. Quyết định: `approval/decide` → sự kiện `platform.approval.decided` → module cập nhật chứng từ theo `payload`.
4. Rút đơn: `approval/withdraw`, không phát sự kiện, không thông báo.
5. Module phải **tự tạo lại** yêu cầu còn thiếu khi khởi động (idempotent theo id `ap-<module>-<chứng từ>`). Ví dụ: `ap-hr-<leave>`, `ap-inv-<move>`.

Các luồng đang dùng: chiết khấu báo giá CRM (`ap-…`), đơn nghỉ phép (`ap-hr-…`), bảng lương (resource `payroll`), kiểm kê kho (resource `stock`, kind `stock.count`), đơn mua vượt ngưỡng (`ap-proc-<po>`, resource `orders`, kind `procurement.po`), yêu cầu mua (`ap-proc-<pr>`, resource `requests`, kind `procurement.request`), bảng giờ dự án (`ap-proj-<sheet>`, resource `timesheets`, kind `projects.timesheet`, approvers = quản lý dự án), duyệt tài liệu (`ap-docs-<doc>-v<n>`, resource `approvals`, kind `docs.review`, approvers = người duyệt được chọn), yêu cầu cấp tài sản (`ap-asset-req-<id>`, resource `requests`, kind `assets.request`, approvers = trưởng phòng gần nhất), thanh lý tài sản (`ap-asset-disp-<id>`, resource `disposals`, kind `assets.disposal`, approvers = người có quyền duyệt thanh lý trừ người đề nghị).

## 4. Đánh số chứng từ (`takeCode`)

- Mỗi tenant có bộ đếm theo `sequences` của từng module (prefix, pad, `next`), lưu trong store chung.
- Lấy số bằng `md.takeCode(key)`; bộ đếm tăng ngay khi lấy. Hủy chứng từ nháp không trả lại số.
- **Khoá phải duy nhất toàn hệ thống.** Hiện có: `order`, `delivery` (Sales); `invoice`, `receipt` (Finance); `stock-receipt`, `stock-issue`, `stock-transfer`, `stock-count` (Kho); `po`, `po-request`, `po-bill` (Mua hàng); `project` (Dự án); `payment-out` (Finance, phiếu chi); `document` (Tài liệu); `asset`, `asset-sub`, `asset-handover`, `asset-return`, `asset-request`, `asset-disposal`, `asset-count`, `asset-maint`, `asset-dep` (Tài sản); các khoá của CRM và Admin.
- Khi chuyển sang server: bộ đếm phải nằm trong DB với khoá `UPDATE … RETURNING` (hoặc sequence), không tăng ở client.

## 5. Xử lý tồn kho và giá vốn (đồng bộ bên trong module)

- **Tồn kho không lưu**: `stockMap(moves)` cộng dồn từ mọi chứng từ `posted`. Chứng từ `pending` và `rejected` không tính.
- **Giá vốn bình quân** tính lại khi nhập kho: `(tồn cũ × giá cũ + nhập × giá nhập) / (tồn cũ + nhập)`, làm tròn đồng.
- **Idempotent:** `issued[]` lưu id các đơn đã xuất kho; `received[]` lưu id các lần nhận hàng của Mua hàng; sự kiện lặp lại không ghi thêm.
- **Nhận hàng từ đơn mua:** giá vốn gửi sang là đơn giá sau chiết khấu, chưa VAT, quy về tiền tệ tổ chức theo tỷ giá trong business settings.
- **Xuất kho từ Sales** được phép âm tồn (`allowShort`) để không chặn việc giao hàng; mặt hàng âm sẽ báo ở tổng quan.

## 6. Thông báo

- `useNotifications(module).add({kind, title, page, params, to})` ghi vào `state.notifications`.
- Thông báo được gắn chuông trên topbar và trong Home. Khi có server: đẩy thông báo theo người nhận (`to`), không gửi cho mọi người.

## 7. Tích hợp kênh liên lạc (CRM)

- `services/messaging/index.js` chọn adapter: **mock** (mặc định, trong trình duyệt) hoặc **http** khi đặt `VITE_API_URL`.
- Adapter http: REST để gửi tin, lấy hội thoại; **SSE** để nhận tin và trạng thái gửi; webhook từ nền tảng vào backend.
- Chi tiết hợp đồng và quy định từng nền tảng (khung 24h Zalo, 48h Messenger, mẫu tin WhatsApp…) xem `docs/INTEGRATIONS.md`.
- Đây là tiến trình nặng nhất khi chuyển sang server: cần worker nhận webhook, hàng đợi gửi lại khi lỗi, và xử lý giới hạn tốc độ của từng nền tảng.

## 8. Migration dữ liệu khi tải (`cleanErp` trong platform store)

Chạy mỗi lần tải store, không phải job định kỳ:
- Module chuyển từ `built: false` sang `built: true` được coi là mới, người dùng được cấp quyền mặc định.
- Vai trò tuỳ chỉnh được giữ; vai trò có sẵn lấy từ phiên bản hiện hành.
- Các dữ liệu từ bản cũ không hợp lệ bị bỏ qua thay vì làm hỏng store.
Khi có server, bước này chuyển thành migration có số phiên bản.

## 8b. Job thu phí tenant (`platform/BillingJobs.jsx`, `planJobs` trong `platform/billing.js`)

Chạy mỗi khi dữ liệu đổi, theo ngày tính phí `vvs.asOf` (chỉ tiến lên, giả lập ở Portal → System). Idempotent: chạy lại cùng ngày không tạo gì mới.
Thứ tự: nhắc dùng thử (7 và 1 ngày) → hết dùng thử: hoá đơn đầu tiên → hoá đơn đầu kỳ (bù các kỳ bị lỡ) → nhắc nợ 3/7/14 ngày → trễ 30 ngày: khoá chỉ xem
(trừ khi đang gia hạn) → trả đủ: mở lại (chỉ khi khoá do thu phí) → đồng bộ trạng thái subscription. Khi có server: chạy hằng ngày lúc 00:30 theo giờ VN.

## 9. Các việc theo lịch (chưa có, cần khi có server)

Hiện không có việc nào chạy theo giờ. Ngày "hôm nay" là hằng số demo (`TODAY_ISO`). Khi có backend cần các job sau:

| Job | Tần suất gợi ý | Nội dung |
|---|---|---|
| Đánh dấu hóa đơn quá hạn | hằng ngày | chuyển trạng thái, thông báo kế toán |
| Nhắc hợp đồng sắp hết hạn | hằng ngày | HR: hợp đồng còn 75 ngày; thông báo HR |
| Nhắc báo giá hết hiệu lực | hằng ngày | CRM: `quoteValidDays` |
| Tổng hợp tồn dưới mức đặt lại | hằng ngày | Kho: gửi một thông báo tổng hợp thay vì từng mặt hàng |
| Chốt bảng lương | theo tháng | tạo bảng lương nháp đầu tháng, nhắc chi trả cuối tháng |
| Cộng dồn ngày phép và chấm công | theo tháng | HR: tính lại số ngày phép còn lại |
| Thu hồi phê duyệt quá hạn | hằng ngày | đưa về chờ hoặc tự huỷ theo chính sách |
| Đồng bộ kênh liên lạc | liên tục | xem mục 7 |
| Dọn nhật ký audit | theo chính sách lưu trữ | giữ tối thiểu theo quy định |

## 10. Quy tắc khi chuyển sang server

1. Mỗi dịch vụ nền → một consumer của hàng đợi, cùng tên sự kiện.
2. Mọi consumer phải idempotent (dùng khoá: id đơn, id chứng từ, `issued[]`).
3. Phát sự kiện **sau khi** ghi DB thành công (outbox), không phát trước.
4. Không để client quyết định số chứng từ, giá vốn hay tồn kho; server tính.
5. Kiểm tra quyền và `approvers` ở server, không chỉ ẩn nút ở giao diện.
6. Giữ nguyên tên sự kiện và cấu trúc payload đã nêu ở mục 2.

## 11. Kiểm chứng

- `erp_inv.py`, `erp_hr.py`, `erp_finance.py`, `erp_sales.py`, `erp_crm3.py` và các suite khác trong `/home/claude/tools` kiểm tra luồng trên, gồm cả phê duyệt, Sales → Kho, và Sales → Finance.
- Sau mỗi thay đổi về sự kiện hoặc khoá đánh số, chạy lại toàn bộ suite: lần trước, khoá `receipt` trùng nhau đã làm hỏng số phiếu thu của Finance và chỉ phát hiện nhờ suite Finance.
