# Mục tiêu an toàn thông tin

> **BẢN NHÁP, CHƯA DUYỆT** (soạn 18/12/2026). Chỉ chứa sự kiện lấy từ repo; mọi quyết định của công ty để `<…>`. Khi duyệt, chuyển vào thư mục ISMS của công ty (`isms_path`, ISO/IEC 27001 điều 4–10).

## Đề xuất (số do công ty chốt, phải đo được)
| Mục tiêu | Chỉ số | Mức mục tiêu | Nguồn đo |
|---|---|---|---|
| Không còn lỗ hổng High/Critical ở bản chạy thật | `npm audit` | 0 | `evidence/npm-audit-summary.json` (hiện 0) |
| Backup khôi phục được | khoảng cách giữa hai lần test restore | `<≤ 92 ngày>` | biên bản `bcp/drill-*.md` |
| Phát hiện sự cố nhanh | thời gian từ cảnh báo đến người nhận | `<…>` | nhật ký sự kiện |
| Giao diện truy cập được | lỗi axe | 0 | `tests/e2e/a11y-sweep.spec.js` (hiện 0) |
Người chịu trách nhiệm từng mục tiêu: `<…>`

- Chủ hồ sơ: `<họ tên>` · Phiên bản: 0.1 (nháp) · Ngày: `<…>`
