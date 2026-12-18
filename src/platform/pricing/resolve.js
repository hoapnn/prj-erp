// Chọn đơn giá cho một dòng bán: hàm thuần, không đụng CSDL (server đọc dữ liệu rồi gọi vào đây).
// Thứ tự ưu tiên bảng giá: của đối tác > của nhóm đối tác > mặc định theo tiền tệ > giá niêm yết trên hàng.
// Trong một bảng giá: lấy bậc số lượng cao nhất mà qty đạt (min_qty <= qty).

const num = (x) => Number(x);

/** Bảng giá còn hiệu lực vào `date` (YYYY-MM-DD), đúng tiền tệ, đang dùng */
export function listUsable(list, currency, date) {
  return !!list && list.active !== false && list.currency === currency && (!list.valid_from || list.valid_from <= date) && (!list.valid_to || list.valid_to >= date);
}

/** Giá theo bậc số lượng trong một bảng giá; null nếu hàng không có trong bảng giá hoặc qty chưa đạt bậc nào */
export function tierPrice(items, productId, qty) {
  let best = null;
  for (const it of items) {
    if (it.product_id !== productId) continue;
    if (num(it.min_qty) > qty) continue;
    if (!best || num(it.min_qty) > num(best.min_qty)) best = it;
  }
  return best ? num(best.unit_price) : null;
}

/**
 * @param {object} a
 * @param {{id:string, unit_price:number|string}} a.product
 * @param {number} a.qty
 * @param {string} a.currency        tiền tệ của chứng từ
 * @param {string} a.tenantCurrency  tiền tệ gốc của tenant: giá niêm yết trên hàng chỉ dùng cho tiền tệ này
 * @param {string} a.date
 * @param {Array} a.lists            các bảng giá ứng viên theo thứ tự ưu tiên: [{ source, list, items }]
 * @returns {{ unitPrice: number|null, source: string }}  source: 'partner' | 'group' | 'default' | 'list' | 'product' | 'none'
 */
export function resolvePrice({ product, qty, currency, tenantCurrency, date, lists }) {
  for (const c of lists) {
    if (!listUsable(c.list, currency, date)) continue;
    const p = tierPrice(c.items, product.id, qty);
    if (p !== null) return { unitPrice: p, source: c.source };
  }
  if (currency === tenantCurrency) return { unitPrice: num(product.unit_price), source: 'product' };
  return { unitPrice: null, source: 'none' };
}

/** Quy đổi số lượng theo đơn vị phụ về đơn vị cơ sở: 3 thùng × 24 = 72 */
export function toBaseQty(qty, factor) {
  return Math.round(qty * num(factor) * 1000) / 1000;
}
