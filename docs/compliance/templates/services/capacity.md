# Quy trình: Quản lý năng lực

> **BẢN NHÁP, CHƯA DUYỆT** (soạn 18/12/2026 từ hiện trạng repo). Bộ 12 quy trình tối thiểu [Đề xuất] theo ISO/IEC 20000-1; đối chiếu điều 8 bản gốc khi có (`chua_doi_chieu_ban_goc`). Khi người có thẩm quyền duyệt, chuyển file vào `docs/compliance/services/` (bỏ thư mục `templates`).

## Hiện trạng
- Một máy chủ chạy API, relay và cron trong một tiến trình (RUNBOOK mục 10: "Khi tải thật, tách worker").
- Chưa có kiểm tải; chưa khai số người dùng đồng thời trong hợp đồng.
## Cần làm
Đo p95 và số người dùng đồng thời bằng Locust; đặt ngưỡng cảnh báo CPU, RAM, đĩa, số kết nối PostgreSQL; kế hoạch mở rộng. `<…>`

- Chủ quy trình: `<họ tên>` · Duyệt bởi: `<…>` · Ngày: `<…>` · Phiên bản: 0.1 (nháp)
