// Luồng Bán hàng → Hoá đơn → Thu tiền ở tầng dịch vụ, trên PostgreSQL thật với RLS
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONSUMERS } from '../src/consumers';
import { type Ctx, type Db, inTenant } from '../src/db';
import * as finance from '../src/modules/finance/service';
import * as sales from '../src/modules/sales/service';
import { drainOutbox } from '../src/platform/outbox';
import { DEMO } from '../src/seed';
import { TODAY, freshDb } from './setup';

let db: Db;
let ids: Awaited<ReturnType<typeof freshDb>>['ids'];
const ctxOf = (tenant: string, user: string, today = TODAY): Ctx => ({
  tenantId: ids[tenant].id,
  userId: ids[tenant].users[user],
  access: Object.fromEntries(Object.entries(DEMO.users.find((u) => u.code === user)!.access)) as Ctx['access'],
  today,
});
const as = <T>(tenant: string, user: string, fn: Parameters<typeof inTenant<T>>[2]) => inTenant(db, ctxOf(tenant, user), (tx) => fn(tx));

beforeAll(async () => {
  ({ db, ids } = await freshDb());
});
afterAll(() => db.end());

describe('Bán hàng → Hoá đơn → Thu tiền', () => {
  let orderId: string;
  let invoiceId: string;

  it('tạo đơn nháp: giá và thuế lấy từ sản phẩm, tổng tính ở server', async () => {
    const p = ids.anphu.products;
    const o = await as('anphu', 'u-sales', (tx) => sales.createOrder(tx, ctxOf('anphu', 'u-sales'), {
      partnerId: ids.anphu.partners['KH-0001'],
      lines: [
        { productId: p['SP-001'], qty: 1 },
        { productId: p['SP-002'], qty: 40, discountPct: 10 },
        { productId: p['SP-003'], qty: 2 },
      ],
    }));
    orderId = o.id;
    expect(o).toMatchObject({ status: 'draft', number: null, currency: 'VND', net: 36000000 + 23400000 + 179000000, vat: 1872000 + 17900000 });
    expect(o.total).toBe(258172000);
    expect(o.lines.map((l: { vat_rate: number }) => l.vat_rate)).toEqual([0, 8, 10]);
  });

  it('xác nhận cấp số DH-; xác nhận lại hoặc sai version bị chặn', async () => {
    const o = await as('anphu', 'u-sales', (tx) => sales.confirmOrder(tx, ctxOf('anphu', 'u-sales'), orderId, 1));
    expect(o).toMatchObject({ status: 'confirmed', number: 'DH-2026-0001', version: 2 });
    await expect(as('anphu', 'u-sales', (tx) => sales.confirmOrder(tx, ctxOf('anphu', 'u-sales'), orderId, 2))).rejects.toMatchObject({ code: 'state' });
    // khoá lạc quan bắt buộc: thiếu version là 400
    await expect(as('anphu', 'u-sales', (tx) => sales.cancelOrder(tx, ctxOf('anphu', 'u-sales'), orderId, undefined))).rejects.toMatchObject({ code: 'invalid' });
    await expect(as('anphu', 'u-sales', (tx) => sales.cancelOrder(tx, ctxOf('anphu', 'u-sales'), orderId, 1))).rejects.toMatchObject({ code: 'conflict' });
  });

  it('giao hai lần; giao vượt bị chặn; giao đủ mới vào hàng lập hoá đơn', async () => {
    const o = await as('anphu', 'u-sales', (tx) => sales.getOrder(tx, ctxOf('anphu', 'u-sales'), orderId));
    const [l1, l2, l3] = o.lines.map((l: { id: string }) => l.id);
    const d1 = await as('anphu', 'u-sales', (tx) => sales.deliver(tx, ctxOf('anphu', 'u-sales'), orderId, { lines: [{ orderLineId: l1, qty: 1 }, { orderLineId: l3, qty: 1 }] }));
    expect(d1.delivery.number).toBe('GH-2026-0001');
    expect(d1.order.status).toBe('delivering');
    await expect(as('anphu', 'u-sales', (tx) => sales.deliver(tx, ctxOf('anphu', 'u-sales'), orderId, { lines: [{ orderLineId: l3, qty: 2 }] }))).rejects.toMatchObject({ code: 'invalid' });
    await drainOutbox(db, CONSUMERS, { today: TODAY });
    expect(await as('anphu', 'u-acct', (tx) => finance.listQueue(tx, ctxOf('anphu', 'u-acct')))).toHaveLength(0);
    // giao dở chưa lập hoá đơn được: phần giao sau sẽ không bao giờ vào hoá đơn
    await expect(as('anphu', 'u-acct', (tx) => finance.invoiceFromOrder(tx, ctxOf('anphu', 'u-acct'), orderId))).rejects.toMatchObject({ code: 'state' });
    const d2 = await as('anphu', 'u-sales', (tx) => sales.deliver(tx, ctxOf('anphu', 'u-sales'), orderId, { lines: [{ orderLineId: l2, qty: 40 }, { orderLineId: l3, qty: 1 }] }));
    expect(d2.order.status).toBe('delivered');
    const r1 = await drainOutbox(db, CONSUMERS, { today: TODAY });
    expect(r1.failed).toEqual([]);
    const queue = await as('anphu', 'u-acct', (tx) => finance.listQueue(tx, ctxOf('anphu', 'u-acct')));
    expect(queue).toMatchObject([{ order_id: orderId, order_number: 'DH-2026-0001' }]);
    // relay chạy lại không làm gì thêm
    expect((await drainOutbox(db, CONSUMERS, { today: TODAY })).published).toBe(0);
  });

  it('hoá đơn nháp từ đơn, một đơn một hoá đơn; phát hành cần quyền quản lý', async () => {
    const inv = await as('anphu', 'u-acct', (tx) => finance.invoiceFromOrder(tx, ctxOf('anphu', 'u-acct'), orderId));
    invoiceId = inv.id;
    expect(inv).toMatchObject({ status: 'draft', number: null, total: 258172000, payment_term_days: 30 });
    await expect(as('anphu', 'u-acct', (tx) => finance.invoiceFromOrder(tx, ctxOf('anphu', 'u-acct'), orderId))).rejects.toMatchObject({ code: 'conflict' });
    await expect(as('anphu', 'u-cashier', (tx) => finance.issueInvoice(tx, ctxOf('anphu', 'u-cashier'), invoiceId, 1))).rejects.toMatchObject({ code: 'forbidden' });
    const issued = await as('anphu', 'u-acct', (tx) => finance.issueInvoice(tx, ctxOf('anphu', 'u-acct'), invoiceId, 1));
    expect(issued).toMatchObject({ status: 'issued', number: 'HD-2026-0001', issue_date: TODAY, due_date: '2026-12-23', balance: 258172000, overdue: false });
    expect((await as('anphu', 'u-acct', (tx) => finance.listQueue(tx, ctxOf('anphu', 'u-acct'))))).toHaveLength(0);
  });

  it('thu một phần rồi thu đủ; không thu vượt; net theo tỷ lệ chưa VAT', async () => {
    const c = ctxOf('anphu', 'u-cashier');
    await expect(as('anphu', 'u-cashier', (tx) => finance.recordReceipt(tx, c, { invoiceId, amount: 300000000 }))).rejects.toMatchObject({ code: 'invalid' });
    await expect(as('anphu', 'u-cashier', (tx) => finance.recordReceipt(tx, c, { invoiceId, amount: 1000, date: '2026-11-01' }))).rejects.toMatchObject({ code: 'invalid', details: { field: 'date' } });
    await expect(as('anphu', 'u-cashier', (tx) => finance.recordReceipt(tx, c, { invoiceId, amount: 1000, date: '2026-12-31' }))).rejects.toMatchObject({ code: 'invalid', details: { field: 'date' } });
    const r1 = await as('anphu', 'u-cashier', (tx) => finance.recordReceipt(tx, c, { invoiceId, amount: 100000000, method: 'bank' }));
    expect(r1.receipt).toMatchObject({ number: 'PT-2026-0001', amount: 100000000, net: Math.round((100000000 * 238400000) / 258172000) });
    expect(r1.invoice).toMatchObject({ status: 'partial', paid_amount: 100000000, balance: 158172000 });
    await expect(as('anphu', 'u-acct', (tx) => finance.voidInvoice(tx, ctxOf('anphu', 'u-acct'), invoiceId, { reason: 'Sai khách', version: 3 }))).rejects.toMatchObject({ code: 'state' });
    const r2 = await as('anphu', 'u-cashier', (tx) => finance.recordReceipt(tx, c, { invoiceId, amount: 158172000 }));
    expect(r2.invoice).toMatchObject({ status: 'paid', balance: 0 });
    expect(r2.invoice.receipts.map((x: { number: string }) => x.number)).toEqual(['PT-2026-0001', 'PT-2026-0002']);
    await expect(as('anphu', 'u-cashier', (tx) => finance.recordReceipt(tx, c, { invoiceId, amount: 1 }))).rejects.toMatchObject({ code: 'state' });
  });

  it('sự kiện ghi đúng thứ tự trong outbox', async () => {
    const types = (await db.query("SELECT type FROM event_outbox WHERE tenant_id = $1 ORDER BY id", [ids.anphu.id])).rows.map((r) => r.type);
    expect(types).toEqual(['sales.order.confirmed', 'sales.delivery.posted', 'sales.delivery.posted', 'sales.order.delivered', 'finance.invoice.issued', 'finance.payment.recorded', 'finance.payment.recorded', 'finance.invoice.paid']);
  });

  it('quá hạn và tuổi nợ tính theo ngày nghiệp vụ', async () => {
    const o = await as('anphu', 'u-owner', (tx) => sales.createOrder(tx, ctxOf('anphu', 'u-owner'), { partnerId: ids.anphu.partners['KH-0002'], lines: [{ name: 'Tư vấn', qty: 1, unitPrice: 10000000, vatCode: '10' }] }));
    await as('anphu', 'u-owner', (tx) => sales.confirmOrder(tx, ctxOf('anphu', 'u-owner'), o.id, 1));
    await as('anphu', 'u-owner', (tx) => sales.deliver(tx, ctxOf('anphu', 'u-owner'), o.id, { lines: [{ orderLineId: o.lines[0].id, qty: 1 }] }));
    const inv = await as('anphu', 'u-owner', (tx) => finance.invoiceFromOrder(tx, ctxOf('anphu', 'u-owner'), o.id));
    await as('anphu', 'u-owner', (tx) => finance.issueInvoice(tx, ctxOf('anphu', 'u-owner', '2026-10-01'), inv.id, 1));
    const late = await as('anphu', 'u-acct', (tx) => finance.getInvoice(tx, ctxOf('anphu', 'u-acct'), inv.id));
    expect(late).toMatchObject({ number: 'HD-2026-0002', due_date: '2026-10-16', overdue: true, daysOverdue: 38, aging: 'd60' });
    const ar = await as('anphu', 'u-acct', (tx) => finance.receivables(tx, ctxOf('anphu', 'u-acct')));
    expect(ar).toEqual([{ partnerId: ids.anphu.partners['KH-0002'], name: 'Công ty CP Xây dựng Đông Á', currency: 'VND', total: 11000000, buckets: { d60: 11000000 } }]);
    const overdue = await as('anphu', 'u-acct', (tx) => finance.listInvoices(tx, ctxOf('anphu', 'u-acct'), { overdue: true }));
    expect(overdue.map((x) => x.number)).toEqual(['HD-2026-0002']);
  });

  it('huỷ hoá đơn chưa thu, rồi lập lại được cho cùng đơn', async () => {
    const o = await as('anphu', 'u-owner', (tx) => sales.createOrder(tx, ctxOf('anphu', 'u-owner'), { partnerId: ids.anphu.partners['KH-0003'], lines: [{ name: 'Lắp đặt', qty: 2, unitPrice: 1500000, vatCode: '8' }] }));
    await as('anphu', 'u-owner', (tx) => sales.confirmOrder(tx, ctxOf('anphu', 'u-owner'), o.id, 1));
    await as('anphu', 'u-owner', (tx) => sales.deliver(tx, ctxOf('anphu', 'u-owner'), o.id, { lines: [{ orderLineId: o.lines[0].id, qty: 2 }] }));
    const inv = await as('anphu', 'u-owner', (tx) => finance.invoiceFromOrder(tx, ctxOf('anphu', 'u-owner'), o.id));
    await as('anphu', 'u-owner', (tx) => finance.issueInvoice(tx, ctxOf('anphu', 'u-owner'), inv.id, 1));
    const v = await as('anphu', 'u-acct', (tx) => finance.voidInvoice(tx, ctxOf('anphu', 'u-acct'), inv.id, { reason: 'Sai đơn giá', version: 2 }));
    expect(v).toMatchObject({ status: 'void', void_reason: 'Sai đơn giá' });
    const again = await as('anphu', 'u-owner', (tx) => finance.invoiceFromOrder(tx, ctxOf('anphu', 'u-owner'), o.id));
    expect(again.total).toBe(3240000);
    // huỷ hoá đơn nháp: giữ lại với trạng thái 'cancelled' (không xoá, không số); đơn lập lại được lần nữa
    expect(await as('anphu', 'u-acct', (tx) => finance.voidInvoice(tx, ctxOf('anphu', 'u-acct'), again.id, { reason: 'Nháp thừa', version: 1 }))).toMatchObject({ status: 'cancelled', number: null });
    const third = await as('anphu', 'u-owner', (tx) => finance.invoiceFromOrder(tx, ctxOf('anphu', 'u-owner'), o.id));
    expect(third).toMatchObject({ status: 'draft', total: 3240000 });
  });
});

describe('cách ly tenant và quyền', () => {
  it('RLS: tenant khác không thấy và không sửa được dữ liệu, kể cả truy vấn không lọc tenant', async () => {
    const seen = await as('minhlong', 'u-owner', async (tx) => (await tx.query('SELECT count(*)::int AS n FROM sales_order')).rows[0].n);
    expect(seen).toBe(0);
    const anId = (await db.query("SELECT id FROM invoice WHERE number = 'HD-2026-0001'")).rows[0].id;
    await expect(as('minhlong', 'u-owner', (tx) => finance.getInvoice(tx, ctxOf('minhlong', 'u-owner'), anId))).rejects.toMatchObject({ code: 'not_found' });
    const changed = await as('minhlong', 'u-owner', async (tx) => (await tx.query("UPDATE invoice SET void_reason = 'x'")).rowCount);
    expect(changed).toBe(0);
    await expect(as('minhlong', 'u-owner', (tx) => tx.query('INSERT INTO partner (tenant_id, code, name) VALUES ($1, $2, $3)', [ids.anphu.id, 'X', 'X']))).rejects.toThrow(/row-level security/);
  });
  it('mỗi tenant đánh số riêng', async () => {
    const o = await as('minhlong', 'u-owner', (tx) => sales.createOrder(tx, ctxOf('minhlong', 'u-owner'), { partnerId: ids.minhlong.partners['KH-0001'], lines: [{ name: 'A', qty: 1, unitPrice: 1000 }] }));
    const c = await as('minhlong', 'u-owner', (tx) => sales.confirmOrder(tx, ctxOf('minhlong', 'u-owner'), o.id, 1));
    expect(c.number).toBe('DH-2026-0001');
  });
  it('hai người xác nhận đơn cùng lúc không trùng số', async () => {
    const mk = () => as('minhlong', 'u-owner', (tx) => sales.createOrder(tx, ctxOf('minhlong', 'u-owner'), { partnerId: ids.minhlong.partners['KH-0002'], lines: [{ name: 'B', qty: 1, unitPrice: 1000 }] }));
    const orders = await Promise.all(Array.from({ length: 8 }, mk));
    const confirmed = await Promise.all(orders.map((o) => as('minhlong', 'u-owner', (tx) => sales.confirmOrder(tx, ctxOf('minhlong', 'u-owner'), o.id, 1))));
    const numbers = confirmed.map((o) => o.number).sort();
    expect(new Set(numbers).size).toBe(8);
    expect(numbers[7]).toBe('DH-2026-0009');
  });
  it('người chỉ xem không tạo được đơn; người không có Bán hàng không đọc được đơn', async () => {
    await expect(as('anphu', 'u-view', (tx) => sales.createOrder(tx, ctxOf('anphu', 'u-view'), { partnerId: ids.anphu.partners['KH-0001'], lines: [{ name: 'A', qty: 1, unitPrice: 1 }] }))).rejects.toMatchObject({ code: 'forbidden' });
    await expect(as('anphu', 'u-cashier', (tx) => sales.listOrders(tx, ctxOf('anphu', 'u-cashier'), {}))).rejects.toMatchObject({ code: 'forbidden' });
  });
});
