# Sơ đồ flow hoạt động — Vạn Vật Số ERP

Vẽ bằng [archify](https://github.com/tt-a1i/archify) (Apache-2.0). Mỗi sơ đồ là một file HTML độc lập: mở bằng trình duyệt, bấm vào khối để xem chi tiết, nút **Export** để xuất PNG/SVG. Sơ đồ tổng quan có liên kết sang từng sơ đồ chi tiết (bấm khối, hoặc Ctrl+click), sơ đồ chi tiết có nút **Back to parent**.

| # | Sơ đồ | Loại | Nội dung |
|---|---|---|---|
| 01 | [Tổng quan hoạt động](01-tong-quan.html) | architecture | Shell, quyền, lưu trữ, bus, phê duyệt và 8 phân hệ nghiệp vụ |
| 02 | [Bản đồ sự kiện](02-ban-do-su-kien.html) | architecture | Sự kiện và snapshot đi giữa các dịch vụ nền |
| 03 | [Bán hàng → thu tiền → hoa hồng](03-ban-hang-thu-tien.html) | workflow | Deal thắng, đơn bán, giao hàng, xuất kho, hóa đơn, phiếu thu, hoa hồng |
| 04 | [Mua hàng → chi trả](04-mua-hang-chi-tra.html) | workflow | PR, duyệt, PO theo ngưỡng, nhận hàng, GR-, hóa đơn mua, phiếu chi |
| 05 | [Phê duyệt dùng chung](05-phe-duyet.html) | lifecycle | pending → approved / rejected / withdrawn và các luồng dùng phê duyệt |
| 06 | [Dự án](06-du-an.html) | workflow | Deal thắng → dự án, nhiệm vụ, giờ, duyệt bảng giờ, ngân sách |
| 07 | [Nghỉ phép, chấm công, bảng lương](07-nghi-phep-bang-luong.html) | workflow | Đơn nghỉ, ngày phép, bảng lương, duyệt, chi trả, phiếu lương |
| 08 | [Tài liệu](08-tai-lieu.html) | lifecycle | Draft → In review → Approved, Changes asked, lưu trữ, xoá |
| 10 | [Các lớp nghiệp vụ và mô hình dữ liệu](10-lop-nghiep-vu-va-du-lieu.html) | explainer (1 trang, 4 sơ đồ) | VVS, khách hàng, quản trị hệ thống, quản trị tổ chức, nghiệp vụ; quyền theo đối tượng; 3 ERD |
| 09 | [Dịch vụ nền, số chứng từ, thông báo](09-dich-vu-nen-so-thong-bao.html) | workflow | Khởi động services, tạo lại phê duyệt, takeCode, thông báo |

Nguồn dữ liệu: `spec.md`, `structure.md`, `jobs-processing.md` và mã nguồn trên nhánh `vanvatso-erp` sau khi merge phân hệ Tài liệu.

## Sửa và dựng lại

Bản mô tả của từng sơ đồ nằm trong `src/` (JSON theo schema của archify). Sau khi sửa, dựng lại từ thư mục này:

```bash
node <archify>/bin/archify.mjs finalize workflow src/03-ban-hang-thu-tien.workflow.json 03-ban-hang-thu-tien.html --quality showcase
```

Trang 10 dựng từ `src/10/lop-nghiep-vu.archify.md` (chạy trong `src/10`): `finalize explainer lop-nghiep-vu.archify.md ../../10-lop-nghiep-vu-va-du-lieu.html --repo-root <repo>`.

Loại sơ đồ (`architecture`, `workflow`, `lifecycle`) là phần đuôi trong tên file JSON. Lệnh `finalize` kiểm tra schema, dựng HTML và chạy kiểm tra trên trình duyệt; nó tạo thêm các file biên nhận `*.json` không cần commit.

Ghi chú: các nút của trình xem (Export, Legend, Node index…) vẫn bằng tiếng Anh vì archify chưa có bản dịch tiếng Việt cho giao diện; nội dung sơ đồ là tiếng Việt.
