# Quy trình: Quản lý sự cố

> **BẢN NHÁP, CHƯA DUYỆT** (soạn 18/12/2026 từ hiện trạng repo). Bộ 12 quy trình tối thiểu [Đề xuất] theo ISO/IEC 20000-1; đối chiếu điều 8 bản gốc khi có (`chua_doi_chieu_ban_goc`). Khi người có thẩm quyền duyệt, chuyển file vào `docs/compliance/services/` (bỏ thư mục `templates`).

## Phát hiện
- Nhật ký sự kiện (`event_log`): lỗi 5xx, lỗi giao diện (`ui.error`), đăng nhập sai.
- Cảnh báo tự động: ≥5 đăng nhập sai trong 15 phút; ≥20 lần xoá trong 10 phút; ≥10 lỗi 5xx trong 15 phút (xem trang "Nhật ký sự kiện").
## Quy trình đề xuất
1. Ghi nhận (ai, lúc nào, hệ thống nào, mức) → 2. Phân loại mức → 3. Xử lý và khắc phục → 4. Đóng và rút kinh nghiệm.
## Chưa có
Người trực nhận cảnh báo, mức phản hồi theo mức sự cố, mẫu báo cáo sự cố, quy trình thông báo khách và cơ quan chức năng khi lộ dữ liệu cá nhân (đối chiếu Luật 91/2025). `<…>`

- Chủ quy trình: `<họ tên>` · Duyệt bởi: `<…>` · Ngày: `<…>` · Phiên bản: 0.1 (nháp)
