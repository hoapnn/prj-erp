# Thanh toán và PCI DSS

**Chuẩn hiện hành (tra 18/12/2026):** PCI DSS **v4.0.1**; mọi yêu cầu từng "future-dated" đã bắt buộc từ **31/03/2025**.

**Thực trạng:** mã nguồn ERP không lưu số thẻ (tìm `card_number`, `cvv`, `pan` chỉ thấy bộ che dữ liệu `server/src/platform/redact.ts`). Tích hợp VietQR, VNPay, MoMo hiện là **giả lập**, nên chưa có luồng dữ liệu thẻ.

**Quyết định thiết kế [Đề xuất]:** giữ dữ liệu thẻ **ngoài phạm vi**: khi bật cổng thật, dùng trang thanh toán của nhà cung cấp (chuyển hướng hoặc iframe do họ cung cấp) để ERP chỉ nhận mã giao dịch. Nếu sau này ERP chạm vào dữ liệu thẻ, phải xác định cấp độ và mẫu tự đánh giá PCI DSS trước.

| Việc | Trạng thái |
|---|---|
| Xác nhận bằng văn bản "ERP không lưu, xử lý hay truyền dữ liệu thẻ" | Chờ chủ sản phẩm ký |
| Đánh giá nhà cung cấp cổng thanh toán (chứng nhận của họ) | Chưa làm |
