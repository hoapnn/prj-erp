// Giá vốn bình quân gia quyền di động theo từng (kho, hàng): hàm thuần, server và giao diện dùng chung.
// Số liệu một số dư là { qty, value } (value = tổng giá trị tồn, tính theo tiền hạch toán của tenant).
// Làm tròn theo số lẻ của tiền (prec: VND 0, USD 2); xuất hết tồn thì lấy đúng toàn bộ giá trị còn lại để không dư số lẻ.

const r3 = (x) => Math.round(x * 1000) / 1000;
const roundTo = (x, prec) => {
  // làm tròn theo số thập phân (3,015 → 3,02), đối xứng quanh 0; dịch dấu phẩy bằng chuỗi để tránh sai số nhị phân
  const a = Math.abs(x);
  const shifted = Number(`${Number(a.toPrecision(15))}e${prec}`);
  return (x < 0 ? -1 : 1) * Number(`${Math.round(shifted)}e-${prec}`);
};

/** Giá trị nhập: số lượng × đơn giá, làm tròn theo tiền */
export function receiptValue(qty, unitCost, prec) {
  return roundTo(Number(qty) * Number(unitCost), prec);
}

/** Giá trị xuất `qty` từ số dư `bal`. Ném lỗi mã 'insufficient' khi vượt tồn */
export function issueValue(bal, qty, prec) {
  const have = Number(bal?.qty) || 0;
  const q = Number(qty);
  if (!(q > 0)) throw Object.assign(new Error('Số lượng xuất phải lớn hơn 0'), { code: 'invalid' });
  if (r3(q) > r3(have)) throw Object.assign(new Error(`Tồn kho không đủ: còn ${r3(have)}, cần ${r3(q)}`), { code: 'insufficient', have: r3(have), need: r3(q) });
  if (r3(q) === r3(have)) return roundTo(Number(bal.value) || 0, prec);
  return roundTo(((Number(bal.value) || 0) * q) / have, prec);
}

/** Số dư sau một biến động (delta dương = nhập, âm = xuất) */
export function applyDelta(bal, qtyDelta, valueDelta, prec) {
  return { qty: r3((Number(bal?.qty) || 0) + qtyDelta), value: roundTo((Number(bal?.value) || 0) + valueDelta, prec) };
}

/** Đơn giá bình quân hiện tại của số dư (0 khi hết tồn) */
export function averageCost(bal, prec = 4) {
  const q = Number(bal?.qty) || 0;
  return q > 0 ? roundTo((Number(bal.value) || 0) / q, prec) : 0;
}

/**
 * Chạy một dãy biến động theo thứ tự trên cùng số dư, trả về giá trị từng dòng.
 * moves: [{ type: 'in' | 'out', qty, unitCost? (nhập) }] → [{ qty, value }]
 */
export function replay(moves, prec) {
  let bal = { qty: 0, value: 0 };
  return moves.map((m) => {
    if (m.type === 'in') {
      const v = receiptValue(m.qty, m.unitCost, prec);
      bal = applyDelta(bal, m.qty, v, prec);
      return { qty: m.qty, value: v, balance: bal };
    }
    const v = issueValue(bal, m.qty, prec);
    bal = applyDelta(bal, -m.qty, -v, prec);
    return { qty: m.qty, value: v, balance: bal };
  });
}
