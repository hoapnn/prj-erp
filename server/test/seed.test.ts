// Dữ liệu demo (npm run seed): tenant vvs khớp dữ liệu mẫu của giao diện; anphu/minhlong có mua bán và sổ cái cân
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/db';
import { seedPartnerDetails, seedProductCatalog, seedStock, seedVietnam, seedVvs } from '../src/seed-demo';
import { TODAY, freshDb } from './setup';

let db: Db;
let ids: Awaited<ReturnType<typeof freshDb>>['ids'];
beforeAll(async () => {
  ({ db, ids } = await freshDb());
  await seedVvs(db);
  await seedVietnam(db, ids, TODAY);
  await seedPartnerDetails(db);
  await seedProductCatalog(db);
  await seedStock(db);
});
afterAll(() => db.end());

describe('dữ liệu demo', () => {
  it('vvs: cùng số chứng từ, số tiền, người phụ trách như src/modules/*/data/seed.js', async () => {
    const q = async (sql: string) => (await db.query(`${sql}`)).rows;
    expect(await q("SELECT o.external_ref, o.number, o.status, o.total::text, u.code FROM sales_order o JOIN tenant t ON t.id = o.tenant_id JOIN app_user u ON u.id = o.owner_id WHERE t.code = 'vvs' ORDER BY o.number")).toEqual([
      { external_ref: 'so1', number: 'DH-2026-0001', status: 'delivered', total: '16400.00', code: 'ava' },
      { external_ref: 'so2', number: 'DH-2026-0002', status: 'delivered', total: '25980.00', code: 'ava' },
      { external_ref: 'so3', number: 'DH-2026-0003', status: 'confirmed', total: '15150.00', code: 'marcus' },
      { external_ref: 'so4', number: 'DH-2026-0004', status: 'draft', total: '12900.00', code: 'marcus' },
    ]);
    expect(await q("SELECT i.external_ref, i.number, i.issue_date, i.due_date, i.total::text, i.paid_amount::text, u.code FROM invoice i JOIN tenant t ON t.id = i.tenant_id JOIN app_user u ON u.id = i.owner_id WHERE t.code = 'vvs' ORDER BY i.number")).toEqual([
      { external_ref: 'inv1', number: 'HD-2026-0001', issue_date: '2026-10-21', due_date: '2026-11-20', total: '16400.00', paid_amount: '16400.00', code: 'ava' },
      { external_ref: 'inv2', number: 'HD-2026-0002', issue_date: '2026-11-07', due_date: '2026-12-07', total: '25980.00', paid_amount: '13000.00', code: 'ava' },
      { external_ref: 'inv3', number: 'HD-2026-0003', issue_date: '2026-10-31', due_date: '2026-11-15', total: '20750.00', paid_amount: '0.00', code: 'lena' },
      { external_ref: 'inv4', number: 'HD-2026-0004', issue_date: '2026-10-10', due_date: '2026-11-09', total: '11300.00', paid_amount: '5000.00', code: 'diego' },
    ]);
    expect((await q("SELECT string_agg(r.number || '=' || r.external_ref, ',' ORDER BY r.number) AS s FROM receipt r JOIN tenant t ON t.id = r.tenant_id WHERE t.code = 'vvs'"))[0].s).toBe('PT-2026-0001=pay1,PT-2026-0002=pay2,PT-2026-0003=pay3');
  });

  it('mọi đối tác có liên hệ chính, địa chỉ xuất hoá đơn và giao hàng mặc định', async () => {
    const r = (await db.query(`SELECT count(*)::int AS n,
        count(*) FILTER (WHERE EXISTS (SELECT 1 FROM partner_contact c WHERE c.partner_id = p.id AND c.is_primary)) AS contacts,
        count(*) FILTER (WHERE EXISTS (SELECT 1 FROM partner_address a WHERE a.partner_id = p.id AND a.kind = 'billing' AND a.is_default)
                          AND EXISTS (SELECT 1 FROM partner_address a WHERE a.partner_id = p.id AND a.kind = 'shipping' AND a.is_default)) AS addresses FROM partner p`)).rows[0];
    expect(r.n).toBeGreaterThan(20);
    expect(Number(r.contacts)).toBe(r.n);
    expect(Number(r.addresses)).toBe(r.n);
  });

  it('mọi tenant: có hoá đơn và phiếu thu, mỗi bút toán cân, chế độ TT99', async () => {
    const r = (await db.query(`SELECT t.code, (SELECT count(*)::int FROM invoice i WHERE i.tenant_id = t.id AND i.status <> 'draft') AS invoices,
        (SELECT count(*)::int FROM receipt x WHERE x.tenant_id = t.id) AS receipts, s.accounting_regime
      FROM tenant t JOIN business_settings s ON s.tenant_id = t.id ORDER BY t.code`)).rows;
    for (const x of r) {
      expect(x.invoices).toBeGreaterThan(3);
      expect(x.receipts).toBeGreaterThan(0);
      expect(x.accounting_regime).toBe('tt99');
    }
    const unbalanced = (await db.query('SELECT entry_id FROM journal_line GROUP BY entry_id HAVING sum(debit) <> sum(credit)')).rows;
    expect(unbalanced).toEqual([]);
  });

  it('mọi hàng có nhóm, mã vạch (hàng vật lý) và giá bậc thang; khách thuộc nhóm', async () => {
    const r = (await db.query(`SELECT count(*)::int AS n, count(category_id)::int AS cats,
        count(*) FILTER (WHERE kind = 'goods' AND barcode IS NULL)::int AS no_barcode FROM product`)).rows[0];
    expect(r.n).toBeGreaterThan(10);
    expect(r.cats).toBe(r.n);
    expect(r.no_barcode).toBe(0);
    const t = (await db.query(`SELECT count(*)::int AS lists, (SELECT count(*) FROM price_list_item)::int AS items,
        (SELECT count(*) FROM partner WHERE 'customer' = ANY(roles) AND group_id IS NULL)::int AS ungrouped FROM price_list`)).rows[0];
    expect(t.lists).toBeGreaterThanOrEqual(2);
    expect(t.items).toBeGreaterThan(r.n * 3);
    expect(t.ungrouped).toBe(0);
  });

  it('mỗi tenant có hai kho (một mặc định), tồn đầu kỳ cho mọi hàng và số dư khớp sổ biến động', async () => {
    const w = (await db.query('SELECT count(*)::int AS n, count(*) FILTER (WHERE is_default)::int AS def, count(DISTINCT tenant_id)::int AS tenants FROM warehouse')).rows[0];
    expect(w.n).toBe(w.tenants * 2);
    expect(w.def).toBe(w.tenants);
    const uncovered = (await db.query(`SELECT count(*)::int AS n FROM product p WHERE p.kind = 'goods' AND NOT EXISTS (SELECT 1 FROM stock_balance b WHERE b.product_id = p.id AND b.qty > 0)`)).rows[0].n;
    expect(uncovered).toBe(0);
    const drift = (await db.query(`SELECT count(*)::int AS n FROM stock_balance b
      WHERE b.qty <> (SELECT sum(qty_delta) FROM stock_ledger l WHERE l.warehouse_id = b.warehouse_id AND l.product_id = b.product_id)
         OR b.value <> (SELECT sum(value_delta) FROM stock_ledger l WHERE l.warehouse_id = b.warehouse_id AND l.product_id = b.product_id)`)).rows[0].n;
    expect(drift).toBe(0);
  });
});
