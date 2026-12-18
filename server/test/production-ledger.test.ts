// 0035: lệnh sản xuất hoàn thành ghi vào sổ cái — định khoản, quyền, ghi một lần, đảo, cô lập tenant
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { seedOpsVietnam } from '../src/seed-records';
import { standardCost } from '../../src/modules/production/logic.js';
import { TODAY, freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let n = 0;
const call = (method: 'GET' | 'POST', url: string, user = 'u-acct', tenant = 'anphu') =>
  app.inject({ method, url, headers: { 'x-tenant': tenant, 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `plg-test-${++n}-xxxx` } : {}) } });

beforeAll(async () => {
  const f = await freshDb();
  db = f.db;
  await seedOpsVietnam(db, f.ids.anphu.id, f.ids.anphu.users);
  app = buildApp({ db, today: TODAY });
}, 180_000);
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('lệnh sản xuất → sổ cái', () => {
  it('dữ liệu vận hành của anphu dùng tên tiếng Việt và người của anphu', async () => {
    const item = (await db.query("SELECT data FROM m_production_items WHERE id = 'i-g1'")).rows[0].data;
    expect(item.name).toBe('Cổng IoT G1');
    const wc = (await db.query("SELECT data->>'name' AS name FROM m_production_work_centers ORDER BY id")).rows.map((r) => r.name);
    expect(wc).toContain('Dây chuyền SMT');
    const techs = (await db.query('SELECT id FROM m_service_techs ORDER BY id')).rows.map((r) => r.id);
    expect(techs.every((t: string) => ['u-team', 'u-sales', 'u-acct'].includes(t))).toBe(true);
  });

  it('chưa ghi sổ thì GET trả null; người chỉ xem được đọc, không được ghi', async () => {
    const r = await call('GET', '/api/v1/ops/production/orders/mo1/ledger', 'u-view');
    expect(r.statusCode).toBe(200);
    expect(r.json()).toBeNull();
    expect((await call('POST', '/api/v1/ops/production/orders/mo1/post-ledger', 'u-view')).statusCode).toBe(403);
    expect((await call('POST', '/api/v1/ops/production/orders/mo1/post-ledger', 'u-sales')).statusCode).toBe(403);
  });

  it('lệnh chưa hoàn thành hoặc không tồn tại bị từ chối', async () => {
    expect((await call('POST', '/api/v1/ops/production/orders/mo2/post-ledger')).statusCode).toBe(409);
    expect((await call('POST', '/api/v1/ops/production/orders/khong-co/post-ledger')).statusCode).toBe(404);
  });

  it('ghi sổ MO-0001: Nợ 155 theo giá chuẩn × số đạt, 154 về không, bút toán cân', async () => {
    const r = await call('POST', '/api/v1/ops/production/orders/mo1/post-ledger');
    expect(r.statusCode, r.body).toBe(201);
    const e = r.json();
    expect(e.memo).toContain('MO-0001');
    const debit = e.lines.reduce((s: number, l: { debit: number }) => s + l.debit, 0);
    const credit = e.lines.reduce((s: number, l: { credit: number }) => s + l.credit, 0);
    expect(debit).toBe(credit);
    const net = (acc: string) => e.lines.filter((l: { account: string }) => l.account === acc).reduce((s: number, l: { debit: number; credit: number }) => s + l.debit - l.credit, 0);
    expect(net('154')).toBe(0);
    // thành phẩm vào kho theo giá thành chuẩn của bản ghi trong CSDL
    const ref = Object.fromEntries(await Promise.all(['items', 'boms', 'routings', 'work_centers'].map(async (t) => [t === 'work_centers' ? 'workCenters' : t, (await db.query(`SELECT id, data FROM m_production_${t}`)).rows.map((x) => ({ id: x.id, ...x.data }))])));
    expect(net('155')).toBe(standardCost(ref as never, 'i-pg').total * 98);
    expect(net('152')).toBeLessThan(0);
    expect(net('3388')).toBeLessThan(0);
    // xem lại qua GET, cùng bút toán
    expect((await call('GET', '/api/v1/ops/production/orders/mo1/ledger', 'u-view')).json()).toMatchObject({ number: e.number, reversed: false });
    // sổ cái có bút toán, không lệch
    const bal = (await db.query("SELECT sum(l.debit) - sum(l.credit) AS d FROM journal_line l JOIN journal_entry e ON e.id = l.entry_id WHERE e.source_type = 'production_order'")).rows[0].d;
    expect(Number(bal)).toBe(0);
  });

  it('ghi lần hai bị chặn (409)', async () => {
    expect((await call('POST', '/api/v1/ops/production/orders/mo1/post-ledger')).statusCode).toBe(409);
  });

  it('đảo bút toán: dòng ngược lại, chỉ đảo một lần, sau đó không ghi lại được', async () => {
    const r = await call('POST', '/api/v1/ops/production/orders/mo1/reverse-ledger');
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().reversed).toBe(true);
    const sum = (await db.query("SELECT sum(l.debit) AS d, sum(l.credit) AS c FROM journal_line l JOIN journal_entry e ON e.id = l.entry_id WHERE e.source_type = 'production_order' AND e.kind = 'reversal'")).rows[0];
    const orig = (await db.query("SELECT sum(l.debit) AS d, sum(l.credit) AS c FROM journal_line l JOIN journal_entry e ON e.id = l.entry_id WHERE e.source_type = 'production_order' AND e.kind = 'auto'")).rows[0];
    expect([Number(sum.d), Number(sum.c)]).toEqual([Number(orig.c), Number(orig.d)]);
    expect((await call('POST', '/api/v1/ops/production/orders/mo1/reverse-ledger')).statusCode).toBe(409);
    expect((await call('POST', '/api/v1/ops/production/orders/mo1/post-ledger')).statusCode).toBe(409);
  });

  it('tenant khác không thấy lệnh và bút toán của anphu', async () => {
    // chủ minhlong có quyền kế toán nhưng RLS giấu lệnh của anphu: 404, không phải lỗi quyền
    expect((await call('POST', '/api/v1/ops/production/orders/mo1/post-ledger', 'u-owner', 'minhlong')).statusCode).toBe(404);
    expect((await call('GET', '/api/v1/ops/production/orders/mo1/ledger', 'u-owner', 'minhlong')).json()).toBeNull();
  });
});
