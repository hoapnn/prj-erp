# Hóa đơn điện tử, kế toán, thuế

**Tình hình pháp lý (tra 18/12/2026, `chua_doi_chieu_ban_goc`):** kết quả tìm kiếm cho thấy **Nghị định 254/2026/NĐ-CP** quy định hóa đơn điện tử với hiệu lực từ **01/07/2026** (có điều về nội dung hóa đơn và hóa đơn có mã của cơ quan thuế), và một lộ trình triển khai theo giai đoạn từ 09/2026 theo một bản tin. Chưa đọc được văn bản gốc: **không dùng các con số này cho đến khi đối chiếu**.

**ERP hiện có:** sổ cái, VAT, hóa đơn bán hàng, hóa đơn điện tử với adapter giả lập (`src/platform/einvoice`), dữ liệu kê khai VAT dạng CSV.

| Việc | Trạng thái |
|---|---|
| Đối chiếu NĐ 254/2026 (nội dung hóa đơn, hóa đơn có mã, thời điểm lập, huỷ/thay thế/điều chỉnh) với màn Hóa đơn | Chưa làm |
| Nhà cung cấp hóa đơn điện tử thật thay cho adapter giả lập | Chưa có |
| Quy định lưu trữ hóa đơn, chứng từ kế toán (thời hạn, định dạng) | Chưa tra |
| Chế độ kế toán áp dụng cho khách (TT 99/200/133 theo tài liệu hướng dẫn hiện có) | Cần xác nhận còn hiệu lực |

**Quyết định cần có:** ai là người chịu trách nhiệm pháp lý/kế toán xác nhận phần mềm đáp ứng quy định (chuyên gia thuế), vì kỹ thuật không thể tự kết luận.
