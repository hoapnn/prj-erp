# Khả năng truy cập (WCAG / ISO/IEC 40500)

**Tool đề xuất:** `axe-core` (giấy phép **MPL-2.0**, đã kiểm ngày 18/12/2026). Chạy tự động chỉ phát hiện một phần lỗi, nên không thay cho kiểm thủ công và bộ đọc màn hình.

**Kết quả quét 18/12/2026** (`evidence/wcag-axe.json`, WCAG 2.0/2.1 A và AA, màn hình 1360 px, sáng và tối):

| Trang | Lỗi (mức, số phần tử), giao diện sáng |
|---|---|
| Đăng nhập | color-contrast (serious, 16) |
| Trang chủ | color-contrast (23), label-content-name-mismatch (3) |
| CRM / Deals | label-content-name-mismatch (17), nested-interactive (21) |
| Bán hàng / Đơn hàng | color-contrast (15), label-content-name-mismatch (2) |
| Quản trị / Người dùng | label-content-name-mismatch (3) |

Giao diện tối có cùng nhóm lỗi (tương phản ít hơn ở trang chủ và đơn hàng). **Không có lỗi critical.**

**Kết luận:** hiện **chưa đạt mức AA** (`wcag_level` không được ghi là 2). Dòng 7 của bảng tiêu chí đề xuất C2 (AA) là mục tiêu, cần sửa trước khi chào.
Việc sửa: (1) nâng độ tương phản chữ phụ; (2) nhãn truy cập phải chứa nguyên văn tên hiển thị; (3) bỏ phần tử tương tác lồng nhau trong thẻ Deal.
