# Quy trình: SLA

> **BẢN NHÁP, CHƯA DUYỆT** (soạn 18/12/2026 từ hiện trạng repo). Bộ 12 quy trình tối thiểu [Đề xuất] theo ISO/IEC 20000-1; đối chiếu điều 8 bản gốc khi có (`chua_doi_chieu_ban_goc`). Khi người có thẩm quyền duyệt, chuyển file vào `docs/compliance/services/` (bỏ thư mục `templates`).

## Cam kết (chưa có số, không tự đặt)
Chỉ tiêu cần công ty quyết, mỗi chỉ tiêu phải đo được và có nguồn số liệu:
| Chỉ tiêu | Nguồn đo dự kiến | Giá trị cam kết |
|---|---|---|
| Availability mỗi tháng | endpoint `/health` của API + giám sát (chưa có công cụ, đề xuất Zabbix) | `<…>` |
| RTO / RPO | biên bản diễn tập khôi phục | RPO hiện tại ≈ 24 giờ (backup hằng đêm theo RUNBOOK mục 8); RTO chưa đo |
| Thời gian phản hồi (p95) | kiểm tải (chưa chạy) | `<…>` |
| Phản hồi sự cố theo mức | hệ thống ghi nhận sự cố | `<…>` |

Dòng 9, 10, 11 của bảng tiêu chí đi theo gói SLA (SaaS). Không chào mức hạ tầng chưa chứng minh được.

- Chủ quy trình: `<họ tên>` · Duyệt bởi: `<…>` · Ngày: `<…>` · Phiên bản: 0.1 (nháp)
