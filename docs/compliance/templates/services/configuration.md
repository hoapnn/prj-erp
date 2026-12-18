# Quy trình: Quản lý cấu hình

> **BẢN NHÁP, CHƯA DUYỆT** (soạn 18/12/2026 từ hiện trạng repo). Bộ 12 quy trình tối thiểu [Đề xuất] theo ISO/IEC 20000-1; đối chiếu điều 8 bản gốc khi có (`chua_doi_chieu_ban_goc`). Khi người có thẩm quyền duyệt, chuyển file vào `docs/compliance/services/` (bỏ thư mục `templates`).

## Hiện trạng
Cấu hình trong repo: `server/deploy/{erp-api.service,nginx-erp.conf,erp-api.env.example,db-setup.sh}`. Biến môi trường thật nằm ở `/etc/erp/erp-api.env` (chỉ root đọc), không đưa vào repo. Vai trò CSDL: `erp_owner`, `erp_api`, `erp_app`, `erp_relay`, `erp_readonly`.
Kiểm kê thành phần phần mềm: `evidence/sbom.cdx.json` (69 thành phần, 18/12/2026).
## Chưa có
Baseline cấu hình máy chủ (Lynis), kiểm kê máy chủ, dịch vụ, tài khoản. `<…>`

- Chủ quy trình: `<họ tên>` · Duyệt bởi: `<…>` · Ngày: `<…>` · Phiên bản: 0.1 (nháp)
