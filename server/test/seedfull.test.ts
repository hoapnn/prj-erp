// Dữ liệu demo đầy đủ của 'anphu' (seed-full.ts): mọi module server có dữ liệu, sổ cái cân, đăng nhập được bằng mật khẩu demo
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/db';
import { hashPassword, verifyPassword } from '../src/modules/auth/service';
import { DEMO_PASSWORD, seedPartnerDetails, seedProductCatalog, seedPurchasingAssets, seedStock, seedVietnam } from '../src/seed-demo';
import { seedFull } from '../src/seed-full';
import { TODAY, freshDb } from './setup';

let db: Db;
let summary: Record<string, number> | null;
beforeAll(async () => {
  let ids;
  ({ db, ids } = await freshDb());
  await seedVietnam(db, ids, TODAY);
  await seedPartnerDetails(db);
  await seedProductCatalog(db);
  await seedStock(db);
  await seedPurchasingAssets(db);
  summary = await seedFull(db);
}, 60000);
afterAll(() => db.end());

const n = async (sql: string) => Number((await db.query(sql)).rows[0].n);

describe('seed-full (anphu)', () => {
  it('phủ Mua hàng, trả hàng, hợp đồng, phiếu hỗ trợ, tài sản, ngân hàng, bút toán tay', async () => {
    expect(summary).toMatchObject({ purchasing: 4, contracts: 2, tickets: 4, sales_returns: 1 });
    expect(await n("SELECT count(DISTINCT status) AS n FROM purchase_order")).toBeGreaterThanOrEqual(4);
    expect(await n("SELECT count(*) AS n FROM vendor_bill WHERE status = 'paid'")).toBe(1);
    expect(await n('SELECT count(*) AS n FROM purchase_return')).toBe(1);
    expect(await n("SELECT count(*) AS n FROM sales_return WHERE status = 'credited'")).toBe(1);
    expect(await n("SELECT count(*) AS n FROM service_ticket WHERE status <> 'open'")).toBeGreaterThanOrEqual(2);
    expect(await n('SELECT count(*) AS n FROM reconciliation')).toBeGreaterThanOrEqual(1);
    expect(await n("SELECT count(*) AS n FROM journal_entry WHERE kind = 'manual'")).toBe(1);
    expect(await n('SELECT count(*) AS n FROM department')).toBe(4);
    expect(await n('SELECT count(*) AS n FROM branch')).toBe(3); // trụ sở anphu + Hà Nội, trụ sở minhlong
  });
  it('sổ cái của anphu cân: tổng Nợ = tổng Có', async () => {
    const r = (await db.query("SELECT sum(l.debit)::text d, sum(l.credit)::text c FROM journal_line l JOIN tenant t ON t.id = l.tenant_id WHERE t.code = 'anphu'")).rows[0];
    expect(r.d).toBe(r.c);
  });
  it('mật khẩu demo băm/kiểm được (đăng nhập thật dùng cùng hàm)', async () => {
    expect(await verifyPassword(DEMO_PASSWORD, await hashPassword(DEMO_PASSWORD))).toBe(true);
  });
});
