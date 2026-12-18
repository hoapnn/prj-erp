> **BẢN NHÁP, CHƯA DUYỆT.** Soạn 18/12/2026 từ những gì có trong mã nguồn. Phần `<…>` do công ty điền. Khi người có thẩm quyền duyệt, đổi tên thành `dpia.md` để cổng kiểm công nhận. Nếu cơ quan quản lý có mẫu chính thức theo Luật 91/2025 và NĐ 356/2025 thì dùng mẫu đó. Đây không phải ý kiến pháp lý.

# Đánh giá tác động xử lý dữ liệu cá nhân (DPIA): Vạn Vật Số ERP

Phiên bản hệ thống: 1.0.0 · Mô hình: SaaS do VVS vận hành (dữ liệu khách trên máy chủ VVS) và triển khai tại máy chủ khách (DB ở khách) · Thị trường: Việt Nam.

## 1. Mô tả hoạt động xử lý
ERP gồm 19 phân hệ cho doanh nghiệp (bán hàng, kế toán, kho, mua hàng, nhân sự, CRM…). Người dùng cuối là nhân viên của tổ chức khách.

## 2. Dữ liệu cá nhân và chủ thể (từ mã nguồn và tài liệu hướng dẫn; cần xác nhận)
| Nhóm dữ liệu | Chủ thể | Loại | Nơi trong hệ thống |
|---|---|---|---|
| Tên, email, mã đăng nhập, vai trò, trạng thái MFA | Nhân viên của khách | Cơ bản | Quản trị → Người dùng |
| Hồ sơ nhân sự: lương, phụ cấp, tài khoản ngân hàng, mã số thuế cá nhân, người phụ thuộc, hợp đồng, chấm công, nghỉ phép | Nhân viên của khách | Cơ bản, **tài chính** (rủi ro cao) | Phân hệ Nhân sự |
| Liên hệ khách hàng: tên, email, điện thoại, công ty, lịch sử trao đổi | Cá nhân phía khách hàng, nhà cung cấp, người liên hệ | Cơ bản | CRM, Bán hàng, Đối tác |
| IP, trình duyệt, hành động | Người dùng | Cơ bản (nhật ký) | `event_log`, `audit_log` |
| Dữ liệu sức khỏe, sinh trắc, trẻ em | — | **Không xử lý** (đã xác nhận không có yếu tố sức khỏe) | — |

## 3. Mục đích và căn cứ xử lý
Cung cấp chức năng ERP cho tổ chức khách; quản trị nhân sự và lương của khách; an ninh và kiểm toán hệ thống. Căn cứ: `<hợp đồng với khách / sự đồng ý / nghĩa vụ pháp lý: công ty xác nhận từng mục>`.

## 4. Vai trò
- SaaS (dữ liệu trên máy chủ VVS): khách là **bên kiểm soát**, VVS là **bên xử lý**; cần Thỏa thuận xử lý dữ liệu `<số hiệu>`.
- Triển khai tại máy khách: VVS thường không truy cập dữ liệu; chỉ khi hỗ trợ (phiên hỗ trợ có lý do, giới hạn thời gian, được ghi nhật ký).
- Dữ liệu tài khoản đăng nhập vào Portal của VVS: VVS là bên kiểm soát.

## 5. Chuyển dữ liệu ra nước ngoài, nơi lưu
Xem `niches/data-localization.md`. Nơi đặt máy chủ: `<điền>`. Nhà cung cấp tunnel/DNS: `<đánh giá>`.

## 6. Rủi ro và biện pháp (đối chiếu repo)
| Rủi ro | Biện pháp đã có trong mã | Còn thiếu |
|---|---|---|
| Truy cập trái phép dữ liệu tổ chức khác | RLS theo tenant, vai trò DB tối thiểu, test truy cập chéo | Pentest |
| Lộ lương/ngân hàng qua log | `redact.ts` che hoặc bỏ giá trị nhạy cảm, có test | — |
| Lạm quyền nội bộ | Quyền theo vai trò và phạm vi dữ liệu, tách người tạo/người duyệt, nhật ký kiểm toán và sự kiện | Rà soát quyền định kỳ có biên bản |
| Chiếm tài khoản | Khoá tạm sau đăng nhập sai, MFA (TOTP) theo chính sách tổ chức, cảnh báo đăng nhập sai | Bắt buộc MFA cho quản trị |
| Mất dữ liệu | Backup hằng đêm (RUNBOOK mục 8) | Test restore, lịch backup có bằng chứng |
| Lộ dữ liệu khi truyền | TLS qua Cloudflare Tunnel | ADR mã hoá; mã hoá at-rest cho trường nhạy cảm (chưa xác minh) |
| Nhân viên VVS xem dữ liệu khách | Phiên hỗ trợ có lý do, thời hạn, ghi vào nhật ký | Quy định nội bộ bằng văn bản |

## 7. Thời gian lưu
Nhật ký sự kiện 12 tháng rồi tách ra kho lưu trữ (xem `server/migrations/0036_event_log.sql`). Dữ liệu nghiệp vụ theo hợp đồng với khách: `<điền>`. Chính sách xoá khi chấm dứt hợp đồng: `<điền>`.

## 8. Quyền của chủ thể dữ liệu
Cần xác minh sản phẩm có chức năng và quy trình cho: được biết, đồng ý/rút đồng ý, truy cập, sửa, xoá, hạn chế xử lý, phản đối. Trạng thái hiện tại: `<chưa xác minh>`. Với dữ liệu của nhân viên khách, yêu cầu đi qua khách (bên kiểm soát).

## 9. Kết luận và người duyệt
Rủi ro còn lại: `<điền>`. Người duyệt: `<họ tên, chức vụ>` · Ngày: `<…>`
