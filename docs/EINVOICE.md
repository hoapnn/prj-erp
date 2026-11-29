# Hoá đơn điện tử: lớp adapter cho nhiều nhà cung cấp

Thiết kế cho mục 3.8 của DB Plan v2. Phần logic thuần đã có ở `src/platform/einvoice/` và test ở `tests/unit/einvoice.test.js`;
chưa có màn hình, chưa gọi nhà cung cấp thật.

Căn cứ: Nghị định 123/2020/NĐ-CP, Thông tư 78/2021/TT-BTC, Nghị định 70/2025/NĐ-CP sửa đổi Nghị định 123.
**Phải đối chiếu văn bản hiện hành trước khi phát hành thật**; mã ở đây chỉ kiểm tra các điểm hình thức.

## 1. Ý tưởng
ERP chỉ biết một mô hình chuẩn `EInvoiceDraft`. Mỗi nhà cung cấp (Viettel S-Invoice, VNPT, MISA meInvoice, BKAV,
EasyInvoice, M-Invoice…) là một adapter cùng giao diện, tự đổi mô hình chuẩn sang JSON hoặc XML của họ và đổi lỗi của họ về
mã lỗi chung. Thêm nhà cung cấp là viết thêm một adapter, không sửa Tài chính.

```
Tài chính: Phát hành HD-2026-0007
  → outbox finance.invoice.issued
  → việc nền finance.einvoice: draftFromInvoice → validateDraft → adapter.issue (idempotencyKey)
       ├ thành công: lưu số, ký hiệu, mã tra cứu, mã CQT; gắn lên hoá đơn; gửi email người mua
       ├ lỗi tạm thời (provider_down, rate_limited, tax_authority_down): thử lại sau 1, 5, 15, 60, 360 phút
       └ lỗi dữ liệu hoặc kết nối (invalid, auth, quota, state): dừng, thông báo kế toán, hiện lỗi theo trường
```

## 2. Mô hình chuẩn (`model.js`)
| Phần | Trường |
|---|---|
| Chung | `templateCode` (ký hiệu mẫu số 1–6), `series` (ký hiệu 6 ký tự, ví dụ `C26TAA`), `issueDate`, `currency`, `fxRate`, `paymentMethod` |
| Người bán | `name`, `taxCode`, `address`, `phone`, `bank` (từ hồ sơ tổ chức) |
| Người mua | `name`, `taxCode` (không bắt buộc với cá nhân), `address`, `email`, `contactName` (từ đối tác) |
| Dòng | `no`, `kind` (`goods`, `discount`, `note`), `code`, `name`, `unit`, `qty`, `price`, `discountRate`, `discount`, `amount`, `vat` (`0`, `5`, `8`, `10`, `exempt` = KCT, `notDeclared` = KKKNT) |
| Tổng | `byRate[]` (tiền hàng và tiền thuế từng thuế suất), `net`, `vat`, `total`, `inWords`, `totalVnd` |
| Tham chiếu | `ref.invoiceId`, `ref.invoiceNumber` (số HD- nội bộ) |

Quy tắc đã cài:
- Ký hiệu hoá đơn: chữ đầu `C` (có mã của cơ quan thuế) hoặc `K` (không mã), hai số năm lập, một chữ loại (`T D L M N B G H`),
  hai chữ người bán tự đặt. Năm trong ký hiệu phải khớp năm của ngày lập.
- Mã số thuế: 10 số, 10 số + `-` + 3 số, hoặc 12 số (số định danh cá nhân).
- Tiền thuế tính trên tổng tiền hàng của từng thuế suất rồi làm tròn một lần, nên tổng in ra không lệch vì làm tròn từng dòng.
  VND làm tròn đến đồng, ngoại tệ đến 2 chữ số thập phân.
- Số tiền bằng chữ (`words.js`): "một trăm linh năm", "hai mươi mốt", "hai mươi tư", "mười lăm", "một nghìn không trăm linh năm",
  "năm nghìn tỷ…"; có USD (đô la Mỹ, xu).
- `validateDraft` trả lỗi theo trường (`seller.taxCode:taxCode`, `lines.2.qty:qty`…) để giao diện tô đúng ô.

## 3. Giao diện adapter (`adapter.js`)
| Hàm | Việc |
|---|---|
| `testConnection(config)` | Kiểm tra thông tin đăng nhập, chứng thư số khi quản trị cấu hình |
| `issue(draft, { idempotencyKey })` | Phát hành hoá đơn gốc; gọi lại cùng khoá trả về đúng hoá đơn cũ |
| `replace(ref, draft, { idempotencyKey, reason })` | Hoá đơn thay thế; hoá đơn gốc chuyển `replaced` |
| `adjust(ref, draft, { idempotencyKey, reason })` | Hoá đơn điều chỉnh; hoá đơn gốc chuyển `adjusted` |
| `cancel(ref, reason)` | Huỷ, chỉ khi quy định và nhà cung cấp cho phép |
| `status(ref)` | Trạng thái: `issued`, `sent`, `accepted`, `rejected`, `replaced`, `adjusted`, `cancelled` |
| `download(ref, 'pdf' \| 'xml')` | Bản thể hiện và tệp XML gốc |

Mã lỗi chung: `invalid`, `auth`, `not_found`, `state`, `quota` (không thử lại); `rate_limited`, `provider_down`,
`tax_authority_down`, `unknown` (thử lại). `runEInvoiceJob` là một lần chạy của việc nền: trả về `issued`, `queued`
(kèm `nextAt`) hoặc `failed`. Khoá chống trùng: `tenant:invoice:kind[:related]`, khớp ràng buộc
`UNIQUE(tenant_id, invoice_id, kind)` của bảng `einvoice`.

`createMockAdapter()` chạy trong bộ nhớ: đánh số theo mẫu số + ký hiệu, có mã tra cứu và mã CQT giả, XML theo tên thẻ của
định dạng chuẩn (`HDon`, `TTChung`, `NBan`, `NMua`, `DSHHDVu`, `TToan`). Dùng cho bản demo, tenant sandbox và test; có thể
giả lập sự cố qua tham số `fail`.

## 4. Dữ liệu (theo DB Plan v2 mục 3.8)
`einvoice_provider`, `einvoice_config` (nhà cung cấp, mẫu số, ký hiệu, `sandbox`/`production`, tham chiếu bí mật),
`einvoice_field_map` (mapping riêng của tenant), `einvoice` (một dòng cho mỗi lần phát hành, kèm request/response, số lần thử,
lỗi cuối, khoá PDF/XML trong object storage). Thông tin đăng nhập nhà cung cấp chỉ nằm ở kho bí mật của backend.

## 5. Giao diện sẽ làm (khi nối vào demo)
- Quản trị → Tích hợp: thẻ "Hoá đơn điện tử": chọn nhà cung cấp, mẫu số, ký hiệu, môi trường, nút kiểm tra kết nối.
- Tài chính → Hoá đơn: sau "Phát hành" hiện trạng thái hoá đơn điện tử (đang gửi, đã cấp số, lỗi), số và ký hiệu hợp pháp,
  mã tra cứu, tải PDF/XML; hoá đơn lỗi có nút "Lập hoá đơn thay thế" hoặc "Điều chỉnh" với lý do bắt buộc.
- Số hợp pháp là số do hệ thống hoá đơn điện tử cấp; số HD- giữ làm số nội bộ và vẫn dùng để thu tiền, đối chiếu.

## 6. Câu hỏi còn mở
1. Tenant đầu tiên dùng nhà cung cấp nào? Adapter thật đầu tiên làm theo nhà cung cấp đó, cần tài khoản thử nghiệm của họ.
2. Hoá đơn có mã (`C`) hay không mã (`K`)? Ảnh hưởng thời điểm giao hoá đơn cho người mua.
3. Ký số: chứng thư số đặt ở nhà cung cấp (ký từ xa) hay ở máy chủ của tenant (HSM/USB token)?
