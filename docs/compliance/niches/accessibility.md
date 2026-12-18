# Khả năng truy cập (WCAG / ISO/IEC 40500)

**Tool đề xuất:** `axe-core` (giấy phép **MPL-2.0**, đã kiểm ngày 18/12/2026). Chạy tự động chỉ phát hiện một phần lỗi, nên không thay cho kiểm thủ công và bộ đọc màn hình.

**Kết quả quét 18/12/2026** (`evidence/wcag-axe.json`, WCAG 2.0/2.1 A và AA, màn hình 1360 px; 5 màn hình: đăng nhập, trang chủ, CRM/Deals, Bán hàng/Đơn hàng, Quản trị/Người dùng; giao diện sáng và tối):

| Lần quét | Kết quả |
|---|---|
| Trước khi sửa | 10 lượt quét đều có lỗi mức serious: color-contrast (đến 23 phần tử/trang), label-content-name-mismatch, nested-interactive (21 thẻ Deal) |
| Sau khi sửa (cùng ngày) | **0 lỗi** ở cả 10 lượt (5 màn hình × sáng/tối) |

**Đã sửa:** (1) chữ phụ `ink-3`, `ink-4` đậm hơn ở giao diện sáng, sáng hơn ở giao diện tối; màu cứng `#9a6a0c` và `#c4552a` đậm hơn; select lọc Owner dùng token `soft` để theo giao diện tối; (2) chữ viết tắt của Avatar không còn nằm trong DOM dạng văn bản (vẽ bằng CSS), nút chỉ có avatar giữ tên truy cập từ `aria-label`; nút chuyển ứng dụng có tên chứa chữ hiển thị; thẻ quota bỏ `aria-label` thừa; (3) thẻ Deal không còn `role=button` bọc `select`: tên Deal là nút thật mở chi tiết, bấm vào thẻ vẫn mở như cũ.
Cũng sửa `scripts/gen-dark-colors.mjs`: biểu thức chính quy không thay được khối đã sinh, nên quy tắc màu tối bị cũ.

**Quét toàn bộ (cùng ngày, màn hình 1512x822 và điện thoại 390x844):** `tests/e2e/a11y-sweep.spec.js` chạy axe-core trên **19 module, 130 trang, giao diện sáng và tối, máy tính và điện thoại**: **0 lỗi**, 76/76 bài qua. Lần đầu quét có 239 lỗi (chủ yếu tương phản), ngoài ra là vùng cuộn không focus được, `dl` sai cấu trúc, nhãn nút không chứa chữ hiển thị.
Sửa thêm: màu chữ cố định dạng `text-[#hex]` (23 màu) và `text-red-600`, `text-amber-600` được làm đậm đủ 4.5:1; `ink-3`, `ink-4` đậm hơn nữa; thẻ sự kiện đã xong ở lịch CRM không còn mờ 50%; vùng cuộn của trang và ma trận quyền focus được bằng bàn phím; nút mở hồ sơ, nút Explore bỏ `aria-label` lệch chữ hiển thị.
Bài quét nằm trong bộ E2E nên mỗi lần chạy sẽ báo nếu có lỗi mới. Axe đo cả lúc chữ đang mờ dần, nên bài chờ 1,2 giây cho hiệu ứng vào trang kết thúc.

**Kết luận (giữ thận trọng):** axe tự động hết lỗi, **nhưng chưa phải kết luận đạt WCAG 2.1 AA**: axe chỉ bắt một phần tiêu chí, chưa kiểm bàn phím và bộ đọc màn hình bằng tay. Vì vậy `wcag_level` **chưa ghi vào `metrics.json`**. Việc kế tiếp: kiểm tay theo danh sách WCAG 2.1 AA, rồi ghi `wcag_level` kèm biên bản.

**Quét điện thoại (bổ sung):** bài quét phát hiện vùng cuộn ngang (bảng, dải) không focus được bằng bàn phím, nhãn nút lệch chữ hiển thị ở danh sách người dùng. Đã sửa bằng một đoạn mã ở khung ứng dụng (`src/shell/App.jsx`) gắn tab stop cho mọi vùng tràn mà không chứa phần tử focus được, và đưa vùng cuộn ra ngoài `fieldset disabled` (axe coi phần tử trong fieldset bị khoá là không focus được).
