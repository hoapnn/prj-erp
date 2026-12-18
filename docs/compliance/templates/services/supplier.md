# Quy trình: Quản lý nhà cung cấp

> **BẢN NHÁP, CHƯA DUYỆT** (soạn 18/12/2026 từ hiện trạng repo). Bộ 12 quy trình tối thiểu [Đề xuất] theo ISO/IEC 20000-1; đối chiếu điều 8 bản gốc khi có (`chua_doi_chieu_ban_goc`). Khi người có thẩm quyền duyệt, chuyển file vào `docs/compliance/services/` (bỏ thư mục `templates`).

## Nhà cung cấp biết từ repo
| Nhà cung cấp | Dùng để | Dữ liệu cá nhân đi qua? | Đánh giá |
|---|---|---|---|
| Cloudflare (Tunnel, DNS) | đưa dịch vụ ra Internet | lưu lượng đi qua | chưa |
| Nhà cung cấp hóa đơn điện tử | phát hành hóa đơn | có (khi bật thật; hiện là giả lập) | chưa chọn |
| Cổng thanh toán (VietQR, VNPay, MoMo) | thu tiền | có (khi bật thật; hiện giả lập) | chưa chọn |
Cần: hợp đồng có điều khoản ATTT và dữ liệu cá nhân, đánh giá hằng năm, kế hoạch khi nhà cung cấp ngừng dịch vụ. `<…>`

- Chủ quy trình: `<họ tên>` · Duyệt bởi: `<…>` · Ngày: `<…>` · Phiên bản: 0.1 (nháp)
