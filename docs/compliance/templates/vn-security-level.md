# Xác định cấp độ an toàn hệ thống thông tin: Vạn Vật Số ERP

> **BẢN NHÁP, CHƯA DUYỆT** (18/12/2026). Căn cứ: Luật An ninh mạng 116/2025/QH15 (hiệu lực 01/07/2026), NĐ 331/2026/NĐ-CP, yêu cầu kỹ thuật theo TCVN 14423:2026. Tôi **chưa đọc văn bản gốc** (`chua_doi_chieu_ban_goc`): bảng tiêu chí xác định cấp độ, hồ sơ thẩm định và cơ quan thẩm định phải lấy từ NĐ 331/2026. **Skill không kết luận cấp độ thay công ty**, nên `vn_security_level` vẫn để trống.

## 1. Hệ thống
Dịch vụ SaaS ERP đa tổ chức, đặt trên máy chủ on-prem của VVS, truy cập qua Internet (Cloudflare Tunnel). Triển khai tại máy khách là hệ thống khác, đánh giá riêng.

## 2. Sự kiện phục vụ xác định cấp độ (từ repo)
| Yếu tố | Sự kiện |
|---|---|
| Loại thông tin xử lý | Dữ liệu doanh nghiệp (kế toán, hóa đơn, công nợ, kho, mua bán); dữ liệu cá nhân nhân viên và liên hệ khách (lương, ngân hàng, mã số thuế); dữ liệu đăng nhập |
| Dữ liệu nhạy cảm đặc biệt | Không có dữ liệu sức khỏe, sinh trắc, trẻ em |
| Số tổ chức dùng | `<…>` (demo: 3 tenant) |
| Người dùng cuối | `<…>` |
| Phạm vi ảnh hưởng nếu hỏng hoặc lộ | Hoạt động kế toán và nhân sự của các tổ chức khách; nghĩa vụ thuế |
| Tích hợp ngoài | Hóa đơn điện tử, thanh toán (hiện giả lập) |
| Biện pháp hiện có | Xem `soa.csv` (18/93 control có bằng chứng): RLS tách tenant, phân quyền, MFA, nhật ký, che dữ liệu |

## 3. Việc cần làm (không tự suy ra được)
1. Đọc NĐ 331/2026 và tra tiêu chí cấp độ cho đúng loại hệ thống này.
2. Công ty (và cơ quan có thẩm quyền, nếu luật yêu cầu) xác định cấp độ; ghi căn cứ.
3. Với cấp xác định, lập danh sách biện pháp theo TCVN 14423:2026 và điền cột `map_khac` trong SoA.
4. Điền kết quả dưới đây rồi chuyển file thành `legal/vn-security-level.md` và khai `vn_security_level` (1–5) trong `project.json`.

## 4. Kết luận (công ty điền)
Cấp độ: `<1–5>` · Căn cứ: `<điều, khoản>` · Người thẩm định: `<…>` · Cơ quan: `<…>` · Ngày: `<…>`
