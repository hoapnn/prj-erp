// Sổ cái (Q7 = B, migration 0009): chứng từ → bút toán kép trong cùng giao dịch.
// Logic định khoản là hàm thuần ở src/platform/accounting/posting.js (có unit test); ở đây chỉ đọc chứng từ, quy đổi
// sang đơn vị nhỏ nhất của tiền hạch toán và ghi journal_entry/journal_line. CSDL kiểm lúc COMMIT: bút toán cân,
// hoá đơn phát hành/huỷ và phiếu thu nào cũng có bút toán đúng số quy đổi (VV017).
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { nextNumber } from '../../platform/core';
import { mul, precision, round, toBase, toNumber } from '../../platform/decimal.js';
import { assetAcquisitionLines, assetDisposalLines, assetOpeningLines, assetRunLines, billLines, invoiceLines, purchaseReturnLines, receiptLines, reverseLines, stockLines, totals, vendorPaymentLines } from '../../../../src/platform/accounting/posting.js';

interface PostLine {
  account: string;
  debit: number;
  credit: number;
  partnerId?: string | null;
  branchId?: string | null;
  itemId?: string | null;
  currency?: string | null;
  amountCur?: number | string | null;
  fxRate?: number | string | null;
}
interface Base { currency: string; prec: number; acc: Record<string, string> }

/** Tiền hạch toán của tenant và bảng vai trò → tài khoản theo chế độ kế toán đang dùng */
async function base(tx: Tx): Promise<Base> {
  const r = (await tx.query('SELECT t.currency, gl_accounts_map() AS acc FROM tenant t JOIN business_settings s ON s.tenant_id = t.id')).rows[0];
  return { currency: r.currency, prec: precision(r.currency), acc: r.acc };
}
/** Số tiền hạch toán (numeric) → số nguyên đơn vị nhỏ nhất */
const minor = (x: number | string, prec: number) => toNumber(round(mul(x, 10 ** prec), 0));

const ACC = (b: Base, foreign: boolean) => ({
  receivable: b.acc.receivable, revenue: b.acc.revenue, vatOut: b.acc.vat_out,
  cash: foreign ? b.acc.cash_fx : b.acc.cash, bank: foreign ? b.acc.bank_fx : b.acc.bank,
  fxGain: b.acc.fx_gain, fxLoss: b.acc.fx_loss,
});

export async function insertEntry(tx: Tx, ctx: Ctx, e: {
  date: string; kind: 'auto' | 'reversal' | 'manual'; sourceType: 'manual' | 'invoice' | 'receipt' | 'stock_move' | 'vendor_bill' | 'vendor_payment' | 'asset_run' | 'asset_disposal' | 'asset_acquisition' | 'asset_opening' | 'purchase_return' | 'asset_maintenance' | 'production_order'; sourceId: string;
  legalEntityId?: string | null; branchId?: string | null; reversalOf?: string | null; memo: string; lines: PostLine[];
}) {
  const t = totals(e.lines);
  if (!t.balanced) throw new AppError('invalid', `Bút toán không cân: Nợ ${t.debit} ≠ Có ${t.credit}`);
  const number = await nextNumber(tx, ctx, 'journal', e.date);
  const id = (await tx.query(
    `INSERT INTO journal_entry (tenant_id, number, date, legal_entity_id, branch_id, kind, source_type, source_id, reversal_of, memo, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
    [ctx.tenantId, number, e.date, e.legalEntityId ?? null, e.branchId ?? null, e.kind, e.sourceType, e.sourceId, e.reversalOf ?? null, e.memo, ctx.userId],
  )).rows[0].id as string;
  for (const [i, l] of e.lines.entries()) {
    await tx.query(
      `INSERT INTO journal_line (tenant_id, entry_id, line_no, account_code, debit, credit, currency, amount_cur, fx_rate, branch_id, partner_id, item_id, memo)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [ctx.tenantId, id, i + 1, l.account, l.debit, l.credit, l.currency ?? null, l.currency ? l.amountCur : null, l.fxRate ?? null, l.branchId ?? null, l.partnerId ?? null, l.itemId ?? null, e.memo],
    );
  }
  return { id, number };
}

/** Bút toán gốc của chứng từ (để đảo) */
async function sourceEntry(tx: Tx, type: string, id: string) {
  const e = (await tx.query("SELECT * FROM journal_entry WHERE source_type = $1 AND source_id = $2 AND kind = 'auto'", [type, id])).rows[0];
  if (!e) throw new AppError('state', `Chứng từ chưa có bút toán gốc để đảo`);
  const lines = (await tx.query('SELECT * FROM journal_line WHERE entry_id = $1 ORDER BY line_no', [e.id])).rows;
  return {
    entry: e,
    lines: lines.map((l): PostLine => ({
      account: l.account_code, debit: Number(l.debit), credit: Number(l.credit), partnerId: l.partner_id, branchId: l.branch_id,
      itemId: l.item_id, currency: l.currency, amountCur: l.amount_cur, fxRate: l.fx_rate,
    })),
  };
}

/**
 * Hoá đơn phát hành: Nợ 131 / Có 511 (từng dòng, chiều mặt hàng) / Có 33311, theo tỷ giá ngày phát hành.
 * Điều chỉnh giảm (0010): định khoản ngược. Điều chỉnh thông tin (số tiền 0): không có bút toán.
 */
export async function postInvoice(tx: Tx, ctx: Ctx, invoiceId: string) {
  const b = await base(tx);
  const inv = (await tx.query('SELECT * FROM invoice WHERE id = $1', [invoiceId])).rows[0];
  if (minor(inv.total_base, b.prec) === 0) return null;
  const lines = (await tx.query('SELECT net, product_id FROM invoice_line WHERE invoice_id = $1 ORDER BY line_no', [invoiceId])).rows;
  const foreign = inv.currency !== b.currency;
  const cur = foreign ? { currency: inv.currency, fxRate: inv.fx_rate } : {};
  const posted = invoiceLines({
    totalBase: minor(inv.total_base, b.prec), netBase: minor(inv.net_base, b.prec), vatBase: minor(inv.vat_base, b.prec),
    partnerId: inv.partner_id, branchId: inv.branch_id,
    lines: lines.map((l) => ({ netBase: minor(toBase(l.net, inv.fx_rate, b.currency), b.prec), itemId: l.product_id })),
  }, ACC(b, foreign)).map((l: PostLine, i: number) => (foreign && i === 0 ? { ...l, ...cur, amountCur: inv.total } : l));
  const what = inv.kind === 'adjust_down' ? 'Hoá đơn điều chỉnh giảm' : inv.kind === 'adjust_up' ? 'Hoá đơn điều chỉnh tăng' : inv.kind === 'replace' ? 'Hoá đơn thay thế' : 'Hoá đơn';
  return insertEntry(tx, ctx, {
    date: inv.issue_date, kind: 'auto', sourceType: 'invoice', sourceId: invoiceId, legalEntityId: inv.legal_entity_id, branchId: inv.branch_id,
    memo: `${what} ${inv.number}`, lines: inv.kind === 'adjust_down' ? reverseLines(posted) : posted,
  });
}

/** Huỷ hoá đơn đã phát hành hoặc hoá đơn bị thay thế: đảo nguyên bút toán gốc vào ngày huỷ/thay thế */
export async function postInvoiceVoid(tx: Tx, ctx: Ctx, invoiceId: string, date: string, why = 'Huỷ') {
  const { entry, lines } = await sourceEntry(tx, 'invoice', invoiceId);
  return insertEntry(tx, ctx, {
    date, kind: 'reversal', sourceType: 'invoice', sourceId: invoiceId, legalEntityId: entry.legal_entity_id, branchId: entry.branch_id,
    reversalOf: entry.id, memo: `${why}: ${entry.memo}`, lines: reverseLines(lines),
  });
}

/**
 * Phiếu thu: Nợ 111/112 (tỷ giá ngày thu) / Có 131 (phần trừ nợ theo tỷ giá hoá đơn, phần trả trước theo tỷ giá ngày thu);
 * chênh lệch tỷ giá đã thực hiện vào 515/635.
 */
export async function postReceipt(tx: Tx, ctx: Ctx, receiptId: string) {
  const b = await base(tx);
  const r = (await tx.query('SELECT * FROM receipt WHERE id = $1', [receiptId])).rows[0];
  const allocs = (await tx.query(
    'SELECT a.amount, a.amount_base, i.fx_rate AS invoice_rate FROM receipt_allocation a JOIN invoice i ON i.id = a.invoice_id WHERE a.receipt_id = $1',
    [receiptId],
  )).rows;
  const foreign = r.currency !== b.currency;
  const posted = receiptLines({
    amountBase: minor(r.amount_base, b.prec), method: r.method === 'cash' ? 'cash' : 'bank', partnerId: r.partner_id, branchId: r.branch_id,
    allocations: allocs.map((a) => ({ receiptBase: minor(a.amount_base, b.prec), invoiceBase: minor(toBase(a.amount, a.invoice_rate, b.currency), b.prec) })),
  }, ACC(b, foreign)).map((l: PostLine, i: number) => (foreign && i === 0 ? { ...l, currency: r.currency, amountCur: r.amount, fxRate: r.fx_rate } : l));
  return insertEntry(tx, ctx, {
    date: r.date, kind: 'auto', sourceType: 'receipt', sourceId: receiptId, legalEntityId: r.legal_entity_id, branchId: r.branch_id,
    memo: `Phiếu thu ${r.number}`, lines: posted,
  });
}

/** Phiếu thu đảo (E4): đảo nguyên bút toán của phiếu gốc, nguồn là phiếu đảo */
export async function postReceiptReversal(tx: Tx, ctx: Ctx, reversalId: string) {
  const r = (await tx.query('SELECT id, number, date, reversal_of FROM receipt WHERE id = $1', [reversalId])).rows[0];
  const { entry, lines } = await sourceEntry(tx, 'receipt', r.reversal_of);
  return insertEntry(tx, ctx, {
    date: r.date, kind: 'reversal', sourceType: 'receipt', sourceId: reversalId, legalEntityId: entry.legal_entity_id, branchId: entry.branch_id,
    reversalOf: entry.id, memo: `Phiếu đảo ${r.number} (${entry.memo})`, lines: reverseLines(lines),
  });
}

/** Bút toán kèm dòng, đọc theo chứng từ nguồn (API và kiểm thử) */
export async function entriesFor(tx: Tx, sourceType: string, sourceId: string) {
  const es = (await tx.query('SELECT * FROM journal_entry WHERE source_type = $1 AND source_id = $2 ORDER BY created_at, number', [sourceType, sourceId])).rows;
  for (const e of es) e.lines = (await tx.query('SELECT * FROM journal_line WHERE entry_id = $1 ORDER BY line_no', [e.id])).rows;
  return es;
}

/**
 * Phiếu kho → bút toán tự động (0016), chỉ khi tenant bật stock_gl. Nhập, xuất, điều chỉnh có bút toán theo stockLines;
 * chuyển kho không có; phiếu đảo đảo bút toán gốc vào ngày đảo.
 */
export async function postStockMove(tx: Tx, ctx: Ctx, moveId: string) {
  if (!(await tx.query('SELECT 1 FROM business_settings WHERE tenant_id = $1 AND stock_gl', [ctx.tenantId])).rowCount) return null;
  const m = (await tx.query('SELECT m.*, w.branch_id FROM stock_move m JOIN warehouse w ON w.id = m.warehouse_id WHERE m.id = $1', [moveId])).rows[0];
  if (m.kind === 'transfer') return null;
  if (m.kind === 'reversal') {
    const orig = (await tx.query('SELECT kind FROM stock_move WHERE id = $1', [m.reversal_of])).rows[0];
    if (orig.kind === 'transfer') return null;
    const { entry, lines } = await sourceEntry(tx, 'stock_move', m.reversal_of);
    return insertEntry(tx, ctx, {
      date: m.move_date, kind: 'reversal', sourceType: 'stock_move', sourceId: moveId, legalEntityId: entry.legal_entity_id, branchId: entry.branch_id,
      reversalOf: entry.id, memo: `${m.reason || 'Đảo phiếu kho'}`, lines: reverseLines(lines),
    });
  }
  const b = await base(tx);
  const lines = (await tx.query('SELECT product_id, qty, value, value_sign FROM stock_move_line WHERE move_id = $1 ORDER BY line_no', [moveId])).rows;
  // hàng khách trả lại nhập kho: đối ứng là giá vốn hàng bán (Nợ 156 / Có 632), không phải 3388 chờ hoá đơn
  const customerReturn = m.kind === 'receipt' && m.ref_type === 'sales_return';
  // hàng trả lại người bán: xuất kho đối ứng 3388 (bù với Nợ 3388 của hoá đơn mua), không phải giá vốn
  const vendorReturn = m.kind === 'issue' && m.ref_type === 'purchase_return';
  const posted = stockLines({
    kind: m.kind, branchId: m.branch_id,
    lines: lines.map((l) => ({ valueBase: minor(l.value, b.prec), qty: Number(l.qty), sign: Number(l.value_sign), itemId: l.product_id })),
  }, { inventory: b.acc.inventory, cogs: vendorReturn ? b.acc.stock_offset : b.acc.cogs, stockOffset: customerReturn ? b.acc.cogs : b.acc.stock_offset, stockGain: b.acc.stock_gain, stockLoss: b.acc.stock_loss }) as PostLine[];
  if (!posted.length) return null;
  const what = ({ receipt: 'Nhập kho', issue: 'Xuất kho', adjust: 'Điều chỉnh tồn kho', revalue: 'Điều chỉnh giá vốn kỳ' } as Record<string, string>)[m.kind];
  return insertEntry(tx, ctx, {
    date: m.move_date, kind: 'auto', sourceType: 'stock_move', sourceId: moveId, legalEntityId: null, branchId: m.branch_id ?? null,
    memo: `${what} ${m.number}${m.reason ? `: ${m.reason}` : ''}`, lines: posted,
  });
}

/**
 * Hoá đơn người bán (0018): Nợ hàng hoá (hoặc 3388 khi hạch toán kho bật) / chi phí mua ngoài / 1331, Có 331.
 * Mua hàng chỉ dùng tiền hạch toán của tenant nên số tiền không cần quy đổi.
 */
export async function postVendorBill(tx: Tx, ctx: Ctx, billId: string) {
  const b = await base(tx);
  const bill = (await tx.query('SELECT * FROM vendor_bill WHERE id = $1', [billId])).rows[0];
  const stockGl = (await tx.query('SELECT stock_gl FROM business_settings')).rows[0].stock_gl as boolean;
  const lines = (await tx.query(
    `SELECT l.net, p.id AS product_id, p.kind FROM vendor_bill_line l
       JOIN purchase_order_line o ON o.order_id = $2 AND o.line_no = l.order_line_no JOIN product p ON p.id = o.product_id
      WHERE l.bill_id = $1 ORDER BY l.line_no`, [billId, bill.order_id])).rows;
  const posted = billLines({
    totalBase: minor(bill.total, b.prec), netBase: minor(bill.net, b.prec), vatBase: minor(bill.vat, b.prec), partnerId: bill.partner_id,
    lines: lines.map((l) => ({ netBase: minor(l.net, b.prec), kind: l.kind === 'goods' ? 'goods' : 'service', itemId: l.product_id })),
  }, { payable: b.acc.payable, vatIn: b.acc.vat_in, inventory: b.acc.inventory, stockOffset: b.acc.stock_offset, expense: b.acc.purchase_expense, stockGl }) as PostLine[];
  return insertEntry(tx, ctx, {
    date: bill.date, kind: 'auto', sourceType: 'vendor_bill', sourceId: billId, legalEntityId: null, branchId: null,
    memo: `Hoá đơn mua ${bill.number} (${bill.vendor_invoice})`, lines: posted,
  });
}

/** Trả hàng mua (0026): Nợ 331 / Có 156 (3388) hoặc chi phí / Có 1331 */
export async function postPurchaseReturn(tx: Tx, ctx: Ctx, returnId: string) {
  const b = await base(tx);
  const r = (await tx.query('SELECT * FROM purchase_return WHERE id = $1', [returnId])).rows[0];
  const bill = (await tx.query('SELECT order_id FROM vendor_bill WHERE id = $1', [r.bill_id])).rows[0];
  const stockGl = (await tx.query('SELECT stock_gl FROM business_settings')).rows[0].stock_gl as boolean;
  const lines = (await tx.query(
    `SELECT l.net, p.id AS product_id, p.kind FROM purchase_return_line l
       JOIN vendor_bill_line bl ON bl.bill_id = $2 AND bl.line_no = l.bill_line_no
       JOIN purchase_order_line o ON o.order_id = $3 AND o.line_no = bl.order_line_no JOIN product p ON p.id = o.product_id
      WHERE l.return_id = $1 ORDER BY l.line_no`, [returnId, r.bill_id, bill.order_id])).rows;
  const posted = purchaseReturnLines({
    totalBase: minor(r.total, b.prec), netBase: minor(r.net, b.prec), vatBase: minor(r.vat, b.prec), partnerId: r.partner_id,
    lines: lines.map((l) => ({ netBase: minor(l.net, b.prec), kind: l.kind === 'goods' ? 'goods' : 'service', itemId: l.product_id })),
  }, { payable: b.acc.payable, vatIn: b.acc.vat_in, inventory: b.acc.inventory, stockOffset: b.acc.stock_offset, expense: b.acc.purchase_expense, stockGl }) as PostLine[];
  return insertEntry(tx, ctx, {
    date: r.return_date, kind: 'auto', sourceType: 'purchase_return', sourceId: returnId, legalEntityId: null, branchId: null,
    memo: `Trả hàng mua ${r.number}`, lines: posted,
  });
}

/** Trả tiền người bán: Nợ 331 / Có 111 hoặc 112 */
export async function postVendorPayment(tx: Tx, ctx: Ctx, paymentId: string) {
  const b = await base(tx);
  const p = (await tx.query('SELECT * FROM vendor_payment WHERE id = $1', [paymentId])).rows[0];
  const posted = vendorPaymentLines({ amountBase: minor(p.amount, b.prec), method: p.method, partnerId: p.partner_id }, { payable: b.acc.payable, cash: b.acc.cash, bank: b.acc.bank }) as PostLine[];
  return insertEntry(tx, ctx, {
    date: p.date, kind: 'auto', sourceType: 'vendor_payment', sourceId: paymentId, legalEntityId: null, branchId: null,
    memo: `Trả tiền người bán ${p.number}`, lines: posted,
  });
}

const assetAcc = (b: Base) => ({
  expenseFixed: b.acc.dep_expense_fixed, expenseTool: b.acc.dep_expense_tool, accumDep: b.acc.accum_dep, accumDepIntangible: b.acc.accum_dep_intangible,
  prepaid: b.acc.prepaid_expense, disposalExpense: b.acc.disposal_expense, otherIncome: b.acc.other_income, receivable: b.acc.receivable, payable: b.acc.payable,
});

/** Chạy khấu hao kỳ (0019): TSCĐ Nợ 6424 / Có 2141 (2143), công cụ Nợ 6423 / Có 242; một bút toán cho cả kỳ */
export async function postAssetRun(tx: Tx, ctx: Ctx, runId: string) {
  const b = await base(tx);
  const run = (await tx.query('SELECT * FROM asset_run WHERE id = $1', [runId])).rows[0];
  const items = (await tx.query(
    'SELECT l.amount, a.kind, a.asset_account FROM asset_run_line l JOIN fixed_asset a ON a.id = l.asset_id WHERE l.run_id = $1 ORDER BY a.code', [runId])).rows;
  const posted = assetRunLines(items.map((i) => ({ kind: i.kind, amount: minor(i.amount, b.prec), assetAccount: i.asset_account })), assetAcc(b)) as PostLine[];
  if (!posted.length) return null;
  return insertEntry(tx, ctx, { date: run.date, kind: 'auto', sourceType: 'asset_run', sourceId: runId, legalEntityId: null, branchId: null, memo: `Khấu hao và phân bổ kỳ ${run.period}`, lines: posted });
}

/** Thanh lý tài sản: giá trị còn lại ra sổ, tiền thu và chi phí thanh lý */
export async function postAssetDisposal(tx: Tx, ctx: Ctx, disposalId: string) {
  const b = await base(tx);
  const d = (await tx.query(
    'SELECT d.*, a.kind, a.asset_account, a.cost, a.code FROM asset_disposal d JOIN fixed_asset a ON a.id = d.asset_id WHERE d.id = $1', [disposalId])).rows[0];
  const posted = assetDisposalLines({
    kind: d.kind, cost: minor(d.cost, b.prec), accumulated: minor(d.accumulated, b.prec), proceeds: minor(d.proceeds, b.prec), costs: minor(d.costs, b.prec), assetAccount: d.asset_account,
  }, assetAcc(b)) as PostLine[];
  if (!posted.length) return null;
  return insertEntry(tx, ctx, { date: d.date, kind: 'auto', sourceType: 'asset_disposal', sourceId: disposalId, legalEntityId: null, branchId: null, memo: `Thanh lý tài sản ${d.code}`, lines: posted });
}

/** Mua tài sản (0024): Nợ nguyên giá + thuế / Có 331 (đối tác), 112 hoặc 111 */
export async function postAssetAcquisition(tx: Tx, ctx: Ctx, acquisitionId: string) {
  const b = await base(tx);
  const q = (await tx.query(
    `SELECT q.*, a.asset_account, a.code, a.cost FROM asset_acquisition q JOIN fixed_asset a ON a.id = q.asset_id WHERE q.id = $1`, [acquisitionId])).rows[0];
  const posted = assetAcquisitionLines({
    cost: minor(q.cost, b.prec), vat: minor(q.vat, b.prec), assetAccount: q.asset_account, source: q.source, partnerId: q.partner_id,
  }, { payable: b.acc.payable, vatIn: b.acc.vat_in, bank: b.acc.bank, cash: b.acc.cash }) as PostLine[];
  return insertEntry(tx, ctx, { date: q.date, kind: 'auto', sourceType: 'asset_acquisition', sourceId: acquisitionId, legalEntityId: null, branchId: null, memo: `Mua tài sản ${q.code}`, lines: posted });
}

/** Chi phí bảo trì (0027): Nợ 6427 (+ 1331) / Có 331 (nhà cung cấp), 112 hoặc 111 */
export async function postAssetMaintenance(tx: Tx, ctx: Ctx, maintenanceId: string) {
  const b = await base(tx);
  const m = (await tx.query('SELECT m.*, a.code AS asset_code FROM asset_maintenance m JOIN fixed_asset a ON a.id = m.asset_id WHERE m.id = $1', [maintenanceId])).rows[0];
  const posted = assetAcquisitionLines({
    cost: minor(m.cost, b.prec), vat: minor(m.vat, b.prec), assetAccount: b.acc.purchase_expense, source: m.source, partnerId: m.partner_id,
  }, { payable: b.acc.payable, vatIn: b.acc.vat_in, bank: b.acc.bank, cash: b.acc.cash }) as PostLine[];
  return insertEntry(tx, ctx, { date: m.done_on, kind: 'auto', sourceType: 'asset_maintenance', sourceId: maintenanceId, legalEntityId: null, branchId: null, memo: `Bảo trì ${m.number} · ${m.asset_code}`, lines: posted });
}

/** Số dư đầu kỳ của tài sản: nguyên giá, hao mòn luỹ kế, phần còn lại vào tài khoản vốn đầu kỳ do người nhập chọn */
export async function postAssetOpening(tx: Tx, ctx: Ctx, assetId: string, date: string, offsetAccount: string) {
  const b = await base(tx);
  const a = (await tx.query('SELECT * FROM fixed_asset WHERE id = $1', [assetId])).rows[0];
  const posted = assetOpeningLines({
    kind: a.kind, cost: minor(a.cost, b.prec), accumulated: minor(a.opening_accumulated, b.prec), assetAccount: a.asset_account, offsetAccount,
  }, { accumDep: b.acc.accum_dep, accumDepIntangible: b.acc.accum_dep_intangible }) as PostLine[];
  return insertEntry(tx, ctx, { date, kind: 'auto', sourceType: 'asset_opening', sourceId: assetId, legalEntityId: null, branchId: null, memo: `Số dư đầu kỳ tài sản ${a.code}`, lines: posted });
}
