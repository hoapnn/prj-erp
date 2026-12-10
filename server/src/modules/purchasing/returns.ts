// Trả hàng mua (0026): trả lại hàng đã ghi hoá đơn mua → xuất kho phần hàng hoá, ghi giảm công nợ phải trả (Nợ 331 / Có hàng + 1331).
// Phạm vi: hoá đơn còn nợ (không vượt số còn nợ); hoá đơn đã trả đủ cần hoàn tiền từ nhà cung cấp (chưa hỗ trợ).
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { audit, lockRow, need, nextNumber } from '../../platform/core';
import { add, cmp, toNumber } from '../../platform/decimal.js';
import { priceLine, sumLines } from '../../platform/money';
import { postPurchaseReturn } from '../finance/ledger';
import { postMoveSystem } from '../inventory/stock';

const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const bad = (message: string, field?: string) => new AppError('invalid', message, field ? { field } : undefined);

export const PurchaseReturnIn = z.object({
  billId: uuid,
  warehouseId: uuid.optional(),
  date: date.optional(),
  reason: z.string().trim().min(3),
  lines: z.array(z.object({ billLineNo: z.number().int().positive(), qty: z.number().positive() })).min(1).max(200),
});

export async function createPurchaseReturn(tx: Tx, ctx: Ctx, input: z.input<typeof PurchaseReturnIn>) {
  need(ctx, 'procurement', 'manager');
  const v = PurchaseReturnIn.parse(input);
  const bill = await lockRow<{ version: number; number: string; order_id: string; partner_id: string; total: string; paid: string; returned: string }>(tx, 'vendor_bill', v.billId, 'Hoá đơn mua');
  const bl = (await tx.query(
    `SELECT l.*, o.vat_code, o.product_id, p.kind,
            coalesce((SELECT sum(r.qty) FROM purchase_return_line r WHERE r.bill_line_no = l.line_no AND r.return_id IN (SELECT id FROM purchase_return WHERE bill_id = $1)), 0) AS returned_qty
       FROM vendor_bill_line l JOIN purchase_order_line o ON o.order_id = $2 AND o.line_no = l.order_line_no JOIN product p ON p.id = o.product_id
      WHERE l.bill_id = $1 ORDER BY l.line_no`, [v.billId, bill.order_id])).rows;
  const currency = (await tx.query('SELECT currency FROM tenant WHERE id = $1', [ctx.tenantId])).rows[0].currency as string;
  const seen = new Set<number>();
  const priced = v.lines.map((x, i) => {
    const l = bl.find((y) => y.line_no === x.billLineNo);
    if (!l) throw bad('Dòng không thuộc hoá đơn mua', 'lines');
    if (seen.has(x.billLineNo)) throw bad('Dòng bị lặp trong phiếu trả', 'lines');
    seen.add(x.billLineNo);
    const left = Number(l.qty) - Number(l.returned_qty);
    if (x.qty > left + 1e-9) throw new AppError('state', `Trả quá số đã mua: dòng ${l.line_no} còn ${left}, trả ${x.qty}`, { line: l.line_no, open: left });
    return { i, l, qty: x.qty, unitPrice: Number(l.unit_price), ...priceLine({ qty: x.qty, unitPrice: Number(l.unit_price), discountPct: 0, vatCode: l.vat_code as string }, currency) };
  });
  const t = sumLines(priced, currency);
  if (!(cmp(t.total, 0) > 0)) throw bad('Phiếu trả có tổng bằng 0', 'lines');
  const open = toNumber(add(bill.total, -(Number(bill.paid) + Number(bill.returned))));
  if (cmp(t.total, open) > 0) throw new AppError('state', `Số trả (${t.total}) vượt số còn nợ của hoá đơn (${open}): hoá đơn đã trả tiền cần hoàn tiền từ nhà cung cấp, chưa hỗ trợ`);
  const day = v.date || ctx.today;
  const number = await nextNumber(tx, ctx, 'purchase_return', day);
  const goods = priced.filter((p) => p.l.kind === 'goods');
  let moveId: string | null = null;
  let warehouseId: string | null = v.warehouseId ?? null;
  const rid = randomUUID(); // phiếu chỉ thêm: biết trước id để gắn vào phiếu xuất kho
  if (goods.length) {
    if (!warehouseId) {
      warehouseId = ((await tx.query('SELECT warehouse_id FROM goods_receipt WHERE order_id = $1 AND warehouse_id IS NOT NULL ORDER BY date DESC LIMIT 1', [bill.order_id])).rows[0]?.warehouse_id as string | undefined)
        ?? ((await tx.query('SELECT id FROM warehouse WHERE is_default AND active')).rows[0]?.id as string | undefined) ?? null;
    }
    if (!warehouseId) throw bad('Chưa chọn kho xuất trả và tenant chưa có kho mặc định', 'warehouseId');
    const mv = await postMoveSystem(tx, ctx, {
      kind: 'issue', warehouseId, date: day, reason: `Trả hàng mua ${number}`,
      lines: goods.map((p) => ({ productId: p.l.product_id as string, qty: p.qty })),
    }, { type: 'purchase_return', id: rid });
    moveId = mv.id;
  }
  await tx.query(
    `INSERT INTO purchase_return (tenant_id, id, number, bill_id, partner_id, warehouse_id, return_date, reason, net, vat, total, stock_move_id, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
    [ctx.tenantId, rid, number, v.billId, bill.partner_id, goods.length ? warehouseId : null, day, v.reason, t.net, t.vat, t.total, moveId, ctx.userId]);
  for (const p of priced) {
    await tx.query('INSERT INTO purchase_return_line (tenant_id, return_id, line_no, bill_line_no, qty, unit_price, net, vat, total) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)', [ctx.tenantId, rid, p.i + 1, p.l.line_no, p.qty, p.unitPrice, p.net, p.vat, p.total]);
  }
  const returned = toNumber(add(bill.returned, t.total));
  await tx.query('UPDATE vendor_bill SET returned = $2, status = $3, version = version + 1, updated_at = now(), updated_by = $4 WHERE id = $1', [v.billId, returned, cmp(toNumber(add(bill.paid, returned)), bill.total) === 0 ? 'paid' : 'open', ctx.userId]);
  await postPurchaseReturn(tx, ctx, rid);
  await audit(tx, ctx, 'procurement', 'purchase.returned', number, { bill: bill.number, total: t.total });
  return getPurchaseReturn(tx, ctx, rid);
}

export async function getPurchaseReturn(tx: Tx, ctx: Ctx, id: string) {
  need(ctx, 'procurement', 'viewer');
  if (!uuid.safeParse(id).success) throw new AppError('not_found', 'Phiếu trả hàng mua không tồn tại');
  const r = (await tx.query(
    `SELECT r.*, b.number AS bill_number, b.vendor_invoice, p.name AS partner_name FROM purchase_return r
       JOIN vendor_bill b ON b.id = r.bill_id JOIN partner p ON p.id = r.partner_id WHERE r.id = $1`, [id])).rows[0];
  if (!r) throw new AppError('not_found', 'Phiếu trả hàng mua không tồn tại');
  const lines = (await tx.query('SELECT * FROM purchase_return_line WHERE return_id = $1 ORDER BY line_no', [id])).rows;
  return { ...r, lines };
}

export async function listPurchaseReturns(tx: Tx, ctx: Ctx, q: { billId?: string }) {
  need(ctx, 'procurement', 'viewer');
  const params: unknown[] = [];
  const where = q.billId && uuid.safeParse(q.billId).success ? `WHERE r.bill_id = $${params.push(q.billId)}` : '';
  return (await tx.query(
    `SELECT r.id, r.number, r.return_date, r.reason, r.total, r.bill_id, b.number AS bill_number, p.name AS partner_name
       FROM purchase_return r JOIN vendor_bill b ON b.id = r.bill_id JOIN partner p ON p.id = r.partner_id ${where} ORDER BY r.return_date DESC, r.number DESC LIMIT 500`, params)).rows;
}
