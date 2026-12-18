# Khả năng truy cập (WCAG / ISO/IEC 40500)

**Tool đề xuất:** `axe-core` (giấy phép **MPL-2.0**, đã kiểm ngày 18/12/2026). Chạy tự động chỉ phát hiện một phần lỗi, nên không thay cho kiểm thủ công và bộ đọc màn hình.

**Kết quả quét 18/12/2026** (`evidence/wcag-axe.json`, WCAG 2.0/2.1 A và AA, màn hình 1360 px; 5 màn hình: đăng nhập, trang chủ, CRM/Deals, Bán hàng/Đơn hàng, Quản trị/Người dùng; giao diện sáng và tối):

| Lần quét | Kết quả |
|---|---|
| Trước khi sửa | 10 lượt quét đều có lỗi mức serious: color-contrast (đến 23 phần tử/trang), label-content-name-mismatch, nested-interactive (21 thẻ Deal) |
| Sau khi sửa (cùng ngày) | **0 lỗi** ở cả 10 lượt (5 màn hình × sáng/tối) |

**Đã sửa:** (1) chữ phụ `ink-3`, `ink-4` đậm hơn ở giao diện sáng, sáng hơn ở giao diện tối; màu cứng `#9a6a0c` và `#c4552a` đậm hơn; select lọc Owner dùng token `soft` để theo giao diện tối; (2) chữ viết tắt của Avatar không còn nằm trong DOM dạng văn bản (vẽ bằng CSS), nút chỉ có avatar giữ tên truy cập từ `aria-label`; nút chuyển ứng dụng có tên chứa chữ hiển thị; thẻ quota bỏ `aria-label` thừa; (3) thẻ Deal không còn `role=button` bọc `select`: tên Deal là nút thật mở chi tiết, bấm vào thẻ vẫn mở như cũ.
Cũng sửa `scripts/gen-dark-colors.mjs`: biểu thức chính quy không thay được khối đã sinh, nên quy tắc màu tối bị cũ.

**Kết luận (giữ thận trọng):** axe tự động hết lỗi trên 5 màn hình, **nhưng chưa phải kết luận đạt WCAG 2.1 AA**: còn 14 module chưa quét, axe chỉ bắt một phần tiêu chí, chưa kiểm bàn phím và bộ đọc màn hình bằng tay. Vì vậy `wcag_level` **chưa ghi vào `metrics.json`** (dòng 7 chưa có số đo). Việc kế tiếp: quét toàn bộ màn hình (có thể dùng sweep E2E hiện có), kiểm tay theo danh sách WCAG, rồi mới ghi `wcag_level` kèm biên bản.
