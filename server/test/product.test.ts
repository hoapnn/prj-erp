// 0014: danh mục hàng hoá — nhóm hàng, mã vạch, quy đổi đơn vị, bảng giá theo bậc, chọn giá khi lên đơn, hàng ngừng bán
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { TODAY, freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let n = 0;
const call = (method: 'GET' | 'POST' | 'PATCH', url: string, { user = 'u-owner', body }: { user?: string; body?: unknown } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `pr-test-${++n}` } : {}) }, ...(body ? { payload: body as object } : {}) });

beforeAll(async () => {
  ({ db } = await freshDb());
  app = buildApp({ db, today: TODAY });
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('hàng hoá (0014)', () => {
  let cat: { id: string; version: number };
  let sub: { id: string };
  let prod: { id: string; version: number; unit: string };

  it('nhóm hàng dạng cây; không tạo vòng lặp; mã trùng bị từ chối', async () => {
    cat = (await call('POST', '/api/v1/product-categories', { body: { code: 'TB', name: 'Thiết bị' } })).json();
    sub = (await call('POST', '/api/v1/product-categories', { body: { code: 'TB-MH', name: 'Màn hình', parentId: cat.id } })).json();
    expect((await call('POST', '/api/v1/product-categories', { body: { code: 'TB', name: 'Trùng' } })).statusCode).toBe(409);
    const loop = await call('PATCH', `/api/v1/product-categories/${cat.id}`, { body: { version: cat.version, parentId: sub.id } });
    expect(loop.statusCode).toBeGreaterThanOrEqual(400);
    expect((await call('GET', '/api/v1/product-categories')).json().map((c: { code: string }) => c.code)).toEqual(['TB', 'TB-MH']);
  });

  it('tạo hàng: gửi lại cùng mã trả bản cũ; mã vạch trùng, sai định dạng, nhóm lạ bị từ chối; quyền', async () => {
    const r = await call('POST', '/api/v1/products', { body: { code: 'MH-24', name: 'Màn hình 24 inch', unit: 'cái', unitPrice: 3000000, barcode: '8931234567890', categoryId: sub.id } });
    expect(r.statusCode).toBe(201);
    prod = r.json();
    expect((await call('POST', '/api/v1/products', { body: { code: 'MH-24', name: 'khác' } })).json()).toMatchObject({ id: prod.id, name: 'Màn hình 24 inch' });
    expect((await call('POST', '/api/v1/products', { body: { code: 'MH-25', name: 'Trùng mã vạch', barcode: '8931234567890' } })).statusCode).toBe(409);
    expect((await call('POST', '/api/v1/products', { body: { code: 'MH-26', name: 'Sai', barcode: 'ab' } })).statusCode).toBeGreaterThanOrEqual(400);
    expect((await call('POST', '/api/v1/products', { body: { code: 'MH-27', name: 'Nhóm lạ', categoryId: '00000000-0000-4000-8000-000000000000' } })).statusCode).toBeGreaterThanOrEqual(400);
    expect((await call('POST', '/api/v1/products', { user: 'u-view', body: { code: 'MH-28', name: 'X' } })).statusCode).toBe(403);
    expect((await call('GET', '/api/v1/products?q=8931234567890', { user: 'u-view' })).json().map((p: { code: string }) => p.code)).toEqual(['MH-24']);
    expect((await call('GET', `/api/v1/products?categoryId=${sub.id}`)).json()).toHaveLength(1);
  });

  it('quy đổi đơn vị: trùng đơn vị cơ sở hoặc hệ số ≤ 0 bị từ chối', async () => {
    const u = await call('POST', `/api/v1/products/${prod.id}/uoms`, { body: { unit: 'thùng', factor: 12 } });
    expect(u.statusCode).toBe(201);
    expect((await call('POST', `/api/v1/products/${prod.id}/uoms`, { body: { unit: 'thùng', factor: 6 } })).statusCode).toBe(409);
    expect((await call('POST', `/api/v1/products/${prod.id}/uoms`, { body: { unit: 'Cái', factor: 1 } })).statusCode).toBeGreaterThanOrEqual(400);
    expect((await call('POST', `/api/v1/products/${prod.id}/uoms`, { body: { unit: 'lố', factor: 0 } })).statusCode).toBe(400);
    const p = (await call('GET', `/api/v1/products/${prod.id}`)).json();
    expect(p.uoms.map((x: { unit: string; factor: string | number }) => [x.unit, Number(x.factor)])).toEqual([['thùng', 12]]);
    const up = (await call('PATCH', `/api/v1/products/${prod.id}/uoms/${u.json().id}`, { body: { version: u.json().version, factor: 10 } })).json();
    expect(Number(up.factor)).toBe(10);
  });

  it('bảng giá: một mặc định mỗi tiền tệ, giá theo bậc, chọn giá đối tác > nhóm > mặc định > giá hàng', async () => {
    const partners = (await call('GET', '/api/v1/partners?limit=3')).json() as { id: string; version: number }[];
    const [p1, p2, p3] = partners;
    const def = (await call('POST', '/api/v1/price-lists', { body: { code: 'BG-LE', name: 'Bán lẻ', currency: 'VND', isDefault: true, items: [{ productId: prod.id, unitPrice: 3200000 }] } })).json();
    const dealer = (await call('POST', '/api/v1/price-lists', { body: { code: 'BG-DL', name: 'Đại lý', currency: 'VND', items: [{ productId: prod.id, minQty: 1, unitPrice: 2900000 }, { productId: prod.id, minQty: 10, unitPrice: 2700000 }] } })).json();
    const vip = (await call('POST', '/api/v1/price-lists', { body: { code: 'BG-VIP', name: 'VIP', currency: 'VND', items: [{ productId: prod.id, unitPrice: 2500000 }] } })).json();
    // mặc định thứ hai cùng tiền tệ thay cho mặc định cũ
    const def2 = (await call('POST', '/api/v1/price-lists', { body: { code: 'BG-LE2', name: 'Bán lẻ mới', currency: 'VND', isDefault: true } })).json();
    expect(def2.is_default).toBe(true);
    expect((await call('GET', `/api/v1/price-lists/${def.id}`)).json().is_default).toBe(false);
    await call('PATCH', `/api/v1/price-lists/${def.id}`, { body: { version: (await call('GET', `/api/v1/price-lists/${def.id}`)).json().version, isDefault: true } });
    expect((await call('GET', `/api/v1/price-lists/${def2.id}`)).json().is_default).toBe(false);
    // dòng giá trùng bậc bị từ chối
    expect((await call('POST', `/api/v1/price-lists/${dealer.id}/items`, { body: { productId: prod.id, minQty: 10, unitPrice: 1 } })).statusCode).toBe(409);

    const price = async (partnerId: string | null, qty: number, currency = 'VND') =>
      (await call('GET', `/api/v1/price?productId=${prod.id}&qty=${qty}&currency=${currency}&date=${TODAY}${partnerId ? `&partnerId=${partnerId}` : ''}`)).json();
    expect(await price(p1.id, 1)).toEqual({ unitPrice: 3200000, source: 'default' });

    const grp = (await call('POST', '/api/v1/partner-groups', { body: { code: 'DL', name: 'Đại lý', priceListId: dealer.id } })).json();
    const a2 = (await call('PATCH', `/api/v1/partners/${p2.id}/pricing`, { body: { version: p2.version, groupId: grp.id } })).json();
    expect(a2.group_id).toBe(grp.id);
    expect(await price(p2.id, 1)).toEqual({ unitPrice: 2900000, source: 'group' });
    expect(await price(p2.id, 12)).toEqual({ unitPrice: 2700000, source: 'group' });
    await call('PATCH', `/api/v1/partners/${p2.id}/pricing`, { body: { version: a2.version, priceListId: vip.id } });
    expect(await price(p2.id, 12)).toEqual({ unitPrice: 2500000, source: 'partner' });
    expect(await price(p3.id, 12)).toEqual({ unitPrice: 3200000, source: 'default' });

    // đơn bán không gửi đơn giá lấy giá từ bảng giá của khách
    const o = await call('POST', '/api/v1/sales/orders', { body: { partnerId: p2.id, lines: [{ productId: prod.id, qty: 2 }] } });
    expect(o.statusCode).toBe(201);
    expect(Number(o.json().lines[0].unit_price ?? o.json().lines[0].unitPrice)).toBe(2500000);
    // gửi đơn giá thì giữ đúng giá gửi
    const o2 = await call('POST', '/api/v1/sales/orders', { body: { partnerId: p2.id, lines: [{ productId: prod.id, qty: 2, unitPrice: 123 }] } });
    expect(Number(o2.json().lines[0].unit_price ?? o2.json().lines[0].unitPrice)).toBe(123);
  });

  it('bảng giá hết hạn hoặc ngừng dùng không còn được chọn', async () => {
    const l = (await call('GET', '/api/v1/price-lists')).json().find((x: { code: string }) => x.code === 'BG-LE');
    const off = (await call('PATCH', `/api/v1/price-lists/${l.id}`, { body: { version: l.version, active: false } })).json();
    expect(off).toMatchObject({ active: false, is_default: false });
    const r = (await call('GET', `/api/v1/price?productId=${prod.id}&qty=1&currency=VND&date=${TODAY}`)).json();
    expect(r).toEqual({ unitPrice: 3000000, source: 'product' });
  });

  it('hàng ngừng bán cần lý do, không lên dòng mới; không bán được cũng vậy; dòng cũ giữ nguyên', async () => {
    const partner = (await call('GET', '/api/v1/partners?limit=1')).json()[0];
    const keep = await call('POST', '/api/v1/sales/orders', { body: { partnerId: partner.id, lines: [{ productId: prod.id, qty: 1, unitPrice: 100 }] } });
    expect(keep.statusCode).toBe(201);
    const cur = (await call('GET', `/api/v1/products/${prod.id}`)).json();
    expect((await call('PATCH', `/api/v1/products/${prod.id}`, { body: { version: cur.version, active: false } })).statusCode).toBe(400);
    const stopped = await call('PATCH', `/api/v1/products/${prod.id}`, { body: { version: cur.version, active: false, stoppedReason: 'Nhà sản xuất ngừng bán' } });
    expect(stopped.json()).toMatchObject({ active: false, stopped_reason: 'Nhà sản xuất ngừng bán' });
    const rej = await call('POST', '/api/v1/sales/orders', { body: { partnerId: partner.id, lines: [{ productId: prod.id, qty: 1, unitPrice: 100 }] } });
    expect(rej.statusCode).toBe(409);
    expect((await call('GET', `/api/v1/sales/orders/${keep.json().id}`)).statusCode).toBe(200);
    // bật lại, rồi tắt "bán được"
    const back = (await call('PATCH', `/api/v1/products/${prod.id}`, { body: { version: stopped.json().version, active: true, sellable: false } })).json();
    expect(back).toMatchObject({ active: true, sellable: false, stopped_reason: null });
    expect((await call('POST', '/api/v1/sales/orders', { body: { partnerId: partner.id, lines: [{ productId: prod.id, qty: 1, unitPrice: 100 }] } })).statusCode).toBe(409);
    expect((await call('PATCH', `/api/v1/products/${prod.id}`, { body: { version: 1, name: 'cũ' } })).statusCode).toBe(409);
  });

  it('không xoá, không sửa không tăng version, audit ghi lại thay đổi', async () => {
    await expect(db.query('DELETE FROM product')).rejects.toThrow();
    await expect(db.query("UPDATE product SET name = 'x' WHERE code = 'MH-24'")).rejects.toThrow(/version/);
    await expect(db.query('DELETE FROM price_list_item')).rejects.toThrow();
    expect(Number((await db.query("SELECT count(*) FROM audit_log WHERE action IN ('product.created', 'product.stopped', 'pricelist.created')")).rows[0].count)).toBeGreaterThanOrEqual(5);
  });
});
