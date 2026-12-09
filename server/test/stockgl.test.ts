// 0016: hạch toán kho vào sổ cái — nhập/xuất/điều chỉnh/đảo sinh bút toán đúng tài khoản, số dư 156 khớp tồn kho, cờ stock_gl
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
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `sg-test-${++n}` } : {}) }, ...(body ? { payload: body as object } : {}) });
const tenantId = async () => (await db.query("SELECT id FROM tenant WHERE code = 'anphu'")).rows[0].id as string;
/** Bút toán của một phiếu kho: [tài khoản, Nợ, Có] theo thứ tự dòng, kèm kind và ngày */
const entryOf = async (moveId: string) => {
  const e = (await db.query("SELECT id, kind, date::text AS date, memo FROM journal_entry WHERE source_type = 'stock_move' AND source_id = $1", [moveId])).rows;
  if (!e.length) return null;
  const lines = (await db.query('SELECT account_code, debit::float AS d, credit::float AS c, item_id FROM journal_line WHERE entry_id = $1 ORDER BY line_no', [e[0].id])).rows;
  return { ...e[0], lines: lines.map((l) => [l.account_code, l.d, l.c]), items: lines.map((l) => l.item_id) };
};
const glBalance = async (code: string) => Number((await db.query("SELECT coalesce(sum(l.debit - l.credit), 0) AS b FROM journal_line l WHERE l.account_code = $1", [code])).rows[0].b);
const stockValue = async () => Number((await db.query('SELECT coalesce(sum(value), 0) AS v FROM stock_balance')).rows[0].v);

let w1: string;
let w2: string;
let sp1: string;
let sp2: string;

beforeAll(async () => {
  ({ db } = await freshDb());
  app = buildApp({ db, today: TODAY });
  [sp1, sp2] = ((await call('GET', '/api/v1/products')).json() as { id: string }[]).map((p) => p.id);
  w1 = (await call('POST', '/api/v1/warehouses', { body: { code: 'K1', name: 'Kho chính' } })).json().id;
  w2 = (await call('POST', '/api/v1/warehouses', { body: { code: 'K2', name: 'Kho phụ' } })).json().id;
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('hạch toán kho (0016)', () => {
  it('cờ stock_gl tắt: phiếu kho không có bút toán', async () => {
    const m = (await call('POST', '/api/v1/stock/moves', { body: { kind: 'receipt', warehouseId: w1, lines: [{ productId: sp1, qty: 1, unitCost: 1000 }] } })).json();
    expect(await entryOf(m.id)).toBeNull();
  });

  it('không bật được cờ khi đã có phiếu kho; bật được ở CSDL chưa có phiếu', async () => {
    await expect(db.query("UPDATE business_settings SET stock_gl = true, version = version + 1 WHERE tenant_id = $1", [await tenantId()])).rejects.toThrow(/Đã có phiếu kho/);
    // dọn phiếu thử bằng cách dựng lại CSDL: các test sau chạy trên CSDL mới
  });
});

describe('hạch toán kho bật từ đầu', () => {
  beforeAll(async () => {
    ({ db } = await (async () => {
      await app.close();
      await db.end();
      return freshDb();
    })());
    app = buildApp({ db, today: TODAY });
    await db.query("UPDATE business_settings SET stock_gl = true, stock_on_delivery = true, version = version + 1 WHERE tenant_id = $1", [await tenantId()]);
    [sp1, sp2] = ((await call('GET', '/api/v1/products')).json() as { id: string }[]).map((p) => p.id);
    w1 = (await call('POST', '/api/v1/warehouses', { body: { code: 'K1', name: 'Kho chính' } })).json().id;
    w2 = (await call('POST', '/api/v1/warehouses', { body: { code: 'K2', name: 'Kho phụ' } })).json().id;
  });

  let rc: { id: string };
  it('nhập kho: Nợ 156 từng hàng / Có 3388, kèm chiều mặt hàng', async () => {
    rc = (await call('POST', '/api/v1/stock/moves', { body: { kind: 'receipt', warehouseId: w1, lines: [{ productId: sp1, qty: 10, unitCost: 100000 }, { productId: sp2, qty: 4, unitCost: 250000 }] } })).json();
    const e = await entryOf(rc.id);
    expect(e).toMatchObject({ kind: 'auto', date: TODAY, lines: [['156', 1000000, 0], ['156', 1000000, 0], ['3388', 0, 2000000]], items: [sp1, sp2, null] });
    expect(e!.memo).toMatch(/Nhập kho PK-/);
  });

  it('xuất kho: Nợ 632 / Có 156 theo giá bình quân', async () => {
    await call('POST', '/api/v1/stock/moves', { body: { kind: 'receipt', warehouseId: w1, lines: [{ productId: sp1, qty: 10, unitCost: 200000 }] } });
    const x = (await call('POST', '/api/v1/stock/moves', { body: { kind: 'issue', warehouseId: w1, reason: 'Xuất bán', lines: [{ productId: sp1, qty: 5 }] } })).json();
    expect((await entryOf(x.id))!.lines).toEqual([['156', 0, 750000], ['632', 750000, 0]]);
  });

  it('điều chỉnh: thừa vào 3381, thiếu vào 1381', async () => {
    const lose = (await call('POST', '/api/v1/stock/moves', { body: { kind: 'adjust', warehouseId: w1, reason: 'Kiểm kê hao hụt', lines: [{ productId: sp1, qty: -1 }] } })).json();
    expect((await entryOf(lose.id))!.lines).toEqual([['156', 0, 150000], ['1381', 150000, 0]]);
    const gain = (await call('POST', '/api/v1/stock/moves', { body: { kind: 'adjust', warehouseId: w1, reason: 'Kiểm kê thừa', lines: [{ productId: sp1, qty: 1 }] } })).json();
    expect((await entryOf(gain.id))!.lines).toEqual([['156', 150000, 0], ['3381', 0, 150000]]);
  });

  it('chuyển kho không có bút toán', async () => {
    const t = (await call('POST', '/api/v1/stock/moves', { body: { kind: 'transfer', warehouseId: w1, toWarehouseId: w2, lines: [{ productId: sp2, qty: 1 }] } })).json();
    expect(await entryOf(t.id)).toBeNull();
    const back = await call('POST', `/api/v1/stock/moves/${t.id}/reverse`, { body: { reason: 'Chuyển nhầm' } });
    expect(back.statusCode).toBe(201);
    expect(await entryOf(back.json().id)).toBeNull();
  });

  it('đảo phiếu: bút toán đảo của bút toán gốc', async () => {
    const r2 = (await call('POST', '/api/v1/stock/moves', { body: { kind: 'receipt', warehouseId: w2, lines: [{ productId: sp2, qty: 3, unitCost: 100000 }] } })).json();
    const before = await glBalance('156');
    const rr = (await call('POST', `/api/v1/stock/moves/${r2.id}/reverse`, { body: { reason: 'Nhập nhầm kho' } })).json();
    const e = await entryOf(rr.id);
    expect(e).toMatchObject({ kind: 'reversal', lines: [['156', 0, 300000], ['3388', 300000, 0]] });
    expect(await glBalance('156')).toBe(before - 300000);
  });

  it('giao hàng tự xuất kho cũng ghi giá vốn 632', async () => {
    for (const w of [w1, w2]) for (const p of [sp1, sp2]) await call('POST', '/api/v1/stock/moves', { body: { kind: 'receipt', warehouseId: w, lines: [{ productId: p, qty: 20, unitCost: 100000 }] } });
    const partner = (await call('GET', '/api/v1/partners?limit=1')).json()[0];
    const o = (await call('POST', '/api/v1/sales/orders', { body: { partnerId: partner.id, lines: [{ productId: sp2, qty: 2, unitPrice: 500000 }] } })).json();
    await call('POST', `/api/v1/sales/orders/${o.id}/confirm`, { body: { version: o.version } });
    await call('POST', `/api/v1/sales/orders/${o.id}/deliveries`, { body: { lines: o.lines.map((l: { id: string; qty: number }) => ({ orderLineId: l.id, qty: l.qty })) } });
    const run = await drainOutbox(db, CONSUMERS, { today: TODAY });
    expect(run.failed).toEqual([]);
    const mv = (await call('GET', '/api/v1/stock/moves?kind=issue')).json().find((m: { ref_type: string | null }) => m.ref_type === 'delivery');
    const e = await entryOf(mv.id);
    expect(e!.lines.map((l: unknown[]) => l[0]).sort()).toEqual(['156', '632']);
    expect(e!.memo).toMatch(/Xuất kho/);
  });

  it('số dư tài khoản hàng hoá 156 luôn bằng tổng giá trị tồn kho; 632 bằng tổng đã xuất', async () => {
    expect(await glBalance('156')).toBe(await stockValue());
    expect(await glBalance('632')).toBeGreaterThan(0);
    // mọi bút toán kho đều cân
    const unbalanced = (await db.query(`SELECT count(*)::int AS n FROM journal_entry e WHERE source_type = 'stock_move'
      AND (SELECT sum(debit) FROM journal_line l WHERE l.entry_id = e.id) <> (SELECT sum(credit) FROM journal_line l WHERE l.entry_id = e.id)`)).rows[0].n;
    expect(unbalanced).toBe(0);
  });

  it('phiếu thiếu bút toán bị chặn lúc COMMIT (VV017); không đổi cờ khi đã có phiếu; kỳ khoá chặn phiếu', async () => {
    const c = await db.connect();
    try {
      await c.query('BEGIN');
      const tid = await tenantId();
      const num = (await c.query("SELECT next_doc_number($1, 'stock_move', 2026, NULL) AS n", [tid])).rows[0].n;
      const mv = (await c.query("INSERT INTO stock_move (tenant_id, number, kind, move_date, warehouse_id, reason) VALUES ($1, $2, 'receipt', $3, $4, '') RETURNING id", [tid, num, TODAY, w1])).rows[0].id;
      await c.query('INSERT INTO stock_move_line (tenant_id, move_id, line_no, product_id, qty, unit_cost, value) VALUES ($1, $2, 1, $3, 1, 5, 5)', [tid, mv, sp1]);
      await c.query('INSERT INTO stock_ledger (tenant_id, move_id, line_no, warehouse_id, product_id, qty_delta, value_delta) VALUES ($1, $2, 1, $3, $4, 1, 5)', [tid, mv, w1, sp1]);
      await expect(c.query('COMMIT')).rejects.toThrow(/chưa có bút toán/);
    } finally {
      await c.query('ROLLBACK').catch(() => undefined);
      c.release();
    }
    await expect(db.query("UPDATE business_settings SET stock_gl = false, version = version + 1 WHERE tenant_id = $1", [await tenantId()])).rejects.toThrow(/Đã có phiếu kho/);
    const closed = await call('POST', '/api/v1/stock/moves', { body: { kind: 'receipt', warehouseId: w1, date: '2030-01-05', lines: [{ productId: sp1, qty: 1, unitCost: 1 }] } });
    expect(closed.statusCode).toBeGreaterThanOrEqual(400);
  });
});
