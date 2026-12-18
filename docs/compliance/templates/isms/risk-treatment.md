# Kế hoạch xử lý rủi ro

> **BẢN NHÁP, CHƯA DUYỆT** (soạn 18/12/2026). Chỉ chứa sự kiện lấy từ repo; mọi quyết định của công ty để `<…>`. Khi duyệt, chuyển vào thư mục ISMS của công ty (`isms_path`, ISO/IEC 27001 điều 4–10).

## Việc xử lý hiện đã rõ (từ sổ rủi ro)
| Rủi ro | Xử lý | Trạng thái |
|---|---|---|
| R-02 mất dữ liệu | chứng minh backup hằng đêm; test restore; bản sao ngoài máy chủ | chưa |
| R-03 chiếm tài khoản | bắt buộc MFA quản trị; đổi mật khẩu đã lộ | chưa |
| R-04 thư viện có lỗ hổng | `npm audit` 0 High/Critical (18/12/2026); đặt quét theo chu kỳ trong CI | một phần |
| R-07 không phát hiện sự cố | người trực nhận cảnh báo; xem xét log định kỳ | chưa |
| R-09 vi phạm dữ liệu cá nhân | duyệt DPIA và chính sách; rà soát pháp lý | bản nháp |
Người chịu trách nhiệm và hạn: `<…>`. Tuyên bố áp dụng (SoA): `docs/compliance/soa.csv` (18/93 control đã có bằng chứng).

- Chủ hồ sơ: `<họ tên>` · Phiên bản: 0.1 (nháp) · Ngày: `<…>`
