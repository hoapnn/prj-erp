// Hạch toán tự động: chứng từ → bút toán kép (Q7 = B, migration 0009). Logic thuần, dùng chung frontend/backend, có unit test.
// Số tiền vào đây đã quy đổi sang tiền hạch toán và là số nguyên theo đơn vị nhỏ nhất (đồng; cent nếu tiền hạch toán là USD).
// Tài khoản truyền vào theo vai trò (receivable, revenue, vatOut, cash, bank, fxGain, fxLoss), tra từ gl_posting_rule
// theo chế độ kế toán của tenant, nên cùng một hàm dùng được cho TT99, TT200, TT133.

const int = (n, what) => {
  if (!Number.isSafeInteger(n)) throw new RangeError(`${what}: cần số nguyên đơn vị nhỏ nhất, nhận ${n}`);
  return n;
};
const line = (account, debit, credit, extra = {}) => ({ account, debit, credit, ...extra });

/**
 * Phân bổ `total` cho các phần theo trọng số (số nguyên), phần dư làm tròn dồn vào phần lớn nhất để tổng khớp tuyệt đối.
 * Dùng khi tổng doanh thu quy đổi của các dòng lệch đầu phiếu vì làm tròn từng dòng.
 */
export function fitTo(parts, total) {
  int(total, 'total');
  const sum = parts.reduce((s, p) => s + int(p, 'part'), 0);
  const out = [...parts];
  if (!out.length) return out;
  let big = 0;
  for (let i = 1; i < out.length; i++) if (Math.abs(out[i]) > Math.abs(out[big])) big = i;
  out[big] += total - sum;
  return out;
}

/**
 * Hoá đơn bán phát hành: Nợ phải thu (tổng) / Có doanh thu (từng dòng, chiều mặt hàng) / Có thuế GTGT đầu ra.
 * @param {{ totalBase: number, netBase: number, vatBase: number, partnerId?: string, branchId?: string,
 *           lines: { netBase: number, itemId?: string }[] }} inv
 * @param {{ receivable: string, revenue: string, vatOut: string }} acc
 */
export function invoiceLines(inv, acc) {
  if (int(inv.totalBase, 'totalBase') !== int(inv.netBase, 'netBase') + int(inv.vatBase, 'vatBase')) throw new RangeError('Tổng quy đổi phải bằng tiền hàng + thuế quy đổi');
  const dims = { partnerId: inv.partnerId ?? null, branchId: inv.branchId ?? null };
  const revenue = fitTo(inv.lines.map((l) => l.netBase), inv.netBase);
  const out = [line(acc.receivable, inv.totalBase, 0, dims)];
  inv.lines.forEach((l, i) => {
    if (revenue[i] !== 0) out.push(revenue[i] > 0 ? line(acc.revenue, 0, revenue[i], { ...dims, itemId: l.itemId ?? null }) : line(acc.revenue, -revenue[i], 0, { ...dims, itemId: l.itemId ?? null }));
  });
  if (inv.vatBase > 0) out.push(line(acc.vatOut, 0, inv.vatBase, dims));
  return out.filter((l) => l.debit !== 0 || l.credit !== 0);
}

/**
 * Phiếu thu: Nợ tiền mặt/tiền gửi (theo tỷ giá ngày thu) / Có phải thu (phần trừ nợ theo tỷ giá ghi nhận hoá đơn,
 * phần trả trước theo tỷ giá ngày thu). Chênh lệch tỷ giá đã thực hiện: lãi Có 515, lỗ Nợ 635.
 * @param {{ amountBase: number, method: string, partnerId?: string, branchId?: string,
 *           allocations: { receiptBase: number, invoiceBase: number }[] }} r
 * @param {{ cash: string, bank: string, receivable: string, fxGain: string, fxLoss: string }} acc
 */
export function receiptLines(r, acc) {
  int(r.amountBase, 'amountBase');
  const dims = { partnerId: r.partnerId ?? null, branchId: r.branchId ?? null };
  const money = r.method === 'cash' ? acc.cash : acc.bank;
  const allocReceipt = r.allocations.reduce((s, a) => s + int(a.receiptBase, 'receiptBase'), 0);
  const allocInvoice = r.allocations.reduce((s, a) => s + int(a.invoiceBase, 'invoiceBase'), 0);
  const advance = r.amountBase - allocReceipt; // phần chưa phân bổ = khách trả trước
  const fx = allocReceipt - allocInvoice; // > 0: lãi tỷ giá
  const out = [line(money, r.amountBase, 0, dims), line(acc.receivable, 0, allocInvoice + advance, dims)];
  if (fx > 0) out.push(line(acc.fxGain, 0, fx, dims));
  if (fx < 0) out.push(line(acc.fxLoss, -fx, 0, dims));
  return out.filter((l) => l.debit !== 0 || l.credit !== 0);
}

/** Bút toán đảo: đổi bên Nợ/Có từng dòng, giữ nguyên chiều phân tích */
export const reverseLines = (lines) => lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit }));

/** Tổng Nợ, tổng Có; bút toán cân khi bằng nhau và có ít nhất hai dòng */
export function totals(lines) {
  const debit = lines.reduce((s, l) => s + l.debit, 0);
  const credit = lines.reduce((s, l) => s + l.credit, 0);
  return { debit, credit, balanced: lines.length >= 2 && debit === credit && debit > 0 };
}
