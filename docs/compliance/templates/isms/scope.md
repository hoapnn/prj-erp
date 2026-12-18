# Phạm vi ISMS

> **BẢN NHÁP, CHƯA DUYỆT** (soạn 18/12/2026). Chỉ chứa sự kiện lấy từ repo; mọi quyết định của công ty để `<…>`. Khi duyệt, chuyển vào thư mục ISMS của công ty (`isms_path`, ISO/IEC 27001 điều 4–10).

## Đề xuất phạm vi
- **Dịch vụ:** Vạn Vật Số ERP cung cấp theo mô hình SaaS (19 phân hệ, nhiều tổ chức trên một hạ tầng) và Cổng nền tảng (Portal).
- **Tài sản trong phạm vi:** mã nguồn (repo `hoapnn/prj-erp`), máy chủ chạy API và PostgreSQL, nginx, đường hầm Cloudflare, bản sao lưu, tài liệu, tài khoản quản trị, nhân sự vận hành.
- **Địa điểm:** `<địa chỉ đặt máy chủ và văn phòng>`
- **Ngoài phạm vi (phải nêu lý do):** hệ thống của khách khi triển khai tại máy khách (VVS không giữ dữ liệu); thiết bị IoT (hiện không có).
- **Giao diện với bên ngoài:** Cloudflare, nhà cung cấp hóa đơn điện tử và cổng thanh toán (khi bật thật).
- Căn cứ điều 4 của ISO/IEC 27001: bối cảnh, bên liên quan và yêu cầu của họ: `<liệt kê khách hàng, cơ quan quản lý, nhân viên, nhà cung cấp>`

- Chủ hồ sơ: `<họ tên>` · Phiên bản: 0.1 (nháp) · Ngày: `<…>`
