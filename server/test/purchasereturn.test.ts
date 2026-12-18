// 0026: trả hàng mua — xuất kho phần hàng hoá, Nợ 331 / Có 3388 + 1331, giảm số còn nợ của hoá đơn
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { TODAY, freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let n = 0;
const call = (method: 'GET' | 'POST' | 'PUT', url: string, { user = 'u-sales', body }: { user?: string; body?: unknown } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `pr-test-${++n}` } : {}) }, ...(body ? { payload: body as object } : {}) });
const gl = async (code: string) => Number((await db.query('SELECT coalesce(sum(debit - credit), 0) AS b FROM journal_line WHERE account_code = $1', [code])).rows[0].b);
const entry = async (type: string, id: string) => {
  const e = (await db.query('SELECT id FROM journal_entry WHERE source_type = $1 AND source_id = $2', [type, id])).rows[0];
  const lines = e ? (await db.query('SELECT account_code, debit::float AS d, credit::float AS c FROM journal_line WHERE entry_id = $1 ORDER BY line_no', [e.id])).rows : [];
  return lines.map((l) => [l.account_code, l.d, l.c]);
};

let bill: { id: string; version: number };
let goods: string;

beforeAll(async () => {
  ({ db } = await freshDb());
  app = buildApp({ db, today: TODAY });
  const supplier = (await call('POST', '/api/v1/partners', { user: 'u-owner', body: { code: 'NCC-R', name: 'Công ty Linh kiện R', taxCode: '0301234567', roles: ['supplier'], paymentTermDays: 15 } })).json().id;
  goods = (await call('POST', '/api/v1/products', { user: 'u-owner', body: { code: 'HH-R', name: 'Cảm biến', kind: 'goods', unit: 'cái', unitPrice: 500000, vatCode: '10' } })).json().id;
  const service = (await call('POST', '/api/v1/products', { user: 'u-owner', body: { code: 'DV-R', name: 'Lắp đặt', kind: 'service', unit: 'lần', unitPrice: 1000000, vatCode: '10' } })).json().id;
  const wh = (await call('POST', '/api/v1/warehouses', { user: 'u-owner', body: { code: 'K1', name: 'Kho chính', isDefault: true } })).json().id;
  await db.query('UPDATE business_settings SET stock_gl = true, version = version + 1');
  let po = (await call('POST', '/api/v1/purchasing/orders', { body: { partnerId: supplier, warehouseId: wh, lines: [{ productId: goods, qty: 10, unitPrice: 400000 }, { productId: service, qty: 1, unitPrice: 1000000 }] } })).json();
  po = (await call('POST', `/api/v1/purchasing/orders/${po.id}/submit`, { body: { version: po.version } })).json();
  po = (await call('POST', `/api/v1/purchasing/orders/${po.id}/decide`, { user: 'u-acct', body: { approve: true, version: po.version } })).json();
  await call('POST', `/api/v1/purchasing/orders/${po.id}/receipts`, { body: { lines: [{ lineNo: 1, qty: 10 }, { lineNo: 2, qty: 1 }] } });
  bill = (await call('POST', `/api/v1/purchasing/orders/${po.id}/bills`, { body: { vendorInvoice: 'R-001', lines: [{ lineNo: 1, qty: 10 }, { lineNo: 2, qty: 1 }] } })).json();
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('trả hàng mua', () => {
  it('kiểm tra đầu vào: người mua không được trả; dòng lạ và quá số lượng bị chặn', async () => {
    const body = { billId: bill.id, reason: 'Hàng lỗi', lines: [{ billLineNo: 1, qty: 3 }] };
    expect((await call('POST', '/api/v1/purchasing/returns', { user: 'u-sales', body })).statusCode).toBe(403);
    expect((await call('POST', '/api/v1/purchasing/returns', { user: 'u-acct', body: { ...body, lines: [{ billLineNo: 9, qty: 1 }] } })).statusCode).toBe(400);
    const over = await call('POST', '/api/v1/purchasing/returns', { user: 'u-acct', body: { ...body, lines: [{ billLineNo: 1, qty: 11 }] } });
    expect(over.statusCode).toBe(409);
    expect(over.json().message).toMatch(/còn 10/);
  });

  it('trả 3 cái: xuất kho, Nợ 331 / Có 3388 + 1331, hoá đơn giảm số còn nợ', async () => {
    const before = { stock156: await gl('156'), n3388: await gl('3388') };
    const r = await call('POST', '/api/v1/purchasing/returns', { user: 'u-acct', body: { billId: bill.id, reason: 'Hàng lỗi', lines: [{ billLineNo: 1, qty: 3 }] } });
    expect(r.statusCode, JSON.stringify(r.json())).toBe(201);
    const ret = r.json();
    expect(ret).toMatchObject({ number: expect.stringMatching(/^TM-2026-/), net: 1200000, vat: 120000, total: 1320000 });
    expect(await entry('purchase_return', ret.id)).toEqual([['331', 1320000, 0], ['3388', 0, 1200000], ['1331', 0, 120000]]);
    // xuất kho trả: Có 156 / Nợ 3388 theo giá bình quân 400.000 → 3388 sạch
    expect(await gl('156')).toBe(before.stock156 - 1200000);
    expect(await gl('3388')).toBe(before.n3388);
    const bal = (await call('GET', '/api/v1/stock/balances')).json() as { product_id: string; qty: string }[];
    expect(Number(bal.find((b) => b.product_id === goods)!.qty)).toBe(7);
    const b = (await call('GET', `/api/v1/purchasing/bills/${bill.id}`)).json();
    expect(b).toMatchObject({ returned: 1320000, paid: 0, status: 'open' });
    expect(b.returns).toHaveLength(1);
    const ap = (await call('GET', '/api/v1/purchasing/payables')).json();
    expect(Number(ap[0].balance)).toBe(Number(b.total) - 1320000);
  });

  it('trả quá phần còn lại của dòng bị chặn; trả tiền chỉ được đến số còn nợ', async () => {
    const over = await call('POST', '/api/v1/purchasing/returns', { user: 'u-acct', body: { billId: bill.id, reason: 'Thêm', lines: [{ billLineNo: 1, qty: 8 }] } });
    expect(over.statusCode).toBe(409);
    const b = (await call('GET', `/api/v1/purchasing/bills/${bill.id}`)).json();
    const owed = Number(b.total) - Number(b.returned);
    expect((await call('POST', `/api/v1/purchasing/bills/${bill.id}/payments`, { user: 'u-acct', body: { amount: owed + 1 } })).statusCode).toBe(409);
    const p = await call('POST', `/api/v1/purchasing/bills/${bill.id}/payments`, { user: 'u-acct', body: { amount: owed, method: 'bank' } });
    expect(p.json()).toMatchObject({ status: 'paid' });
  });

  it('hoá đơn đã trả đủ: trả hàng thêm cần hoàn tiền từ NCC, bị chặn; 331 về 0', async () => {
    const r = await call('POST', '/api/v1/purchasing/returns', { user: 'u-acct', body: { billId: bill.id, reason: 'Muộn', lines: [{ billLineNo: 1, qty: 1 }] } });
    expect(r.statusCode).toBe(409);
    expect(await gl('331')).toBe(0);
  });

  it('dữ liệu kê khai VAT: hoá đơn mua trừ phần trả hàng; chỉ kế toán trưởng trở lên xem', async () => {
    const period = TODAY.slice(0, 7);
    expect((await call('GET', `/api/v1/finance/vat-data?period=${period}`, { user: 'u-sales' })).statusCode).toBe(403);
    expect((await call('GET', '/api/v1/finance/vat-data?period=2026-13', { user: 'u-acct' })).statusCode).toBe(400);
    const r = (await call('GET', `/api/v1/finance/vat-data?period=${period}`, { user: 'u-acct' })).json();
    expect(r.input.map((x: { vat: string }) => Number(x.vat))).toEqual([500000, -120000]);
    expect(r.summary).toMatchObject({ inputNet: 3800000, inputVat: 380000, outputVat: 0, payable: -380000 });
  });
});
