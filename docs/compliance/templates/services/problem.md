# Quy trình: Quản lý vấn đề

> **BẢN NHÁP, CHƯA DUYỆT** (soạn 18/12/2026 từ hiện trạng repo). Bộ 12 quy trình tối thiểu [Đề xuất] theo ISO/IEC 20000-1; đối chiếu điều 8 bản gốc khi có (`chua_doi_chieu_ban_goc`). Khi người có thẩm quyền duyệt, chuyển file vào `docs/compliance/services/` (bỏ thư mục `templates`).

Tìm nguyên nhân gốc cho sự cố lặp lại. Nguồn dữ liệu: `event_log` (nhóm theo `error`), `PROGRESS.md`, mục "Sự cố đã gặp" trong RUNBOOK (mục 11).
Quy trình đề xuất: gom sự cố theo nguyên nhân → mở "vấn đề" → sửa gốc (commit + test) → đóng khi không còn tái diễn một chu kỳ. `<…>`

- Chủ quy trình: `<họ tên>` · Duyệt bởi: `<…>` · Ngày: `<…>` · Phiên bản: 0.1 (nháp)
