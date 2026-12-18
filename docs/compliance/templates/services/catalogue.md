# Quy trình: Danh mục dịch vụ

> **BẢN NHÁP, CHƯA DUYỆT** (soạn 18/12/2026 từ hiện trạng repo). Bộ 12 quy trình tối thiểu [Đề xuất] theo ISO/IEC 20000-1; đối chiếu điều 8 bản gốc khi có (`chua_doi_chieu_ban_goc`). Khi người có thẩm quyền duyệt, chuyển file vào `docs/compliance/services/` (bỏ thư mục `templates`).

## Dịch vụ cung cấp
| Dịch vụ | Mô tả | Hiện trạng trong repo |
|---|---|---|
| ERP SaaS | 19 phân hệ, nhiều tổ chức (tenant) trên một hạ tầng, truy cập qua web | Chạy thật tại demo: nginx + `erp-api` (systemd) + PostgreSQL, qua Cloudflare Tunnel |
| Cổng nền tảng (Portal) | Quản lý tổ chức, gói, thuê bao, hóa đơn, giấy phép, nhân sự VVS | Có |
| Triển khai tại máy khách | VVS cài hệ thống trên máy chủ khách, DB ở khách | Chưa có hồ sơ riêng (mô hình Đóng gói) |
| Hỗ trợ | Phiên hỗ trợ có lý do, có thời hạn, ghi vào nhật ký sự kiện | Có (Portal) |

Cần công ty điền: gói dịch vụ bán ra, giờ hỗ trợ, kênh yêu cầu, giá. `<…>`

- Chủ quy trình: `<họ tên>` · Duyệt bởi: `<…>` · Ngày: `<…>` · Phiên bản: 0.1 (nháp)
