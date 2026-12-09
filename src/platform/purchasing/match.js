// Mua hàng: đối chiếu ba bên (đặt ≥ nhận ≥ hoá đơn) và hạn mức duyệt. Hàm thuần, server và giao diện dùng chung.
// Số lượng làm tròn 3 chữ số như kho (src/platform/stock/cost.js).

const r3 = (x) => Math.round(Number(x) * 1000) / 1000;

/** Số lượng còn có thể nhận của một dòng đơn mua */
export const openToReceive = (l) => Math.max(0, r3(Number(l.qty) - Number(l.receivedQty || 0)));
/** Số lượng đã nhận mà chưa có hoá đơn của người bán */
export const openToBill = (l) => Math.max(0, r3(Number(l.receivedQty || 0) - Number(l.billedQty || 0)));

/**
 * Kiểm tra một lần nhận hoặc lập hoá đơn so với dòng đơn.
 * kind: 'receive' | 'bill'; wanted: [{ lineNo, qty }]. Trả về danh sách lỗi (rỗng = hợp lệ).
 */
export function checkMatch(kind, orderLines, wanted) {
  const errors = [];
  const seen = new Set();
  for (const w of wanted) {
    const l = orderLines.find((x) => x.lineNo === w.lineNo);
    if (!l) { errors.push({ lineNo: w.lineNo, code: 'unknown_line' }); continue; }
    if (seen.has(w.lineNo)) { errors.push({ lineNo: w.lineNo, code: 'duplicate_line' }); continue; }
    seen.add(w.lineNo);
    if (!(Number(w.qty) > 0)) { errors.push({ lineNo: w.lineNo, code: 'qty_not_positive' }); continue; }
    const open = kind === 'receive' ? openToReceive(l) : openToBill(l);
    if (r3(w.qty) > open) errors.push({ lineNo: w.lineNo, code: kind === 'receive' ? 'over_receive' : 'over_bill', open, wanted: r3(w.qty) });
  }
  return errors;
}

/** Trạng thái đơn sau khi nhận: partial khi còn dòng chưa nhận đủ, received khi đủ mọi dòng */
export const orderStatusAfterReceive = (lines) => (lines.every((l) => r3(l.receivedQty) >= r3(l.qty)) ? 'received' : 'partial');

/** Đơn có cần người có quyền duyệt không: tổng (quy đổi tiền hạch toán) từ hạn mức trở lên; hạn mức 0 = mọi đơn đều cần duyệt */
export const needsApproval = (totalBase, limit) => Number(totalBase) >= Number(limit);

/** Hạn thanh toán: ngày hoá đơn + số ngày công nợ của người bán (yyyy-mm-dd, tính theo UTC để không lệch múi giờ) */
export function dueDate(date, terms) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + Math.max(0, Math.floor(Number(terms) || 0)));
  return d.toISOString().slice(0, 10);
}
