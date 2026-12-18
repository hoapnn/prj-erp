# Kết quả giám sát, đo lường

> **BẢN NHÁP, CHƯA DUYỆT** (soạn 18/12/2026). Chỉ chứa sự kiện lấy từ repo; mọi quyết định của công ty để `<…>`. Khi duyệt, chuyển vào thư mục ISMS của công ty (`isms_path`, ISO/IEC 27001 điều 4–10).

## Nguồn số liệu sẵn có
- Nhật ký sự kiện và cảnh báo (đăng nhập sai, xoá hàng loạt, lỗi 5xx); `GET /api/v1/platform/events/overview`.
- Kết quả quét: `npm audit`, SBOM, axe (thư mục `evidence/`).
- Nhật ký cổng kiểm: `evidence/gate-log/*.json` (có sha256 bằng chứng).
## Chưa có
Báo cáo giám sát theo tháng, người xem xét, ngưỡng cảnh báo bằng văn bản. `<…>`

- Chủ hồ sơ: `<họ tên>` · Phiên bản: 0.1 (nháp) · Ngày: `<…>`
