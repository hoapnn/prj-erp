# Sổ các ngách tuân thủ ngoài lõi ISO (Vạn Vật Số ERP)

Lập 18/12/2026. Nguồn: **[Luật]** văn bản pháp luật, **[Ngoài ISO]** chuẩn ngoài ISO, **[Đề xuất]** công ty tự thiết kế.
Mọi dòng trích từ nguồn thứ cấp (tin pháp luật, blog) mang cờ `chua_doi_chieu_ban_goc`: phải đối chiếu văn bản gốc trước khi dựa vào.

| Ngách | Trạng thái | Tài liệu | Việc kế tiếp |
|---|---|---|---|
| Hóa đơn điện tử, kế toán, thuế | Cần đối chiếu luật; module e-invoice mới là bản giả lập | [einvoice-accounting-tax.md](einvoice-accounting-tax.md) | Đối chiếu NĐ 254/2026; thay adapter giả lập bằng nhà cung cấp thật |
| Lưu trữ dữ liệu trong nước, chuyển ra nước ngoài | Chưa xác nhận | [data-localization.md](data-localization.md) | Xác nhận nơi đặt dữ liệu; luật sư rà soát |
| Thanh toán (VietQR, VNPay, MoMo; thẻ) | Ngoài phạm vi PCI DSS hiện tại | [payments-pci.md](payments-pci.md) | Giữ dữ liệu thẻ ngoài hệ thống; đánh giá lại trước khi bật cổng thật |
| Chuỗi cung ứng phần mềm: SBOM, giấy phép, lỗ hổng | Có bằng chứng; **2 High ở bản chạy thật** | [supply-chain-sbom.md](supply-chain-sbom.md) | Nâng `fastify`, `zod`; chạy quét theo chu kỳ |
| Khả năng truy cập (WCAG) | axe: 0 lỗi trên 5 màn hình sau khi sửa; **chưa kết luận AA** | [accessibility.md](accessibility.md) | Quét hết module, kiểm tay, rồi ghi `wcag_level` |
| AI (ISO/IEC 42001) | Không áp dụng hiện tại | [ai-42001.md](ai-42001.md) | Mở lại khi thêm tính năng AI |
| EU CRA | Không áp dụng (chỉ bán tại VN) | mục dưới | Mở lại nếu bán sang EU |
| IoT | Đã gỡ khỏi `components` (ERP không kèm thiết bị) | `project.json` | Mở lại khi có thiết bị; khai `iot_category`, thời hạn hỗ trợ |
| Nhật ký sự kiện (8.15, 8.16 của 27002) | Đã làm, là bằng chứng cho SoA | `server/src/platform/eventlog*.ts` | Lập quy trình xem xét log định kỳ |

**EU CRA:** nghĩa vụ báo cáo từ 11/09/2026, áp đầy đủ từ 11/12/2027 (bảng mục 2 của skill). ERP chỉ bán tại Việt Nam nên chưa áp dụng.
