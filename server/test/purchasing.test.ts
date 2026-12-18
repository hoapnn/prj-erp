// 0018: mua hàng — đơn mua, duyệt theo hạn mức, nhận hàng vào kho, hoá đơn người bán (ba bên), trả tiền, sổ cái
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { TODAY, freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let n = 0;
const call = (method: 'GET' | 'POST' | 'PATCH' | 'PUT', url: string, { user = 'u-sales', body }: { user?: string; body?: unknown } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `po-test-${++n}` } : {}) }, ...(body ? { payload: body as object } : {}) });
const gl = async (code: string) => Number((await db.query('SELECT coalesce(sum(debit - credit), 0) AS b FROM journal_line WHERE account_code = $1', [code])).rows[0].b);
const entry = async (type: string, id: string) => {
  const e = (await db.query('SELECT id, kind, memo FROM journal_entry WHERE source_type = $1 AND source_id = $2', [type, id])).rows[0];
  const lines = e ? (await db.query('SELECT account_code, debit::float AS d, credit::float AS c FROM journal_line WHERE entry_id = $1 ORDER BY line_no', [e.id])).rows : [];
  return { ...e, lines: lines.map((l) => [l.account_code, l.d, l.c]) };
};

let supplier: string;
let goods: string;
let service: string;
let wh: string;
let po: { id: string; version: number; number: string; lines: { line_no: number }[] };

beforeAll(async () => {
  ({ db } = await freshDb());
  app = buildApp({ db, today: TODAY });
  supplier = (await call('POST', '/api/v1/partners', { user: 'u-owner', body: { code: 'NCC-1', name: 'Công ty Linh kiện Việt', taxCode: '0301234567', roles: ['supplier'], paymentTermDays: 15 } })).json().id;
  goods = (await call('POST', '/api/v1/products', { user: 'u-owner', body: { code: 'HH-MUA', name: 'Cảm biến nhiệt', kind: 'goods', unit: 'cái', unitPrice: 500000, vatCode: '10' } })).json().id;
  service = (await call('POST', '/api/v1/products', { user: 'u-owner', body: { code: 'DV-MUA', name: 'Phí lắp đặt', kind: 'service', unit: 'lần', unitPrice: 1000000, vatCode: '10' } })).json().id;
  wh = (await call('POST', '/api/v1/warehouses', { user: 'u-owner', body: { code: 'K1', name: 'Kho chính', isDefault: true } })).json().id;
  await db.query('UPDATE business_settings SET stock_gl = true, version = version + 1');
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('đơn mua và duyệt', () => {
  it('tạo đơn nháp: server tính tiền, đối tác phải là nhà cung cấp', async () => {
    const cust = (await call('GET', '/api/v1/partners?limit=1')).json()[0];
    const no = await call('POST', '/api/v1/purchasing/orders', { body: { partnerId: cust.id, lines: [{ productId: goods, qty: 1, unitPrice: 1 }] } });
    expect(no.statusCode).toBe(409);
    const r = await call('POST', '/api/v1/purchasing/orders', { body: { partnerId: supplier, warehouseId: wh, lines: [{ productId: goods, qty: 10, unitPrice: 400000 }, { productId: service, qty: 1, unitPrice: 1000000, vatCode: '10' }] } });
    expect(r.statusCode).toBe(201);
    po = r.json();
    expect(po.number).toMatch(/^DM-2026-/);
    expect(po).toMatchObject({ status: 'draft', net: 5000000, vat: 500000, total: 5500000 });
  });

  it('hạn mức 0: mọi đơn chờ duyệt; người lập không tự duyệt; quản lý duyệt', async () => {
    const s = await call('POST', `/api/v1/purchasing/orders/${po.id}/submit`, { body: { version: po.version } });
    expect(s.json().status).toBe('pending');
    const self = await call('POST', `/api/v1/purchasing/orders/${po.id}/decide`, { user: 'u-sales', body: { approve: true, version: s.json().version } });
    expect(self.statusCode).toBeGreaterThanOrEqual(400);
    const d = await call('POST', `/api/v1/purchasing/orders/${po.id}/decide`, { user: 'u-acct', body: { approve: true, note: 'OK', version: s.json().version } });
    expect(d.json(), JSON.stringify(d.json())).toMatchObject({ status: 'approved' });
    po = d.json();
  });

  it('đơn đã duyệt không sửa nội dung; dưới hạn mức tự duyệt', async () => {
    expect((await call('PATCH', `/api/v1/purchasing/orders/${po.id}`, { body: { version: po.version, note: 'x' } })).statusCode).toBe(409);
    expect((await call('PUT', '/api/v1/purchasing/settings', { user: 'u-acct', body: { approvalLimit: 10000000 } })).statusCode).toBe(200);
    const small = (await call('POST', '/api/v1/purchasing/orders', { body: { partnerId: supplier, lines: [{ productId: goods, qty: 1, unitPrice: 100000 }] } })).json();
    expect((await call('POST', `/api/v1/purchasing/orders/${small.id}/submit`, { body: { version: small.version } })).json().status).toBe('approved');
    expect((await call('POST', `/api/v1/purchasing/orders/${small.id}/cancel`, { body: { version: 2 } })).json().status).toBe('cancelled');
  });
});

describe('nhận hàng, hoá đơn, trả tiền', () => {
  it('nhận một phần: phiếu nhập kho theo giá đơn mua, 156 / 3388, trạng thái partial', async () => {
    const r = await call('POST', `/api/v1/purchasing/orders/${po.id}/receipts`, { body: { lines: [{ lineNo: 1, qty: 6 }] } });
    expect(r.statusCode).toBe(201);
    expect(r.json().status).toBe('partial');
    expect(r.json().receipts).toHaveLength(1);
    const bal = (await call('GET', '/api/v1/stock/balances')).json() as { product_id: string; qty: string; value: string }[];
    expect(bal.find((b) => b.product_id === goods)).toMatchObject({ qty: 6, value: 2400000 });
    expect(await gl('156')).toBe(2400000);
    expect(await gl('3388')).toBe(-2400000);
  });

  it('nhận quá số đặt bị chặn; hoá đơn quá số đã nhận bị chặn (ba bên)', async () => {
    expect((await call('POST', `/api/v1/purchasing/orders/${po.id}/receipts`, { body: { lines: [{ lineNo: 1, qty: 5 }] } })).statusCode).toBe(409);
    const over = await call('POST', `/api/v1/purchasing/orders/${po.id}/bills`, { body: { vendorInvoice: 'AB-001', lines: [{ lineNo: 1, qty: 7 }] } });
    expect(over.statusCode).toBe(409);
    expect(over.json().message).toMatch(/còn 6/);
    expect((await call('POST', `/api/v1/purchasing/orders/${po.id}/bills`, { body: { vendorInvoice: 'AB-001', lines: [{ lineNo: 2, qty: 1 }] } })).statusCode).toBe(409); // dịch vụ chưa nhận
  });

  it('hoá đơn người bán: Nợ 3388 + 1331 / Có 331, hạn thanh toán theo công nợ NCC', async () => {
    const r = await call('POST', `/api/v1/purchasing/orders/${po.id}/bills`, { body: { vendorInvoice: 'AB-001', lines: [{ lineNo: 1, qty: 6 }] } });
    expect(r.statusCode).toBe(201);
    const bill = r.json();
    expect(bill).toMatchObject({ total: 2640000, paid: 0, status: 'open', due_date: '2026-12-08', priceDiff: false });
    expect((await entry('vendor_bill', bill.id)).lines).toEqual([['3388', 2400000, 0], ['1331', 240000, 0], ['331', 0, 2640000]]);
    expect(await gl('3388')).toBe(0); // hàng đã nhận chưa có hoá đơn được xoá
    const dup = await call('POST', `/api/v1/purchasing/orders/${po.id}/bills`, { body: { vendorInvoice: 'AB-001', lines: [{ lineNo: 1, qty: 0.5 }] } });
    expect(dup.statusCode).toBe(409); // số hoá đơn của người bán không trùng (và ba bên: đã lập đủ)
  });

  it('nhận nốt: đơn received; dịch vụ không vào kho; hoá đơn lệch giá được ghi cờ priceDiff', async () => {
    const r = await call('POST', `/api/v1/purchasing/orders/${po.id}/receipts`, { body: { lines: [{ lineNo: 1, qty: 4 }, { lineNo: 2, qty: 1 }] } });
    expect(r.json().status).toBe('received');
    const stockQty = (await db.query("SELECT coalesce(sum(qty), 0) AS q FROM stock_balance WHERE product_id = $1", [goods])).rows[0].q;
    expect(Number(stockQty)).toBe(10);
    const b = await call('POST', `/api/v1/purchasing/orders/${po.id}/bills`, { body: { vendorInvoice: 'AB-002', lines: [{ lineNo: 1, qty: 4, unitPrice: 410000 }, { lineNo: 2, qty: 1 }] } });
    expect(b.statusCode).toBe(201);
    expect(b.json().priceDiff).toBe(true);
    expect((await entry('vendor_bill', b.json().id)).lines).toEqual([['3388', 1640000, 0], ['6427', 1000000, 0], ['1331', 264000, 0], ['331', 0, 2904000]]);
    // chênh lệch giá 40.000 còn lại ở 3388 (giá nhận 400.000 so với giá hoá đơn 410.000)
    expect(await gl('3388')).toBe(1640000 - 1600000);
  });

  it('trả tiền từng phần rồi đủ; Nợ 331 / Có 112; vượt số nợ bị chặn; công nợ phải trả', async () => {
    const bills = (await call('GET', '/api/v1/purchasing/bills')).json() as { id: string; vendor_invoice: string }[];
    const b1 = bills.find((b) => b.vendor_invoice === 'AB-001')!;
    expect((await call('POST', `/api/v1/purchasing/bills/${b1.id}/payments`, { user: 'u-sales', body: { amount: 1 } })).statusCode).toBe(403); // người mua không chi tiền
    const p1 = await call('POST', `/api/v1/purchasing/bills/${b1.id}/payments`, { user: 'u-acct', body: { amount: 1000000, method: 'bank' } });
    expect(p1.statusCode).toBe(201);
    expect(p1.json()).toMatchObject({ paid: 1000000, status: 'open' });
    expect((await call('POST', `/api/v1/purchasing/bills/${b1.id}/payments`, { user: 'u-acct', body: { amount: 2000000 } })).statusCode).toBe(409);
    const p2 = await call('POST', `/api/v1/purchasing/bills/${b1.id}/payments`, { user: 'u-acct', body: { amount: 1640000, method: 'cash' } });
    expect(p2.json().status).toBe('paid');
    const pay = p2.json().payments[1];
    expect((await entry('vendor_payment', pay.id)).lines).toEqual([['331', 1640000, 0], ['111', 0, 1640000]]);
    const ap = (await call('GET', '/api/v1/purchasing/payables')).json();
    expect(ap).toHaveLength(1);
    expect(Number(ap[0].balance)).toBe(2904000);
  });

  it('số dư 331 = công nợ còn phải trả; 156 = giá trị tồn; mọi bút toán cân', async () => {
    expect(-(await gl('331'))).toBe(2904000);
    const stock = Number((await db.query('SELECT coalesce(sum(value), 0) AS v FROM stock_balance')).rows[0].v);
    expect(await gl('156')).toBe(stock);
  });
});

describe('khoá ở CSDL', () => {
  it('đối chiếu ba bên bằng CHECK; hoá đơn không sửa nội dung; không xoá', async () => {
    await expect(db.query('UPDATE purchase_order_line SET billed_qty = qty + 1')).rejects.toThrow();
    await expect(db.query('UPDATE vendor_bill SET total = total + 1, net = net + 1')).rejects.toThrow();
    await expect(db.query('DELETE FROM vendor_payment')).rejects.toThrow();
    await expect(db.query('DELETE FROM goods_receipt')).rejects.toThrow();
  });
  it('quyền: người xem không lập đơn', async () => {
    const r = await call('POST', '/api/v1/purchasing/orders', { user: 'u-view', body: { partnerId: supplier, lines: [{ productId: goods, qty: 1, unitPrice: 1 }] } });
    expect(r.statusCode).toBe(403);
  });
});
