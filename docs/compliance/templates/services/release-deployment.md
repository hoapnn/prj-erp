# Quy trình: Phát hành, triển khai

> **BẢN NHÁP, CHƯA DUYỆT** (soạn 18/12/2026 từ hiện trạng repo). Bộ 12 quy trình tối thiểu [Đề xuất] theo ISO/IEC 20000-1; đối chiếu điều 8 bản gốc khi có (`chua_doi_chieu_ban_goc`). Khi người có thẩm quyền duyệt, chuyển file vào `docs/compliance/services/` (bỏ thư mục `templates`).

## Hiện trạng
`server/deploy/update-demo.sh`: dựng web, đồng bộ vào nginx, đồng bộ tài liệu hướng dẫn tại `/guide/`, áp migration còn thiếu, khởi động lại `erp-api`, kiểm sức khỏe. `server/deploy/smoke.sh` kiểm sau triển khai.
## Chưa có
Ghi chú phát hành theo phiên bản, quy trình quay lui, bản phát hành đánh dấu (tag) và ký. `<…>`

- Chủ quy trình: `<họ tên>` · Duyệt bởi: `<…>` · Ngày: `<…>` · Phiên bản: 0.1 (nháp)
