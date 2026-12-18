# Quy trình: Liên tục dịch vụ

> **BẢN NHÁP, CHƯA DUYỆT** (soạn 18/12/2026 từ hiện trạng repo). Bộ 12 quy trình tối thiểu [Đề xuất] theo ISO/IEC 20000-1; đối chiếu điều 8 bản gốc khi có (`chua_doi_chieu_ban_goc`). Khi người có thẩm quyền duyệt, chuyển file vào `docs/compliance/services/` (bỏ thư mục `templates`).

Xem `bcp/bcp.md` (khung ở `templates/bcp.md`). Kịch bản: mất máy chủ, mất điện, mất mạng, mất dữ liệu, sự cố bảo mật. Phải có ít nhất một biên bản diễn tập khôi phục từ `pg_dump` (`bcp/drill-<ngày>.md`) trước khi tuyên bố.
Hiện trạng: backup `pg_dump -Fc` hằng đêm được ghi trong RUNBOOK mục 8, **chưa có bằng chứng lịch chạy và chưa test restore**.

- Chủ quy trình: `<họ tên>` · Duyệt bởi: `<…>` · Ngày: `<…>` · Phiên bản: 0.1 (nháp)
