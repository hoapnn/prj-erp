// 0015: kho và tồn kho — phiếu nhập/xuất/chuyển/điều chỉnh/đảo, giá vốn bình quân, không âm tồn, sổ khớp số dư, xuất kho theo phiếu giao
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { CONSUMERS } from '../src/consumers';
import type { Db } from '../src/db';
import { drainOutbox } from '../src/platform/outbox';
import { TODAY, freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let n = 0;
const call = (method: 'GET' | 'POST' | 'PATCH', url: string, { user = 'u-owner', body }: { user?: string; body?: unknown } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `st-test-${++n}` } : {}) }, ...(body ? { payload: body as object } : {}) });
const bal = async (wh: string, product: string) => (await db.query('SELECT qty::float, value::float FROM stock_balance WHERE warehouse_id = $1 AND product_id = $2', [wh, product])).rows[0] ?? { qty: 0, value: 0 };

let w1: { id: string; version: number };
let w2: { id: string };
let sp1: string;
let sp2: string;
let svc: string;

beforeAll(async () => {
  ({ db } = await freshDb());
  app = buildApp({ db, today: TODAY });
  const [a, b] = (await call('GET', '/api/v1/products')).json() as { id: string }[];
  sp1 = a.id;
  sp2 = b.id;
  svc = (await call('POST', '/api/v1/products', { body: { code: 'DV-1', name: 'Công lắp đặt', kind: 'service', unitPrice: 500000 } })).json().id;
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('kho (0015)', () => {
  it('kho đầu tiên tự là mặc định, đổi mặc định chuyển cờ; mã trùng, thiếu quyền bị từ chối', async () => {
    w1 = (await call('POST', '/api/v1/warehouses', { body: { code: 'K1', name: 'Kho chính' } })).json();
    expect(w1).toMatchObject({ is_default: true, active: true });
    w2 = (await call('POST', '/api/v1/warehouses', { body: { code: 'K2', name: 'Kho phụ', isDefault: true } })).json();
    const list = (await call('GET', '/api/v1/warehouses', { user: 'u-view' })).json() as { code: string; is_default: boolean }[];
    expect(list.filter((w) => w.is_default).map((w) => w.code)).toEqual(['K2']);
    expect((await call('POST', '/api/v1/warehouses', { body: { code: 'K1', name: 'Trùng' } })).statusCode).toBe(409);
    expect((await call('POST', '/api/v1/warehouses', { user: 'u-sales', body: { code: 'K3', name: 'X' } })).statusCode).toBe(403);
    expect((await call('GET', '/api/v1/warehouses', { user: 'u-cashier' })).statusCode).toBe(403);
  });

  it('nhập kho: giá trị = số lượng × đơn giá; dịch vụ và thiếu đơn giá bị từ chối', async () => {
    const r = await call('POST', '/api/v1/stock/moves', { body: { kind: 'receipt', warehouseId: w1.id, lines: [{ productId: sp1, qty: 10, unitCost: 100000 }, { productId: sp2, qty: 4, unitCost: 250000 }] } });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toMatchObject({ kind: 'receipt', number: 'PK-2026-0001' });
    expect(await bal(w1.id, sp1)).toEqual({ qty: 10, value: 1000000 });
    expect((await call('POST', '/api/v1/stock/moves', { body: { kind: 'receipt', warehouseId: w1.id, lines: [{ productId: sp1, qty: 1 }] } })).statusCode).toBe(400);
    expect((await call('POST', '/api/v1/stock/moves', { body: { kind: 'receipt', warehouseId: w1.id, lines: [{ productId: svc, qty: 1, unitCost: 1 }] } })).statusCode).toBe(409);
    expect((await call('POST', '/api/v1/stock/moves', { user: 'u-view', body: { kind: 'receipt', warehouseId: w1.id, lines: [{ productId: sp1, qty: 1, unitCost: 1 }] } })).statusCode).toBe(403);
  });

  it('xuất kho theo giá bình quân; vượt tồn bị chặn và không để lại gì', async () => {
    await call('POST', '/api/v1/stock/moves', { body: { kind: 'receipt', warehouseId: w1.id, lines: [{ productId: sp1, qty: 10, unitCost: 200000 }] } });
    expect(await bal(w1.id, sp1)).toEqual({ qty: 20, value: 3000000 });
    const x = (await call('POST', '/api/v1/stock/moves', { body: { kind: 'issue', warehouseId: w1.id, reason: 'Xuất bán', lines: [{ productId: sp1, qty: 5 }] } })).json();
    expect(x, JSON.stringify(x)).toHaveProperty('lines');
    expect(x.lines[0]).toMatchObject({ qty: 5 });
    expect(Number(x.lines[0].value)).toBe(750000); // 5 × 150.000
    expect(await bal(w1.id, sp1)).toEqual({ qty: 15, value: 2250000 });
    const before = Number((await db.query('SELECT count(*) FROM stock_move')).rows[0].count);
    const over = await call('POST', '/api/v1/stock/moves', { body: { kind: 'issue', warehouseId: w1.id, lines: [{ productId: sp2, qty: 2 }, { productId: sp1, qty: 16 }] } });
    expect(over.statusCode).toBe(409);
    expect(over.json().message).toMatch(/không đủ/);
    expect(Number((await db.query('SELECT count(*) FROM stock_move')).rows[0].count)).toBe(before);
    expect(await bal(w1.id, sp2)).toEqual({ qty: 4, value: 1000000 });
  });

  it('chuyển kho giữ nguyên giá trị, kho đi giảm, kho đến tăng; cùng kho bị từ chối', async () => {
    const t = (await call('POST', '/api/v1/stock/moves', { body: { kind: 'transfer', warehouseId: w1.id, toWarehouseId: w2.id, lines: [{ productId: sp1, qty: 3 }] } })).json();
    expect(Number(t.lines[0].value)).toBe(450000);
    expect(await bal(w1.id, sp1)).toEqual({ qty: 12, value: 1800000 });
    expect(await bal(w2.id, sp1)).toEqual({ qty: 3, value: 450000 });
    expect((await call('POST', '/api/v1/stock/moves', { body: { kind: 'transfer', warehouseId: w1.id, toWarehouseId: w1.id, lines: [{ productId: sp1, qty: 1 }] } })).statusCode).toBeGreaterThanOrEqual(400);
    expect((await call('POST', '/api/v1/stock/moves', { body: { kind: 'transfer', warehouseId: w1.id, lines: [{ productId: sp1, qty: 1 }] } })).statusCode).toBe(400);
  });

  it('điều chỉnh cần lý do và quyền quản lý; tăng không gửi giá dùng bình quân; giảm xuất theo bình quân', async () => {
    const body = { kind: 'adjust', warehouseId: w1.id, lines: [{ productId: sp1, qty: -2 }] };
    expect((await call('POST', '/api/v1/stock/moves', { body })).statusCode).toBe(400);
    expect((await call('POST', '/api/v1/stock/moves', { user: 'u-sales', body: { ...body, reason: 'Kiểm kê hao hụt' } })).statusCode).toBe(403);
    const dec = (await call('POST', '/api/v1/stock/moves', { body: { ...body, reason: 'Kiểm kê hao hụt' } })).json();
    expect(dec.lines[0]).toMatchObject({ qty: -2 });
    expect(Number(dec.lines[0].value)).toBe(300000);
    expect(await bal(w1.id, sp1)).toEqual({ qty: 10, value: 1500000 });
    const inc = (await call('POST', '/api/v1/stock/moves', { body: { kind: 'adjust', warehouseId: w1.id, reason: 'Kiểm kê thừa', lines: [{ productId: sp1, qty: 2 }] } })).json();
    expect(Number(inc.lines[0].value)).toBe(300000);
    expect(await bal(w1.id, sp1)).toEqual({ qty: 12, value: 1800000 });
  });

  it('đảo phiếu trả đúng số lượng và giá trị; không đảo hai lần; hàng đã xuất hết thì không đảo phiếu nhập', async () => {
    const rc = (await call('POST', '/api/v1/stock/moves', { body: { kind: 'receipt', warehouseId: w2.id, lines: [{ productId: sp2, qty: 6, unitCost: 300000 }] } })).json();
    expect(await bal(w2.id, sp2)).toEqual({ qty: 6, value: 1800000 });
    const rv = await call('POST', `/api/v1/stock/moves/${rc.id}/reverse`, { body: { reason: 'Nhập nhầm kho' } });
    expect(rv.statusCode).toBe(201);
    expect(rv.json()).toMatchObject({ kind: 'reversal', reversal_of: rc.id });
    expect(await bal(w2.id, sp2)).toEqual({ qty: 0, value: 0 });
    expect((await call('POST', `/api/v1/stock/moves/${rc.id}/reverse`, { body: { reason: 'Lần hai' } })).statusCode).toBe(409);
    expect((await call('POST', `/api/v1/stock/moves/${rv.json().id}/reverse`, { body: { reason: 'Đảo phiếu đảo' } })).statusCode).toBe(409);
    expect((await call('POST', `/api/v1/stock/moves/${rc.id}/reverse`, { body: { reason: 'x' } })).statusCode).toBeGreaterThanOrEqual(400);

    const rc2 = (await call('POST', '/api/v1/stock/moves', { body: { kind: 'receipt', warehouseId: w2.id, lines: [{ productId: sp2, qty: 3, unitCost: 300000 }] } })).json();
    await call('POST', '/api/v1/stock/moves', { body: { kind: 'issue', warehouseId: w2.id, lines: [{ productId: sp2, qty: 3 }] } });
    expect((await call('POST', `/api/v1/stock/moves/${rc2.id}/reverse`, { body: { reason: 'Muộn rồi' } })).statusCode).toBe(409);
  });

  it('thẻ kho và số dư liệt kê; số dư luôn bằng tổng sổ biến động', async () => {
    const card = (await call('GET', `/api/v1/stock/card?productId=${sp1}&warehouseId=${w1.id}`)).json() as { qty_after: string }[];
    expect(Number(card.at(-1)!.qty_after)).toBe(12);
    const balances = (await call('GET', `/api/v1/stock/balances?warehouseId=${w1.id}`, { user: 'u-view' })).json() as { product_code: string; qty: string; avg_cost: number }[];
    expect(balances.map((b) => Number(b.qty)).sort((x, y) => x - y)).toEqual([4, 12]);
    expect(balances.find((b) => Number(b.qty) === 12)!.avg_cost).toBe(150000);
    const drift = (await db.query(`SELECT count(*)::int AS n FROM stock_balance b
      WHERE b.qty <> (SELECT coalesce(sum(qty_delta), 0) FROM stock_ledger l WHERE l.warehouse_id = b.warehouse_id AND l.product_id = b.product_id)
         OR b.value <> (SELECT coalesce(sum(value_delta), 0) FROM stock_ledger l WHERE l.warehouse_id = b.warehouse_id AND l.product_id = b.product_id)`)).rows[0].n;
    expect(drift).toBe(0);
    expect((await call('GET', '/api/v1/stock/moves?kind=reversal')).json()).toHaveLength(1);
  });

  it('sổ và phiếu không sửa, không xoá; số dư không ghi trực tiếp; kho còn tồn không ngừng được', async () => {
    await expect(db.query("UPDATE stock_move SET note = 'x'")).rejects.toThrow(/không sửa/);
    await expect(db.query('DELETE FROM stock_ledger')).rejects.toThrow();
    await expect(db.query('UPDATE stock_move_line SET qty = qty')).rejects.toThrow();
    const tid = (await db.query("SELECT id FROM tenant WHERE code = 'anphu'")).rows[0].id;
    const asApp = await db.connect();
    try {
      await asApp.query('BEGIN');
      await asApp.query('SET LOCAL ROLE erp_app');
      await asApp.query("SELECT set_config('app.tenant_id', $1, true)", [tid]);
      await expect(asApp.query('UPDATE stock_balance SET qty = 999')).rejects.toThrow();
      await asApp.query('ROLLBACK');
      await asApp.query('BEGIN');
      await asApp.query('SET LOCAL ROLE erp_app');
      await asApp.query("SELECT set_config('app.tenant_id', $1, true)", [tid]);
      await expect(asApp.query('INSERT INTO stock_balance (tenant_id, warehouse_id, product_id, qty, value) SELECT tenant_id, id, $1, 1, 1 FROM warehouse LIMIT 1', [sp1])).rejects.toThrow();
    } finally {
      await asApp.query('ROLLBACK').catch(() => undefined);
      asApp.release();
    }
    const stop = await call('PATCH', `/api/v1/warehouses/${w1.id}`, { body: { version: 1, active: false, stoppedReason: 'Đóng kho' } });
    expect(stop.statusCode).toBe(409);
  });

  it('giao hàng tự xuất kho khi bật cờ: đúng kho mặc định, đúng số lượng, chạy lại không xuất đôi', async () => {
    const partner = (await call('GET', '/api/v1/partners?limit=1')).json()[0];
    // mặc định tắt: giao hàng không đụng tồn
    const o0 = (await call('POST', '/api/v1/sales/orders', { body: { partnerId: partner.id, lines: [{ productId: sp1, qty: 1, unitPrice: 300000 }] } })).json();
    await call('POST', `/api/v1/sales/orders/${o0.id}/confirm`, { body: { version: o0.version } });
    await call('POST', `/api/v1/sales/orders/${o0.id}/deliveries`, { body: { lines: [{ orderLineId: o0.lines[0].id, qty: 1 }] } });
    await drainOutbox(db, CONSUMERS, { today: TODAY });
    expect(Number((await db.query('SELECT count(*) FROM stock_move WHERE ref_type IS NOT NULL')).rows[0].count)).toBe(0);

    await db.query("UPDATE business_settings SET stock_on_delivery = true, version = version + 1 WHERE tenant_id = (SELECT id FROM tenant WHERE code = 'anphu')");
    const before = await bal(w2.id, sp1); // K2 là kho mặc định
    const o = (await call('POST', '/api/v1/sales/orders', { body: { partnerId: partner.id, lines: [{ productId: sp1, qty: 2, unitPrice: 300000 }, { productId: svc, qty: 1, unitPrice: 500000 }] } })).json();
    await call('POST', `/api/v1/sales/orders/${o.id}/confirm`, { body: { version: o.version } });
    const dl = await call('POST', `/api/v1/sales/orders/${o.id}/deliveries`, { body: { lines: o.lines.map((l: { id: string; qty: number }) => ({ orderLineId: l.id, qty: l.qty })) } });
    expect(dl.statusCode, dl.body).toBe(201);
    const run1 = await drainOutbox(db, CONSUMERS, { today: TODAY });
    expect(run1.failed).toEqual([]);
    const moves = (await call('GET', '/api/v1/stock/moves?kind=issue')).json() as { ref_type: string | null; ref_id: string; warehouse_id: string; id: string }[];
    const mv = moves.find((m) => m.ref_type === 'delivery')!;
    expect(mv.warehouse_id).toBe(w2.id);
    const after = await bal(w2.id, sp1);
    expect(before.qty - after.qty).toBe(2);
    // chạy lại sự kiện không xuất đôi
    await db.query("UPDATE event_outbox SET published_at = NULL WHERE type = 'sales.delivery.posted' AND payload->>'deliveryId' = $1", [mv.ref_id]);
    await db.query('TRUNCATE processed_event');
    await drainOutbox(db, CONSUMERS, { today: TODAY });
    expect(Number((await db.query("SELECT count(*) FROM stock_move WHERE ref_type = 'delivery' AND ref_id = $1", [mv.ref_id])).rows[0].count)).toBe(1);
    expect(await bal(w2.id, sp1)).toEqual(after);
  });
});
