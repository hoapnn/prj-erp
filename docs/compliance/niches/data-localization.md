# Lưu trữ dữ liệu trong nước và chuyển dữ liệu ra nước ngoài

**Tra 18/12/2026 (`chua_doi_chieu_ban_goc`):** Luật Dữ liệu **60/2024/QH15**, ban hành 30/11/2024, hiệu lực **01/7/2025**. Quy định cụ thể về chuyển dữ liệu xuyên biên giới nằm trong luật này, Luật BVDLCN 91/2025/QH15 và nghị định hướng dẫn (NĐ 356/2025/NĐ-CP); chưa đọc điều khoản chi tiết.

**Thực trạng kỹ thuật:** dữ liệu khách của VVS lưu trên máy chủ on-prem của VVS (PostgreSQL); truy cập qua Cloudflare Tunnel, nên lưu lượng đi qua hạ tầng của nhà cung cấp tunnel (dữ liệu truyền, không lưu trữ).

| Câu hỏi | Trả lời |
|---|---|
| Máy chủ đặt ở đâu (quốc gia, địa chỉ)? | `<công ty điền>` |
| Có bản sao lưu ngoài nước không? | `<công ty điền>` |
| Nhà cung cấp tunnel/DNS có xử lý dữ liệu cá nhân không? | `<cần đánh giá>`; đưa vào đánh giá nhà cung cấp (5.19–5.22) |
| Khách triển khai tại máy khách (DB ở khách) | VVS không giữ dữ liệu; vẫn là bên cung cấp phần mềm |

Việc làm: luật sư rà soát điều khoản về chuyển dữ liệu; ghi kết luận vào `privacy/dpia`.
