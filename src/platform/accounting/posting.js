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

/**
 * Phiếu kho: nhập Nợ hàng hoá / Có phải trả khác chờ hoá đơn; xuất Nợ giá vốn / Có hàng hoá; điều chỉnh thừa Nợ hàng hoá / Có tài sản thừa,
 * thiếu Nợ tài sản thiếu / Có hàng hoá. Chuyển kho không có bút toán (cùng tài khoản hàng hoá). Dòng hàng hoá mang chiều mặt hàng.
 * @param {{ kind: 'receipt' | 'issue' | 'adjust', branchId?: string, lines: { valueBase: number, qty?: number, itemId?: string }[] }} m
 *   valueBase: giá trị dòng (số nguyên đơn vị nhỏ nhất, luôn dương); qty có dấu chỉ để phân biệt thừa/thiếu của phiếu điều chỉnh
 * @param {{ inventory: string, cogs: string, stockOffset: string, stockGain: string, stockLoss: string }} acc
 */
export function stockLines(m, acc) {
  const dims = { partnerId: null, branchId: m.branchId ?? null };
  const out = [];
  const counter = new Map(); // tài khoản đối ứng → [bên, số tiền]
  const bump = (account, side, amount) => counter.set(`${account}|${side}`, (counter.get(`${account}|${side}`) || 0) + amount);
  for (const l of m.lines) {
    const v = int(l.valueBase, 'valueBase');
    if (v < 0) throw new RangeError('Giá trị dòng phiếu kho phải không âm');
    if (v === 0) continue;
    const item = { ...dims, itemId: l.itemId ?? null };
    if (m.kind === 'revalue') {
      // điều chỉnh giá vốn kỳ: sign +1 = tồn tăng giá trị (Nợ 156 / Có 632), -1 = tồn giảm (Có 156 / Nợ 632)
      if (l.sign === -1) { out.push(line(acc.inventory, 0, v, item)); bump(acc.cogs, 'debit', v); }
      else { out.push(line(acc.inventory, v, 0, item)); bump(acc.cogs, 'credit', v); }
      continue;
    }
    const inbound = m.kind === 'receipt' || (m.kind === 'adjust' && (l.qty ?? 0) > 0);
    if (m.kind !== 'receipt' && m.kind !== 'issue' && m.kind !== 'adjust' && m.kind !== 'revalue') throw new RangeError(`Phiếu kho loại ${m.kind} không có bút toán`);
    if (inbound) {
      out.push(line(acc.inventory, v, 0, item));
      bump(m.kind === 'receipt' ? acc.stockOffset : acc.stockGain, 'credit', v);
    } else {
      out.push(line(acc.inventory, 0, v, item));
      bump(m.kind === 'issue' ? acc.cogs : acc.stockLoss, 'debit', v);
    }
  }
  for (const [key, amount] of counter) {
    const [account, side] = key.split('|');
    out.push(side === 'debit' ? line(account, amount, 0, dims) : line(account, 0, amount, dims));
  }
  return out;
}

/**
 * Hoá đơn mua (bill của người bán): Nợ hàng hoá / chi phí (từng dòng) / Nợ 1331 / Có 331 phải trả người bán.
 * Dòng hàng (kind 'goods'): nếu hạch toán kho bật (stockGl) thì Nợ 3388 để xoá khoản "hàng đã nhận chưa có hoá đơn" mà phiếu nhập kho
 * đã ghi, ngược lại Nợ 156 trực tiếp. Dòng dịch vụ Nợ tài khoản chi phí mua ngoài.
 * @param {{ totalBase: number, netBase: number, vatBase: number, partnerId?: string, branchId?: string,
 *           lines: { netBase: number, kind: 'goods' | 'service', itemId?: string }[] }} b
 * @param {{ payable: string, vatIn: string, inventory: string, stockOffset: string, expense: string, stockGl: boolean }} acc
 */
export function billLines(b, acc) {
  if (int(b.totalBase, 'totalBase') !== int(b.netBase, 'netBase') + int(b.vatBase, 'vatBase')) throw new RangeError('Tổng hoá đơn mua phải bằng tiền hàng + thuế');
  const dims = { partnerId: b.partnerId ?? null, branchId: b.branchId ?? null };
  const nets = fitTo(b.lines.map((l) => l.netBase), b.netBase);
  const out = [];
  b.lines.forEach((l, i) => {
    if (nets[i] === 0) return;
    const account = l.kind === 'goods' ? (acc.stockGl ? acc.stockOffset : acc.inventory) : acc.expense;
    const x = { ...dims, itemId: l.kind === 'goods' ? l.itemId ?? null : null };
    out.push(nets[i] > 0 ? line(account, nets[i], 0, x) : line(account, 0, -nets[i], x));
  });
  if (b.vatBase > 0) out.push(line(acc.vatIn, b.vatBase, 0, dims));
  out.push(line(acc.payable, 0, b.totalBase, dims));
  return out.filter((l) => l.debit !== 0 || l.credit !== 0);
}

/**
 * Trả hàng mua (0026): đảo đúng các dòng của hoá đơn mua cho phần trả lại: Nợ 331 / Có hàng (hoặc 3388 khi hạch toán kho bật) hoặc chi phí / Có 1331.
 * Cùng tham số với billLines; lines là phần hàng trả lại.
 */
export function purchaseReturnLines(b, acc) {
  return billLines(b, acc).map((l) => ({ ...l, debit: l.credit, credit: l.debit })).sort((x, y) => (y.debit > 0) - (x.debit > 0));
}

/** Trả tiền người bán: Nợ 331 / Có 111 (tiền mặt) hoặc 112 (chuyển khoản) */
export function vendorPaymentLines(p, acc) {
  int(p.amountBase, 'amountBase');
  if (p.amountBase <= 0) throw new RangeError('Số tiền trả phải lớn hơn 0');
  const dims = { partnerId: p.partnerId ?? null, branchId: p.branchId ?? null };
  return [line(acc.payable, p.amountBase, 0, dims), line(p.method === 'cash' ? acc.cash : acc.bank, 0, p.amountBase, dims)];
}

/**
 * Chạy khấu hao kỳ: TSCĐ Nợ chi phí khấu hao (6424) / Có hao mòn (2141, hoặc 2143 nếu tài khoản nguyên giá thuộc 213);
 * công cụ dụng cụ Nợ chi phí đồ dùng (6423) / Có chi phí trả trước (242). Gộp theo cặp tài khoản; số nguyên đơn vị nhỏ nhất.
 * @param {{ kind: 'fixed' | 'tool', amount: number, assetAccount: string }[]} items
 * @param {{ expenseFixed: string, expenseTool: string, accumDep: string, accumDepIntangible: string, prepaid: string }} acc
 */
export function assetRunLines(items, acc) {
  const debit = new Map();
  const credit = new Map();
  for (const it of items) {
    const v = int(it.amount, 'amount');
    if (v < 0) throw new RangeError('Số khấu hao phải không âm');
    if (v === 0) continue;
    const dr = it.kind === 'fixed' ? acc.expenseFixed : acc.expenseTool;
    const cr = it.kind === 'fixed' ? (String(it.assetAccount).startsWith('213') ? acc.accumDepIntangible : acc.accumDep) : acc.prepaid;
    debit.set(dr, (debit.get(dr) || 0) + v);
    credit.set(cr, (credit.get(cr) || 0) + v);
  }
  return [...[...debit].map(([a, v]) => line(a, v, 0)), ...[...credit].map(([a, v]) => line(a, 0, v))];
}

/**
 * Thanh lý: TSCĐ Nợ hao mòn (đã hạch toán) + Nợ 811 (giá trị còn lại) / Có nguyên giá; công cụ Nợ 811 / Có 242 (phần chưa phân bổ).
 * Tiền thu Nợ 131 / Có 711; chi phí thanh lý Nợ 811 / Có 331.
 * @param {{ kind: 'fixed' | 'tool', cost: number, accumulated: number, proceeds: number, costs: number, assetAccount: string }} d
 * @param {{ accumDep: string, accumDepIntangible: string, prepaid: string, disposalExpense: string, otherIncome: string, receivable: string, payable: string }} acc
 */
export function assetDisposalLines(d, acc) {
  const cost = int(d.cost, 'cost');
  const accumulated = int(d.accumulated, 'accumulated');
  const nbv = cost - accumulated;
  if (nbv < 0) throw new RangeError('Hao mòn lớn hơn nguyên giá');
  const out = [];
  if (d.kind === 'fixed') {
    if (accumulated) out.push(line(String(d.assetAccount).startsWith('213') ? acc.accumDepIntangible : acc.accumDep, accumulated, 0));
    if (nbv) out.push(line(acc.disposalExpense, nbv, 0));
    out.push(line(d.assetAccount, 0, cost));
  } else if (nbv) {
    out.push(line(acc.disposalExpense, nbv, 0), line(acc.prepaid, 0, nbv));
  }
  const proceeds = int(d.proceeds || 0, 'proceeds');
  const costs = int(d.costs || 0, 'costs');
  if (proceeds) out.push(line(acc.receivable, proceeds, 0), line(acc.otherIncome, 0, proceeds));
  if (costs) out.push(line(acc.disposalExpense, costs, 0), line(acc.payable, 0, costs));
  return out;
}

/** Bút toán đảo: đổi bên Nợ/Có từng dòng, giữ nguyên chiều phân tích */
/**
 * Lệnh sản xuất hoàn thành (0035): vật liệu xuất và chi phí chế biến vào 154, thành phẩm ra 154 vào 155 theo giá thành chuẩn,
 * chênh lệch thực tế so với chuẩn vào giá vốn (vượt chuẩn: Nợ 632 / Có 154; tiết kiệm: Nợ 154 / Có 632).
 * @param {{ materialBase: number, conversionBase: number, finishedBase: number, branchId?: string|null, itemId?: string|null }} o  số nguyên đơn vị nhỏ nhất, không âm
 * @param {{ rawMaterial: string, wip: string, finishedGoods: string, cogs: string, stockOffset: string }} acc
 */
export function productionOrderLines(o, acc) {
  const material = int(o.materialBase, 'materialBase');
  const conversion = int(o.conversionBase, 'conversionBase');
  const finished = int(o.finishedBase, 'finishedBase');
  if (material < 0 || conversion < 0 || finished < 0) throw new RangeError('Giá trị lệnh sản xuất phải không âm');
  const dims = { partnerId: null, branchId: o.branchId ?? null, itemId: o.itemId ?? null };
  const variance = material + conversion - finished; // > 0: thực tế vượt chuẩn
  const out = [];
  if (material) { out.push(line(acc.wip, material, 0, dims)); out.push(line(acc.rawMaterial, 0, material, dims)); }
  if (conversion) { out.push(line(acc.wip, conversion, 0, dims)); out.push(line(acc.stockOffset, 0, conversion, dims)); }
  if (finished) { out.push(line(acc.finishedGoods, finished, 0, dims)); out.push(line(acc.wip, 0, finished, dims)); }
  if (variance > 0) { out.push(line(acc.cogs, variance, 0, dims)); out.push(line(acc.wip, 0, variance, dims)); }
  if (variance < 0) { out.push(line(acc.wip, -variance, 0, dims)); out.push(line(acc.cogs, 0, -variance, dims)); }
  return out;
}

export const reverseLines = (lines) => lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit }));

/** Tổng Nợ, tổng Có; bút toán cân khi bằng nhau và có ít nhất hai dòng */
export function totals(lines) {
  const debit = lines.reduce((s, l) => s + l.debit, 0);
  const credit = lines.reduce((s, l) => s + l.credit, 0);
  return { debit, credit, balanced: lines.length >= 2 && debit === credit && debit > 0 };
}

/**
 * Mua tài sản: Nợ nguyên giá (TSCĐ 211x/213x hoặc 242 cho công cụ) + Nợ 1331 / Có 331 (kèm đối tác), 112 hoặc 111.
 * @param {{ cost: number, vat?: number, assetAccount: string, source: 'payable' | 'bank' | 'cash', partnerId?: string }} d
 * @param {{ payable: string, vatIn: string, bank: string, cash: string }} acc
 */
export function assetAcquisitionLines(d, acc) {
  const cost = int(d.cost, 'cost');
  const vat = int(d.vat || 0, 'vat');
  if (cost <= 0 || vat < 0) throw new RangeError('Nguyên giá phải dương, thuế không âm');
  const credit = d.source === 'payable' ? acc.payable : d.source === 'cash' ? acc.cash : acc.bank;
  const out = [line(d.assetAccount, cost, 0)];
  if (vat) out.push(line(acc.vatIn, vat, 0));
  out.push(line(credit, 0, cost + vat, d.source === 'payable' && d.partnerId ? { partnerId: d.partnerId } : {}));
  return out;
}

/**
 * Số dư đầu kỳ của tài sản đang dùng: TSCĐ Nợ nguyên giá / Có hao mòn luỹ kế / Có vốn đầu kỳ (phần còn lại);
 * công cụ Nợ 242 (phần chưa phân bổ) / Có vốn đầu kỳ.
 * @param {{ kind: 'fixed' | 'tool', cost: number, accumulated: number, assetAccount: string, offsetAccount: string }} d
 * @param {{ accumDep: string, accumDepIntangible: string }} acc
 */
export function assetOpeningLines(d, acc) {
  const cost = int(d.cost, 'cost');
  const accumulated = int(d.accumulated, 'accumulated');
  if (accumulated < 0 || accumulated >= cost) throw new RangeError('Hao mòn đầu kỳ phải từ 0 đến dưới nguyên giá');
  const nbv = cost - accumulated;
  if (d.kind === 'tool') return [line(d.assetAccount, nbv, 0), line(d.offsetAccount, 0, nbv)];
  const out = [line(d.assetAccount, cost, 0)];
  if (accumulated) out.push(line(String(d.assetAccount).startsWith('213') ? acc.accumDepIntangible : acc.accumDep, 0, accumulated));
  out.push(line(d.offsetAccount, 0, nbv));
  return out;
}
