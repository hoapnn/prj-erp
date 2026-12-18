# Phân loại kết quả SAST (Opengrep 2.2.0, quy tắc tự viết `tools/sast-rules/erp.yml`), 18/12/2026

Phạm vi: `src/` và `server/src/` (604 file, 8 quy tắc). Tệp thô: `evidence/sast.sarif` (65 phát hiện).

| Quy tắc | Số | Kết luận | Lý do |
|---|---|---|---|
| `erp-sql-template-concat` | 46 | **0 xác nhận** (dương tính giả) | Mọi chỗ chèn vào chuỗi SQL là định danh hoặc đoạn cố định của máy chủ: tên bảng và danh sách cột lấy từ cấu hình (`c.table`, `PARTNER_COLS`, `ORDER_SELECT`...), mệnh đề `WHERE` ghép từ các điều kiện cố định có tham số `$n`, `limit` và `offset` đã ép về số trong khoảng cho phép. Giá trị do người dùng gửi luôn đi qua tham số. Đã đối chiếu `platform/records.ts`, `master/*`, `assets/service.ts`, `finance/einvoice.ts`, `purchasing/*`, `inventory/stock.ts`, `sales/service.ts` |
| `erp-weak-random-token` | 19 | **0 xác nhận** (mức cảnh báo, không phải High) | Chỉ có ở mã web phía trình duyệt: sinh mã tạm cho bản ghi, tham chiếu giả lập, dữ liệu IoT mô phỏng. Không sinh token hay mật khẩu; máy chủ không dùng `Math.random` |
| `erp-js-eval`, `erp-js-exec-dynamic`, `erp-react-dangerous-html`, `erp-dom-innerhtml`, `erp-tls-verify-off`, `erp-hardcoded-secret` | 0 | không có phát hiện | |

**`sast_high` = 0 (đã phân loại).** Hạn chế: quy tắc do công ty tự viết, ít, chưa phủ OWASP Top 10 đầy đủ; kết quả này không tương đương một bộ quy tắc SAST đầy đủ. Mức `error` trong SARIF đếm thô là 46, nên `iso_gate.py collect` sẽ ghi sai `sast_high` nếu không đính chính bằng tệp này; số đo đã được đính chính tay trong `metrics.json` kèm đường dẫn tới tệp này.
