# Kế toán: sổ cái kép và hệ thống tài khoản

Logic thuần ở `src/platform/accounting/` (không React, không storage), để backend dùng lại nguyên vẹn. Chưa có màn hình;
các phân hệ vẫn hiển thị bút toán như trước. Test: `tests/unit/ledger.test.js`.

## Hệ thống tài khoản
- `chart-tt200.js`: Thông tư 200/2014/TT-BTC, cấp 1 đến cấp 3 (ví dụ 333 → 3331 → 33311).
- `chart-tt133.js`: Thông tư 133/2016/TT-BTC cho doanh nghiệp nhỏ và vừa, và bảng `TT200_TO_TT133`.
- `makeChart` suy ra cấp, tài khoản cha, tính chất (tài sản, nợ phải trả, vốn, doanh thu, chi phí) và số dư thông thường
  theo chữ số đầu; tài khoản điều chỉnh giảm (214, 229, 419, 521) có số dư ngược lại.
- `toTT133(code)`: tài khoản TT133 tương ứng. Khác biệt chính: 211x/212x/213x → 2111/2112/2113, 641x → 6421 (chi phí bán hàng),
  642x → 6422, 521x → 5111 (TT133 ghi giảm trừ thẳng vào doanh thu), 621/622/623/627 → 154, 244 → 1386, 344 → 3386.
  Trả về null khi TT133 không có tài khoản tương ứng (113, 243, 347, 412, 441, 461…).

## Sổ cái
- Số tiền là số nguyên theo đơn vị nhỏ nhất (đồng; cent nếu là USD).
- `validateEntry(entry, chart)`: mã lỗi `date`, `lines`, `amount`, `side`, `account`, `detail` (phải ghi vào tài khoản chi tiết
  nhất), `unbalanced`, `empty`.
- `post(ledger, entry)` trả sổ mới, đánh số `BT-000001`…, từ chối kỳ đã khoá (`closed`) và số trùng (`duplicate`).
  Không sửa hay xoá bút toán đã ghi; sửa sai bằng `reverse(ledger, id, date)` (đảo một lần).
- `closeThrough(ledger, 'YYYY-MM')` khoá sổ theo thứ tự; `reopen`.
- Báo cáo: `trialBalance` (bảng cân đối số phát sinh: đầu kỳ, phát sinh, cuối kỳ, cộng dồn lên cấp trên, cờ `balanced`),
  `balance` (số dư theo chiều thông thường), `accountLedger` (sổ chi tiết có tài khoản đối ứng và số dư lũy kế).
- `closingEntries`: kết chuyển cuối kỳ: 521x → 511, doanh thu và thu nhập (511, 515, 711) → 911, chi phí (632, 635, 641,
  642, 811, 821) → 911, lãi hoặc lỗ → 4212.
- `entryFromPairs`: đổi các cặp `{ debit, credit, amount }` mà Tài sản và Thu phí đang sinh ra thành một bút toán kép.

## Bước tiếp
- Thêm cài đặt "Chế độ kế toán" (TT200 hoặc TT133) cho tổ chức; phân hệ sinh bút toán theo chế độ đó (`toTT133`).
- Ghi sổ thật từ: hoá đơn bán (131/511/33311), phiếu thu (111, 112/131), hoá đơn mua (152, 156, 642…/1331/331), phiếu chi,
  xuất kho giá vốn (632/156), lương (642/334, 334/3383…), khoá sổ Tài sản.
- Bảng `journal_entries` / `journal_lines` theo DB Plan v2; ràng buộc cân Nợ Có ở cả CSDL.
