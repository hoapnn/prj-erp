# Spec — Vạn Vật Số ERP

Đặc tả nghiệp vụ và yêu cầu của sản phẩm. Mô tả *cái gì* và *tại sao*; cấu trúc kỹ thuật xem `structure.md`, tiến độ xem `PROGRESS.md`.

## 1. Mục tiêu

Xây một ERP SaaS đa tổ chức (multi-tenant) cho doanh nghiệp Việt Nam, bắt đầu từ CRM và mở rộng thành các phân hệ liền mạch: Bán hàng → Tài chính → Nhân sự → Kho → Mua hàng → Dự án → Tài liệu → Tài sản, cùng portal thu phí tenant của Vạn Vật Số. Mọi phân hệ dùng chung một khung giao diện, một hệ thống quyền và phê duyệt, một bộ số chứng từ.

Hiện tại là **frontend với dữ liệu mẫu**, chưa có backend. Mọi trạng thái nằm trong localStorage của trình duyệt.

## 2. Đối tượng sử dụng

| Vai trò tổ chức | Quyền chính |
|---|---|
| Quản trị tổ chức (org-admin) | Người dùng, phòng ban, vai trò, licence, bảo mật, thông tin kinh doanh |
| Vận hành Vạn Vật Số (operator) | Console: tạo tenant, bật module, cấp seat, mở tenant với quyền quản trị |
| Người dùng theo phân hệ | Quyền theo vai trò từng module (xem, tạo, sửa, xoá, duyệt) |

## 3. Tenant, licence và người dùng

- Mỗi tenant có thư mục nhân sự, dữ liệu chung (đối tác, sản phẩm, nhà cung cấp, cấu hình kinh doanh) và store riêng cho từng module.
- Gói: Starter, Business, Enterprise (Enterprise không giới hạn seat). Trạng thái tenant: active, trial, suspended.
- Module được bật theo licence và có số seat. Module vừa được phát hành sẽ cấp quyền mặc định cho người đã có sẵn (migration khi tải dữ liệu).
- Đăng nhập theo lời mời (invite-only), một người thuộc một tổ chức. Có MFA theo chính sách (tắt, chỉ quản trị, tất cả).
- Phạm vi dữ liệu (scope) của vai trò: `all` (toàn công ty), `team` (tuyến báo cáo), `department`, `own` (chỉ của mình).

## 4. Quyền, phê duyệt và kiểm soát

- Quyền theo `module → tài nguyên → hành động` (view, create, edit, delete, approve, export…). Vai trò là tập quyền có phạm vi.
- Hàm kiểm tra quyền ở mọi nơi: nút ẩn/hiện, trang không đủ quyền chuyển về Home, dữ liệu lọc theo scope.
- **Phê duyệt dùng chung:** một yêu cầu có `requester`, `module`, `resource`, `approvers` (tuỳ chọn), trạng thái pending/approved/rejected/withdrawn. Người có quyền `approve` và thuộc `approvers` mới quyết định được; người gửi không tự duyệt.
  - Hộp phê duyệt hiện trên Home và trong từng phân hệ.
  - Quyết định phát sự kiện `platform.approval.decided` để module cập nhật chứng từ tương ứng.
  - Người gửi có thể rút (`withdrawn`).
- **Nhật ký kiểm toán:** mọi thay đổi ghi một dòng (người, hành động, đối tượng, thời điểm). Xuất CSV ở Admin.

## 5. Phạm vi từng phân hệ

### 5.1 CRM (hoàn thành)
Liên hệ, công ty, deal kanban 5 cột, báo giá (VAT, đa tiền tệ, in), phê duyệt chiết khấu vượt ngưỡng, công việc và lịch dùng chung, trường tuỳ chỉnh, hộp thư hợp nhất (Zalo OA, SMS, Messenger, WhatsApp, Telegram, Slack nội bộ), báo cáo, hoa hồng theo tiền đã thu.
- Quy tắc riêng: giữ nguyên giao diện CRM (không đổi phong cách khi thêm trang mới).

### 5.2 Bán hàng (hoàn thành)
- Đơn bán từ deal thắng hoặc báo giá được chấp nhận; trạng thái draft → confirmed → delivering → delivered.
- Phiếu giao (GH-) từng lần; đơn giao đủ mới phát `sales.order.delivered`.
- Bảng giá sản phẩm, khách hàng.

### 5.3 Tài chính (hoàn thành)
- Hóa đơn (HD-{năm}-) phát hành từ đơn đã giao; hóa đơn nháp không có số; có huỷ hóa đơn.
- Thu tiền (PT-{năm}-), công nợ theo tuổi nợ, điều khoản thanh toán, xuất CSV.
- Phát `finance.payment.recorded` để CRM tính hoa hồng theo tiền thực thu (phần chưa VAT).
- **Công nợ phải trả (Payables):** hóa đơn mua do Mua hàng ghi nhận được chuyển sang; Finance chi tiền (phiếu chi PC-{năm}-), trả một phần hoặc toàn bộ, theo dõi quá hạn và tuổi nợ theo nhà cung cấp, xuất CSV. Số đã trả được báo ngược về Mua hàng.

### 5.4 Nhân sự (hoàn thành)
- Hồ sơ nhân viên lấy từ danh bạ chung; HR bổ sung lương, phụ cấp, hợp đồng, người phụ thuộc, tài khoản ngân hàng.
- Nghỉ phép: số ngày phép năm = 12 + 1 ngày mỗi 5 năm thâm niên (tính theo năm dương lịch, đủ năm vào đúng ngày kỷ niệm); loại nghỉ có giới hạn (cưới, tang); đơn nghỉ được duyệt qua hộp phê duyệt (quản lý trực tiếp và HR).
- Chấm công check-in/check-out; xem tháng theo từng người.
- Bảng lương tháng: nháp → gửi duyệt (giám đốc duyệt) → đã chi trả (`hr.payroll.paid`). Phiếu lương in được; nhân viên xem phiếu của mình.
- **Quy tắc lương Việt Nam 2026** (chỉnh được trong thẻ Payroll rules, vì luật thay đổi):
  - Người lao động đóng BHXH 8%, BHYT 1,5%, BHTN 1%; người sử dụng lao động đóng 17,5% / 3% / 1%.
  - Trần đóng BHXH/BHYT 50.600.000 ₫; trần BHTN 106.200.000 ₫.
  - Thuế TNCN luỹ tiến 5 bậc theo luật 109/2025/QH15 (5% đến 10 triệu, 10% đến 30 triệu, 20% đến 60 triệu, 30% đến 100 triệu, 35% phần trên); giảm trừ bản thân 15.500.000 ₫/tháng, người phụ thuộc 6.200.000 ₫.
  - Ngày công chuẩn 22 ngày; nghỉ không lương trừ theo ngày.
  - Hợp đồng thử việc không đóng bảo hiểm.

### 5.5 Kho (hoàn thành)
- Hàng hóa: mã IT-, đơn vị, danh mục, mức đặt lại, giá vốn bình quân; có thể liên kết với sản phẩm bán ra.
- Kho: nhiều kho, một kho mặc định nhận xuất khi Sales giao.
- Chứng từ: nhập (GR-), xuất (GI-), chuyển (GT-). Không cho xuất vượt tồn. Tồn kho luôn tính từ chứng từ đã ghi sổ, không nhập tay.
- Kiểm kê (KC-): chênh lệch từ 5 đơn vị trở lên cần quản lý kho duyệt; chênh lệch nhỏ ghi sổ ngay.
- Tự động: đơn giao đủ xuất kho đúng một lần cho mỗi đơn; mặt hàng xuống mức đặt lại thì báo.

### 5.6 Mua hàng (hoàn thành)
- Nhà cung cấp: là đối tác có vai trò `supplier` trong danh bạ chung (mã NCC-); Mua hàng giữ thêm điều khoản thanh toán (ngày), thời gian giao (ngày), người liên hệ, nhóm hàng.
- Yêu cầu mua (PR-{năm}-): ai có quyền đều tạo được; luôn cần người có `requests.approve` duyệt; yêu cầu đã duyệt được chuyển thành đơn mua (trạng thái `ordered`). Vai trò Requester (scope `own`) chỉ thấy yêu cầu của mình.
- Đơn mua (PO-{năm}-): nháp → gửi → **nếu tổng (gồm VAT, quy về tiền tệ tổ chức) ≥ ngưỡng duyệt thì chờ duyệt**, dưới ngưỡng thì duyệt tự động → gửi nhà cung cấp → nhận một phần / nhận đủ → đã lập hóa đơn. Người tạo không tự duyệt đơn của mình. Bị từ chối thì đưa về nháp để sửa. Ngưỡng mặc định: vvs 5.000 USD, anphu 50.000.000 ₫, khác 20.000.000 ₫; admin chỉnh ở nút “Approval limit”.
- Dòng đơn mua có thể là hàng hoá của Kho (nhận vào kho) hoặc dịch vụ (chỉ xác nhận).
- Nhận hàng: không nhận vượt số còn lại. Dòng hàng kho tạo phiếu nhập GR- trong Kho (giá vốn = đơn giá sau chiết khấu, chưa VAT, quy về tiền tệ tổ chức), cập nhật giá bình quân.
- Hóa đơn mua (HDM-{năm}-): đối chiếu 3 chiều — chỉ lập cho số đã nhận mà chưa lập hóa đơn; đơn giá khác PO được cảnh báo và ghi vào audit; hạn trả = ngày hóa đơn + điều khoản của nhà cung cấp. Hóa đơn sang Finance để chi trả.
- Tổng quan: chờ quyết định (duyệt ngay tại chỗ), hàng sắp về (trễ tô đỏ), mặt hàng xuống mức đặt lại trong Kho (nút tạo yêu cầu bổ sung), chi tiêu theo nhà cung cấp.

### 5.7 Dự án (hoàn thành)
- Dự án (DA-{năm}-): khoá ngắn (ví dụ NWS) dùng làm tiền tố nhiệm vụ (NWS-12); khách hàng lấy từ danh bạ đối tác chung, có thể gắn deal của CRM; quản lý dự án và thành viên lấy từ danh bạ người dùng; ngày bắt đầu/kết thúc; ngân sách theo tiền tệ tổ chức. Trạng thái: lập kế hoạch, đang chạy, tạm dừng, hoàn thành, huỷ.
- Deal thắng trong CRM được báo cho Dự án và hiện trong “Won deals without a project”; bắt đầu dự án từ deal sẽ điền sẵn tên, khách hàng và gắn sẵn các đơn bán đã có của deal. Đơn bán tạo sau cho deal đó được gắn tự động vào dự án.
- Nhiệm vụ: cần làm → đang làm → chờ duyệt → xong; ưu tiên, hạn, ước lượng giờ, mốc, người được giao (chỉ trong đội dự án). Bảng kanban (kéo thả, hoặc chọn cột trên thẻ khi dùng điện thoại) và dạng danh sách. Giao việc cho người khác thì người đó nhận thông báo.
- Mốc (milestone): hạn, tiến độ theo nhiệm vụ của mốc; quá hạn tô đỏ.
- Ghi giờ: theo ngày, dự án, nhiệm vụ; tối đa 24 giờ/ngày/người. Nộp tuần: mỗi dự án một bảng giờ, quản lý dự án duyệt qua hộp phê duyệt; giờ của chính quản lý được duyệt khi nộp; bị từ chối thì trở lại nháp; tuần đã nộp bị khoá.
- Chi phí: giờ × đơn giá giờ của thành viên (để trống thì dùng đơn giá mặc định của tổ chức: vvs 30 USD, anphu 120.000 ₫, khác 150.000 ₫), chi phí khác, hóa đơn mua của Mua hàng (phần chưa VAT, mỗi hóa đơn chỉ gắn một dự án). Doanh thu = đơn bán gắn với dự án (chưa VAT). Sức khoẻ: trễ hạn hoặc vượt ngân sách = Off track; có nhiệm vụ quá hạn hoặc chi tiêu vượt tiến độ 25 điểm = At risk.
- Quyền: quản lý (scope all) lập và sửa mọi dự án, duyệt giờ, xem ngân sách; thành viên (scope own) chỉ thấy dự án mình tham gia, không thấy tiền; người xem đọc tất cả.

### 5.8 Quản trị (hoàn thành)
Người dùng (mời, sửa, đình chỉ, xoá, hàng loạt), tổ chức (phòng ban cây), vai trò (ma trận quyền), module và seat, bảo mật (SSO, MFA, mật khẩu, phiên, IP), thông tin kinh doanh (tiền tệ, VAT, ngưỡng chiết khấu, hiệu lực báo giá), tích hợp, audit.

### 5.10 Thu phí tenant và portal VVS (hoàn thành, bản demo)
- Bảng giá theo gói × module (VND/seat/tháng, trước VAT 10%); trả theo năm = giá 10 tháng; mã giảm giá; dùng thử 30 ngày, nhắc trước 7 và 1 ngày.
- Mỗi tổ chức có một subscription (trial, active, past_due, suspended). Thêm seat/module giữa kỳ tính theo ngày còn lại vào hoá đơn kỳ sau; bớt seat tính từ kỳ sau.
- Hoá đơn VVS gửi tenant: số `VVS-năm-00001` theo bộ đếm riêng của VVS, khoá chống trùng `inv-<tenant>-<ngày đầu kỳ>`; hạn thanh toán 14 ngày; nhắc khi trễ 3, 7, 14 ngày.
- Trễ 30 ngày → tổ chức chỉ được xem và xuất dữ liệu (vẫn đăng nhập và thanh toán được); trả xong tự mở lại; VVS có thể gia hạn 7 ngày.
- Thanh toán: chuyển khoản (ảnh VietQR demo + nội dung chuyển khoản), cổng thử nghiệm; VVS ghi nhận thanh toán.
- Portal VVS (`#/portal`, chỉ nhân sự VVS: owner, billing, support): tổng quan, tổ chức, gói & giá, subscription và yêu cầu, hoá đơn, licence on-premise, nhân sự VVS, hệ thống (ngày tính phí, job), audit vận hành. Phiên hỗ trợ cần lý do và thời hạn, ghi audit.

### 5.9 Tài liệu (hoàn thành)
- Thư mục (cây) và tài liệu; bản demo chỉ lưu thông tin tệp (tên, dung lượng, loại), không lưu nội dung. Số TL-năm-0001. Loại: hợp đồng, chính sách, đề xuất, báo cáo, thiết kế, nhân sự, tài chính, khác. Thẻ, ngày hết hạn hoặc gia hạn.
- Phiên bản: mỗi lần tải lên là một phiên bản mới (giữ thông tin các tệp cũ, có thể đưa bản cũ trở lại thành bản mới nhất). Phiên bản mới huỷ yêu cầu duyệt đang chờ. Lưu trữ và khôi phục; xoá cần xác nhận.
- Chia sẻ và quyền: chủ sở hữu luôn mở và sửa được. Người khác thấy tài liệu khi: vai trò có phạm vi bao trùm chủ sở hữu (quản lý: phòng ban; admin: tất cả), được chia sẻ (cả tổ chức, phòng ban và phòng con, vai trò, từng người; chỉ xem hoặc được sửa), hoặc được nhờ duyệt. Thư mục chia sẻ theo cách tương tự; tài liệu mới kế thừa chia sẻ của thư mục tại lúc tải lên.
- Liên kết: khách hàng hoặc nhà cung cấp, deal CRM, dự án, đơn bán, hợp đồng lao động (HR chỉ gửi loại hợp đồng và ngày hết hạn, không gửi lương). Bấm vào liên kết chỉ mở được khi người dùng có quyền ở module đó; lọc thư viện theo bản ghi liên kết.
- Duyệt tài liệu: người soạn chọn người duyệt (mặc định: trưởng phòng gần nhất có quyền duyệt), duyệt qua hộp phê duyệt chung. Duyệt = Approved (ghi phiên bản được duyệt); từ chối = "Changes asked" kèm ghi chú. Lịch sử duyệt được giữ.
- Nhắc: chủ sở hữu được báo một lần khi tài liệu hết hạn trong 45 ngày; người mới được chia sẻ được báo.
- Tổng quan: số tài liệu, chờ tôi duyệt, sắp hết hạn, dung lượng đã dùng (gói vvs 50 GB, anphu 10 GB), tài liệu đang làm của tôi, theo loại.
- Quyền: docs-admin (tất cả), docs-manager (phòng ban, duyệt, quản lý thư mục), docs-member (của mình và được chia sẻ), docs-viewer (chỉ xem).

### 5.11 Tài sản (hoàn thành)
- Ba loại: tài sản cố định (TSCĐ, từ ngưỡng vốn hoá trở lên: vvs 1.200 USD, tenant VND 30.000.000 đ), công cụ dụng cụ (dưới ngưỡng, phân bổ qua 242), thuê bao (tháng hoặc năm, giá cố định hoặc theo seat). Danh mục gắn tài khoản theo Thông tư 200 (2111–2114, 2135, 242) và số tháng mặc định.
- Sổ tài sản: mã TS-00001, serial không trùng, nhà cung cấp, PO, hoá đơn mua, ngày mua, ngày đưa vào dùng, nguyên giá, giá trị còn lại ước tính, bảo hành, nơi đặt, phòng ban chịu chi phí. Ghi tài sản từ dòng hoá đơn mua đã ghi ở Mua hàng. Đã khấu hao tháng nào thì không sửa nguyên giá và kế hoạch.
- Bàn giao cho nhân sự: biên bản BBBG-năm-0001 (người nhận xác nhận), điều chuyển giữa hai người, thu hồi BBTH- (tình trạng khi trả, nơi cất). In biên bản song ngữ. Người nghỉ việc (hợp đồng HR hết trong 30 ngày hoặc tài khoản bị khoá): báo người giữ tài sản và thu hồi tất cả một lần.
- Thuê bao: seat cấp và thu, hết seat thì không cấp thêm; gia hạn (ghi kỳ đã trả), huỷ khi đến hạn; tự gia hạn hoặc hết hạn khi qua ngày gia hạn; nhắc chủ sở hữu trước `notice` ngày.
- Yêu cầu cấp tài sản/seat YCTS-: trưởng phòng gần nhất duyệt qua hộp phê duyệt chung; người quản lý tài sản cấp từ kho hoặc cấp seat.
- Thanh lý TLTS- (bán, huỷ, tặng, xoá sổ, có lý do): người có quyền duyệt thanh lý (không phải người đề nghị) duyệt; khi duyệt ghi giá trị còn lại, lãi/lỗ (711/811) và bút toán. Tài sản đang giao phải thu hồi trước.
- Bảo trì BTTS- (định kỳ, sửa chữa, bảo hành, kiểm tra): bắt đầu thì tài sản chuyển "đang sửa"; hoàn tất ghi chi phí và lịch lần sau. Kiểm kê KKTS- theo nơi đặt; đóng phiếu có thể đánh dấu tài sản thiếu là mất.
- Khoá sổ tháng KHTS-: khấu hao đường thẳng theo tháng (tháng cuối nhận phần làm tròn), phân bổ CCDC, chi phí thuê bao (năm: trả trước 242 chia 12 tháng; tháng: 331); 641x cho phòng bán hàng, 642x cho phòng khác. Khoá theo thứ tự, không quá tháng hiện tại, không khoá khi còn đề nghị thanh lý đề ngày trong tháng; mở lại được kỳ gần nhất trừ khi đã có thanh lý sau kỳ đó; gửi bút toán sang Finance.
- Báo cáo (CSV): sổ theo danh mục, theo phòng ban, chi phí thuê bao, thanh lý, dự báo 12 tháng.
- Quyền: assets-admin, assets-manager (giao/thu, bảo trì, kiểm kê), assets-accountant (khoá sổ, duyệt thanh lý), assets-lead (phòng ban, duyệt yêu cầu), assets-member (của mình, mặc định cho mọi người), assets-viewer.

## 6. Quy tắc nghiệp vụ dùng chung

- **Số chứng từ:** tiền tố + bộ đếm theo năm, lấy từ `sequences` của module. Mỗi tenant có bộ đếm riêng. Khoá đếm phải duy nhất giữa các module (ví dụ Kho dùng `stock-receipt` vì Tài chính đã dùng `receipt`; Mua hàng dùng `po`, `po-request`, `po-bill`; phiếu chi Finance dùng `payment-out`; Dự án dùng `project`; Tài liệu dùng `document`; Tài sản dùng `asset`, `asset-sub`, `asset-handover`, `asset-return`, `asset-request`, `asset-disposal`, `asset-count`, `asset-maint`, `asset-dep`).
- **Tiền tệ:** tiền hiển thị theo tiền tệ của tenant (VND hoặc USD); tiền VND không có phần thập phân; USD hiển thị hai số lẻ khi cần.
- **VAT:** thuế suất theo sản phẩm (`exempt`, `0`, `5`, `8`, `10`); chiết khấu dòng trừ trước VAT; tổng hợp theo thuế suất. Hoá đơn làm tròn tổng về đồng (VND) hoặc cent (USD).
- **Giá vốn kho:** bình quân gia quyền di động, tính lại ở mỗi lần nhập; tồn bằng 0 hoặc âm thì lấy đơn giá của lần nhập.
- **Ngày:** "hôm nay" của bản demo là Thứ Hai 23/11/2026, khai báo duy nhất ở `platform/clock.js`; quá hạn, công nợ, nghỉ phép tính theo ngày này. Đồng hồ demo chạy từ 14:20 và không qua nửa đêm.
- **Đa ngôn ngữ:** giao diện mặc định tiếng Anh. Hạ tầng EN/VI/ZH đã có; bản dịch tiếng Việt đang làm, tiếng Trung chưa. Chuỗi mới của module phải đi qua `t()`.

## 7. Yêu cầu giao diện

- Giao diện CRM là chuẩn chung: sidebar xanh, thanh active nối vào nội dung, topbar riêng từng module, nút + và ngày ở đầu trang.
- Mỗi màn hình phải dùng được ở 390px (điện thoại), 768, 1024, 1280, 1512 và 1920px.
- Không dùng `layout` của framer-motion trong modal (có thể để lại lớp phủ chặn click).
- Theme màu riêng cho từng module, lấy từ `platform/themes.js`.
- Không có lỗi hay cảnh báo trên console.

## 8. Yêu cầu phi chức năng

- Chạy hoàn toàn trong trình duyệt với dữ liệu mẫu; mọi thay đổi được lưu theo tenant trong localStorage.
- Build ba dạng: một file (artifact demo), micro-frontend (host + module tải từ xa), module đơn lẻ.
- Ranh giới module được kiểm tra tự động (`npm run check`).
- Lint, ranh giới module, unit test và E2E smoke chạy trong CI trên mọi PR và phải xanh trước khi merge (xem `tests/README.md`).
- Quy tắc tiền và thuế viết thành hàm thuần (không React, không storage) có unit test, để backend dùng lại.

## 9. Ngoài phạm vi hiện tại

- Backend thật, cơ sở dữ liệu, xác thực thật (SSO, MFA thật).
- Kết nối thật tới Zalo, SMS, Messenger, WhatsApp, Telegram (hợp đồng API nằm ở `docs/INTEGRATIONS.md`).
- Theo dõi theo lô và số serial; giữ hàng cho đơn đã xác nhận.
- Kế toán: sổ cái kép, hệ thống tài khoản TT200/TT133, hoá đơn điện tử NĐ123, tờ khai VAT/TNCN, hồ sơ BHXH (đang lên kế hoạch, xem `handoff.md`).

## 10. Thuật ngữ

| Thuật ngữ | Nghĩa |
|---|---|
| Tenant | Một tổ chức khách hàng trên nền tảng |
| Module / phân hệ | Một ứng dụng nghiệp vụ (CRM, Sales…) gắn vào nền tảng |
| Manifest | Khai báo của module: trang, menu, quyền, sự kiện, slot, dịch vụ nền |
| Slot | Điểm gắn nội dung của module này vào màn hình của module khác |
| Approval | Yêu cầu chờ người có thẩm quyền quyết định |
| Scope | Phạm vi dữ liệu của vai trò (toàn công ty, nhóm, phòng ban, của mình) |
| Seed | Dữ liệu mẫu ban đầu của tổ chức |
