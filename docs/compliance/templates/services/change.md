# Quy trình: Quản lý thay đổi

> **BẢN NHÁP, CHƯA DUYỆT** (soạn 18/12/2026 từ hiện trạng repo). Bộ 12 quy trình tối thiểu [Đề xuất] theo ISO/IEC 20000-1; đối chiếu điều 8 bản gốc khi có (`chua_doi_chieu_ban_goc`). Khi người có thẩm quyền duyệt, chuyển file vào `docs/compliance/services/` (bỏ thư mục `templates`).

## Hiện trạng
- Mã nguồn trong git, nhánh làm việc `vanvatso-erp`, nhánh chính `main`; trước mỗi lần gộp vào `main`, gắn tag sao lưu `backup/main-before-merge-*`.
- Thay đổi CSDL qua migration chỉ thêm, chạy một lần mỗi file (bảng `schema_migration`), không có lệnh rollback: phải backup trước khi cập nhật.
- Kiểm tra trước khi gộp: lint, kiểm ranh giới module, test đơn vị, test máy chủ, E2E, quét axe.
## Chưa có
Phê duyệt thay đổi bằng văn bản (ai duyệt, mức rủi ro), cửa sổ bảo trì, kế hoạch quay lui cho thay đổi CSDL. `<…>`

- Chủ quy trình: `<họ tên>` · Duyệt bởi: `<…>` · Ngày: `<…>` · Phiên bản: 0.1 (nháp)
