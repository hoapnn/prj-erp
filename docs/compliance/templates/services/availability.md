# Quy trình: Quản lý tính sẵn sàng

> **BẢN NHÁP, CHƯA DUYỆT** (soạn 18/12/2026 từ hiện trạng repo). Bộ 12 quy trình tối thiểu [Đề xuất] theo ISO/IEC 20000-1; đối chiếu điều 8 bản gốc khi có (`chua_doi_chieu_ban_goc`). Khi người có thẩm quyền duyệt, chuyển file vào `docs/compliance/services/` (bỏ thư mục `templates`).

## Hiện trạng
- `systemd` tự khởi động lại `erp-api` (xem `server/deploy/erp-api.service`).
- Endpoint kiểm sức khỏe `/health`; `server/deploy/smoke.sh` có 27 phép thử sau mỗi lần cập nhật.
- Một máy chủ duy nhất, không dự phòng.
## Cần làm
Giám sát liên tục và ghi số availability hằng tháng; quyết định có dự phòng không. `<…>`

- Chủ quy trình: `<họ tên>` · Duyệt bởi: `<…>` · Ngày: `<…>` · Phiên bản: 0.1 (nháp)
