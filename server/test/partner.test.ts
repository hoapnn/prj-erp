// 0013: hồ sơ đối tác — liên hệ, địa chỉ, tài khoản ngân hàng, ảnh chụp người mua, đối tác ngừng giao dịch
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { TODAY, freshDb } from './setup';

let db: Db;
let ids: Awaited<ReturnType<typeof freshDb>>['ids'];
let app: ReturnType<typeof buildApp>;
let n = 0;
const call = (method: 'GET' | 'POST' | 'PATCH', url: string, { user = 'u-owner', body }: { user?: string; body?: unknown } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `pt-test-${++n}` } : {}) }, ...(body ? { payload: body as object } : {}) });

beforeAll(async () => {
  ({ db, ids } = await freshDb());
  app = buildApp({ db, today: TODAY });
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('đối tác (0013)', () => {
  let pid: string;
  let v: number;

  it('tạo đối tác, gửi lại cùng mã trả bản cũ; MST trùng bị từ chối; quyền xem/ghi', async () => {
    const a = await call('POST', '/api/v1/partners', { body: { code: 'DT-9', name: 'Công ty ABC', taxCode: '0300588569', roles: ['customer', 'supplier'], phone: '028 3822 0000' } });
    expect(a.statusCode).toBe(201);
    pid = a.json().id;
    v = a.json().version;
    expect((await call('POST', '/api/v1/partners', { body: { code: 'DT-9', name: 'khác' } })).json()).toMatchObject({ id: pid, name: 'Công ty ABC' });
    expect((await call('POST', '/api/v1/partners', { body: { code: 'DT-10', name: 'Trùng MST', taxCode: '0300588569' } })).statusCode).toBe(409);
    expect((await call('POST', '/api/v1/partners', { body: { code: 'DT-11', name: 'X', taxCode: '123' } })).statusCode).toBe(400);
    expect((await call('POST', '/api/v1/partners', { user: 'u-view', body: { code: 'DT-12', name: 'X' } })).statusCode).toBe(403);
    expect((await call('GET', '/api/v1/partners?q=abc', { user: 'u-view' })).json().map((p: { code: string }) => p.code)).toEqual(['DT-9']);
  });

  it('liên hệ: người đầu là chính, đổi người chính chuyển cờ, ngừng liên hệ bỏ cờ chính', async () => {
    const c1 = (await call('POST', `/api/v1/partners/${pid}/contacts`, { body: { name: 'Chị Lan', email: 'lan@abc.vn', title: 'Kế toán trưởng' } })).json();
    expect(c1.is_primary).toBe(true);
    const c2 = (await call('POST', `/api/v1/partners/${pid}/contacts`, { body: { name: 'Anh Tuấn', isPrimary: true } })).json();
    expect(c2.is_primary).toBe(true);
    const p = (await call('GET', `/api/v1/partners/${pid}`)).json();
    expect(p.contacts.filter((c: { is_primary: boolean }) => c.is_primary).map((c: { name: string }) => c.name)).toEqual(['Anh Tuấn']);
    expect((await call('POST', `/api/v1/partners/${pid}/contacts`, { body: { name: 'Sai', email: 'khong-hop-le' } })).statusCode).toBe(400);
    const off = (await call('PATCH', `/api/v1/partners/${pid}/contacts/${c2.id}`, { body: { version: c2.version, active: false } })).json();
    expect(off).toMatchObject({ active: false, is_primary: false });
    expect((await call('PATCH', `/api/v1/partners/${pid}/contacts/${c2.id}`, { body: { version: c2.version, name: 'cũ' } })).statusCode).toBe(409);
  });

  it('địa chỉ: một mặc định mỗi loại; địa chỉ xuất hoá đơn mặc định thành partner.address', async () => {
    const a1 = (await call('POST', `/api/v1/partners/${pid}/addresses`, { body: { kind: 'billing', line: '12 Nguyễn Huệ', district: 'Quận 1', province: 'TP. Hồ Chí Minh' } })).json();
    const a2 = (await call('POST', `/api/v1/partners/${pid}/addresses`, { body: { kind: 'billing', line: '99 Lê Lợi', province: 'Hà Nội', isDefault: true } })).json();
    await call('POST', `/api/v1/partners/${pid}/addresses`, { body: { kind: 'shipping', line: 'Kho Tân Bình', province: 'TP. Hồ Chí Minh' } });
    const p = (await call('GET', `/api/v1/partners/${pid}`)).json();
    expect(p.addresses.filter((a: { kind: string; is_default: boolean }) => a.kind === 'billing' && a.is_default).map((a: { line: string }) => a.line)).toEqual(['99 Lê Lợi']);
    expect(p.addresses.filter((a: { is_default: boolean }) => a.is_default)).toHaveLength(2);
    expect(p.address).toMatchObject({ line: '99 Lê Lợi', province: 'Hà Nội' });
    expect(a1.is_default).toBe(true);
    expect(a2.is_default).toBe(true);
  });

  it('tài khoản ngân hàng: mặc định theo tiền tệ, không trùng', async () => {
    const b = await call('POST', `/api/v1/partners/${pid}/bank-accounts`, { body: { bankName: 'Vietcombank', accountNo: '0071001234567', accountName: 'CONG TY ABC' } });
    expect(b.json()).toMatchObject({ is_default: true, currency: 'VND' });
    expect((await call('POST', `/api/v1/partners/${pid}/bank-accounts`, { body: { bankName: 'Vietcombank', accountNo: '0071001234567' } })).statusCode).toBe(409);
    const usd = await call('POST', `/api/v1/partners/${pid}/bank-accounts`, { body: { bankName: 'Techcombank', accountNo: '19031234567', currency: 'USD' } });
    expect(usd.json().is_default).toBe(true);
  });

  it('hoá đơn phát hành giữ ảnh chụp người mua; sửa hồ sơ sau đó không đổi', async () => {
    const o = (await call('POST', '/api/v1/sales/orders', { body: { partnerId: pid, contactName: 'Chị Lan', lines: [{ name: 'Tư vấn', qty: 1, unitPrice: 1000000, vatCode: '10' }] } })).json();
    await call('POST', `/api/v1/sales/orders/${o.id}/confirm`, { body: { version: 1 } });
    await call('POST', `/api/v1/sales/orders/${o.id}/deliveries`, { body: { lines: [{ orderLineId: o.lines[0].id, qty: 1 }] } });
    const inv = (await call('POST', '/api/v1/finance/invoices', { user: 'u-acct', body: { orderId: o.id } })).json();
    await call('POST', `/api/v1/finance/invoices/${inv.id}/issue`, { user: 'u-acct', body: { version: 1 } });
    const snap = (await db.query('SELECT buyer FROM invoice_party WHERE invoice_id = $1', [inv.id])).rows[0].buyer;
    expect(snap).toMatchObject({ name: 'Công ty ABC', tax_code: '0300588569', address: { line: '99 Lê Lợi' }, contact: { name: 'Chị Lan' } });
    const cur = (await call('GET', `/api/v1/partners/${pid}`)).json();
    const up = await call('PATCH', `/api/v1/partners/${pid}`, { body: { version: cur.version, name: 'Công ty ABC Việt Nam' } });
    expect(up.json()).toMatchObject({ name: 'Công ty ABC Việt Nam', version: cur.version + 1 });
    expect((await db.query('SELECT buyer FROM invoice_party WHERE invoice_id = $1', [inv.id])).rows[0].buyer.name).toBe('Công ty ABC');
    await expect(db.query("UPDATE invoice_party SET buyer = '{}' WHERE invoice_id = $1", [inv.id])).rejects.toMatchObject({ code: 'VV001' });
  });

  it('ngừng giao dịch cần lý do; đối tác ngừng không lên đơn mới; không xoá', async () => {
    const cur = (await call('GET', `/api/v1/partners/${pid}`)).json();
    expect((await call('PATCH', `/api/v1/partners/${pid}`, { body: { version: cur.version, active: false } })).statusCode).toBe(400);
    const off = (await call('PATCH', `/api/v1/partners/${pid}`, { body: { version: cur.version, active: false, stoppedReason: 'Nợ xấu quá hạn 180 ngày' } })).json();
    expect(off).toMatchObject({ active: false, stopped_reason: 'Nợ xấu quá hạn 180 ngày' });
    const r = await call('POST', '/api/v1/sales/orders', { body: { partnerId: pid, lines: [{ name: 'x', qty: 1, unitPrice: 1, vatCode: '10' }] } });
    expect(r.statusCode).toBe(409);
    expect(r.json().details).toMatchObject({ sqlstate: 'VV023' });
    await expect(db.query('DELETE FROM partner WHERE id = $1', [pid])).rejects.toMatchObject({ code: 'VV005' });
    const on = (await call('PATCH', `/api/v1/partners/${pid}`, { body: { version: off.version, active: true } })).json();
    expect(on).toMatchObject({ active: true, stopped_reason: null });
  });

  it('khoá lạc quan ở CSDL: sửa trực tiếp không tăng version bị chặn; nhật ký ghi cột đổi', async () => {
    await expect(db.query("UPDATE partner SET phone = '1' WHERE id = $1", [pid])).rejects.toMatchObject({ code: 'VV006' });
    const log = (await db.query("SELECT meta FROM audit_log WHERE action = 'partner.changed' AND meta->>'id' = $1 ORDER BY id DESC LIMIT 1", [pid])).rows[0];
    expect(log.meta.diff).toHaveProperty('active');
    expect(ids.anphu.id).toBeTruthy();
  });
});
