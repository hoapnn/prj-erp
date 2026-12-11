// 0032: CRM trên API — bản ghi, quyền, khoá lạc quan, lưu trữ thay xoá, đồng bộ since, quy tắc cơ hội/báo giá
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let n = 0;
const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, { user = 'u-team', body, tenant = 'anphu' }: { user?: string; body?: unknown; tenant?: string } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': tenant, 'x-user': user, ...(method === 'POST' && !url.endsWith('/restore') ? { 'idempotency-key': `crm-test-${++n}-xxxx` } : {}) }, ...(body ? { payload: body as object } : {}) });

beforeAll(async () => {
  ({ db } = await freshDb());
  app = buildApp({ db, today: '2026-11-23' });
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('CRM: liên hệ', () => {
  let c: { id: string; version: number };
  it('tạo (id do client đặt được), mặc định trạng thái lead và ngày liên hệ hôm nay', async () => {
    const r = await call('POST', '/api/v1/crm/contacts', { body: { id: 'c-mobile-1', name: 'Vũ Hoàng Yến', company: 'Bách Hóa Xanh', email: 'yen@bhx.vn', note: 'gặp ở hội chợ' } });
    expect(r.statusCode, r.body).toBe(201);
    c = r.json();
    expect(c).toMatchObject({ id: 'c-mobile-1', status: 'lead', lastContact: '2026-11-23', note: 'gặp ở hội chợ', version: 1 });
  });
  it('thiếu tên, trạng thái lạ, id trùng đều bị từ chối; người chỉ xem không tạo được', async () => {
    expect((await call('POST', '/api/v1/crm/contacts', { body: { company: 'x' } })).statusCode).toBe(400);
    expect((await call('POST', '/api/v1/crm/contacts', { body: { name: 'A', status: 'vip' } })).statusCode).toBe(400);
    expect((await call('POST', '/api/v1/crm/contacts', { body: { id: 'c-mobile-1', name: 'Trùng' } })).statusCode).toBe(409);
    expect((await call('POST', '/api/v1/crm/contacts', { user: 'u-guest', body: { name: 'A' } })).statusCode).toBe(403);
    expect((await call('GET', '/api/v1/crm/contacts', { user: 'u-guest' })).statusCode).toBe(200);
  });
  it('sửa từng phần cần version; sai version 409; trường khác giữ nguyên', async () => {
    expect((await call('PATCH', `/api/v1/crm/contacts/${c.id}`, { body: { status: 'prospect' } })).statusCode).toBe(400);
    expect((await call('PATCH', `/api/v1/crm/contacts/${c.id}`, { body: { status: 'prospect', version: 9 } })).statusCode).toBe(409);
    const r = await call('PATCH', `/api/v1/crm/contacts/${c.id}`, { body: { status: 'prospect', version: 1 } });
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({ status: 'prospect', company: 'Bách Hóa Xanh', note: 'gặp ở hội chợ', version: 2 });
    c = r.json();
  });
  it('tìm kiếm và lọc; lưu trữ thay xoá, since vẫn thấy bản ghi đã lưu trữ', async () => {
    expect((await call('GET', '/api/v1/crm/contacts?q=b%C3%A1ch')).json().map((x: { id: string }) => x.id)).toEqual(['c-mobile-1']);
    expect((await call('GET', '/api/v1/crm/contacts?status=customer')).json()).toEqual([]);
    expect((await call('DELETE', `/api/v1/crm/contacts/${c.id}?version=${c.version}`, { user: 'u-team' })).statusCode).toBe(403);
    const del = await call('DELETE', `/api/v1/crm/contacts/${c.id}?version=${c.version}`, { user: 'u-owner' });
    expect(del.statusCode, del.body).toBe(200);
    expect(del.json().archivedAt).toBeTruthy();
    expect((await call('GET', '/api/v1/crm/contacts')).json()).toEqual([]);
    const since = (await call('GET', '/api/v1/crm/contacts?since=2020-01-01T00:00:00Z')).json();
    expect(since).toHaveLength(1);
    expect(since[0].archivedAt).toBeTruthy();
    const back = await call('POST', `/api/v1/crm/contacts/${c.id}/restore`, { user: 'u-owner', body: { version: del.json().version } });
    expect(back.statusCode, back.body).toBe(200);
    expect(back.json().archivedAt).toBeUndefined();
  });
  it('tạo lại cùng id sau khi lưu trữ: dùng lại dòng, thay nội dung', async () => {
    const x = (await call('POST', '/api/v1/crm/contacts', { body: { id: 'c-again', name: 'Cũ', note: 'ghi chú cũ' } })).json();
    await call('DELETE', `/api/v1/crm/contacts/${x.id}?version=${x.version}`, { user: 'u-owner' });
    const r = await call('POST', '/api/v1/crm/contacts', { body: { id: 'c-again', name: 'Mới' } });
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json()).toMatchObject({ id: 'c-again', name: 'Mới', version: 3 });
    expect(r.json().note).toBeUndefined();
    expect(r.json().archivedAt).toBeUndefined();
  });
  it('cách ly giữa các tổ chức', async () => {
    expect((await call('GET', '/api/v1/crm/contacts', { tenant: 'minhlong' })).json()).toEqual([]);
    expect((await call('GET', '/api/v1/crm/contacts/c-mobile-1', { tenant: 'minhlong' })).statusCode).toBe(404);
  });
  it('Idempotency-Key bắt buộc khi tạo', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/v1/crm/contacts', headers: { 'x-tenant': 'anphu', 'x-user': 'u-team' }, payload: { name: 'A' } });
    expect(r.statusCode).toBe(400);
  });
});

describe('CRM: cơ hội', () => {
  let d: { id: string; version: number };
  it('thắng thì ngày chốt là hôm nay, rời khỏi thắng thì trả ngày dự kiến; phát sự kiện', async () => {
    const r = await call('POST', '/api/v1/crm/deals', { body: { name: 'Hợp đồng bánh', company: 'Rex Hotel', value: 120000000, stage: 'negotiation', close: '2026-12-20', owner: 'u-team' } });
    expect(r.statusCode, r.body).toBe(201);
    d = r.json();
    const won = await call('PATCH', `/api/v1/crm/deals/${d.id}`, { body: { stage: 'won', version: d.version } });
    expect(won.json()).toMatchObject({ stage: 'won', close: '2026-11-23', prevClose: '2026-12-20' });
    const back = await call('PATCH', `/api/v1/crm/deals/${d.id}`, { body: { stage: 'proposal', version: won.json().version } });
    expect(back.json()).toMatchObject({ stage: 'proposal', close: '2026-12-20' });
    expect(back.json().prevClose).toBeUndefined();
    const ev = (await db.query("SELECT type FROM event_outbox WHERE type LIKE 'crm.deal.%' ORDER BY id")).rows.map((x) => x.type);
    expect(ev).toEqual(['crm.deal.won', 'crm.deal.moved']);
  });
  it('giá trị âm và giai đoạn lạ bị từ chối; lọc theo giai đoạn', async () => {
    expect((await call('POST', '/api/v1/crm/deals', { body: { name: 'x', value: -1 } })).statusCode).toBe(400);
    expect((await call('POST', '/api/v1/crm/deals', { body: { name: 'x', stage: 'maybe' } })).statusCode).toBe(400);
    expect((await call('GET', '/api/v1/crm/deals?stage=proposal')).json()).toHaveLength(1);
    expect((await call('GET', '/api/v1/crm/deals?stage=won')).json()).toHaveLength(0);
  });
});

describe('CRM: báo giá', () => {
  let q: { id: string; version: number; number: string };
  const lines = [{ id: 'l1', name: 'Phần mềm ERP', unit: 'gói', qty: 2, price: 36000000, discount: 5, vat: 'exempt' }, { id: 'l2', name: 'Triển khai', unit: 'giờ', qty: 10, price: 650000, discount: 0, vat: '8' }];
  it('cấp số BG-, tính tổng ở server dù client gửi sai', async () => {
    const r = await call('POST', '/api/v1/crm/quotes', { body: { company: 'Rex Hotel', lines, total: 1 } });
    expect(r.statusCode, r.body).toBe(201);
    q = r.json();
    expect(q.number).toMatch(/^BG-2026-0001$/);
    expect(q).toMatchObject({ status: 'draft', currency: 'VND', net: 74900000, vat: 520000, total: 75420000 });
    expect((await call('POST', '/api/v1/crm/quotes', { body: { lines } })).json().number).toBe('BG-2026-0002');
  });
  it('nhập lại báo giá có số sẵn: giữ số, bộ đếm đi tiếp từ số đó, số trùng bị từ chối', async () => {
    const r = await call('POST', '/api/v1/crm/quotes', { body: { number: 'BG-2026-0050', lines } });
    expect(r.json().number).toBe('BG-2026-0050');
    expect((await call('POST', '/api/v1/crm/quotes', { body: { number: 'BG-2026-0050', lines } })).statusCode).toBe(409);
    expect((await call('POST', '/api/v1/crm/quotes', { body: { lines } })).json().number).toBe('BG-2026-0051');
  });
  it('dòng sai bị từ chối; số báo giá không đổi được', async () => {
    expect((await call('POST', '/api/v1/crm/quotes', { body: { status: 'sent', lines: [] } })).statusCode).toBe(400);
    expect((await call('POST', '/api/v1/crm/quotes', { body: { lines: [] } })).statusCode).toBe(201); // nháp còn trống
    expect((await call('POST', '/api/v1/crm/quotes', { body: { status: 'sent', lines: [{ qty: 0, price: 1 }] } })).statusCode).toBe(400);
    const r = await call('PATCH', `/api/v1/crm/quotes/${q.id}`, { body: { number: 'BG-1', notes: 'ghi chú', version: q.version } });
    expect(r.json()).toMatchObject({ number: q.number, notes: 'ghi chú' });
    q = r.json();
  });
  it('đã gửi thì không sửa dòng; chấp nhận phát sự kiện; trạng thái sai bị chặn', async () => {
    const sent = await call('PATCH', `/api/v1/crm/quotes/${q.id}`, { body: { status: 'sent', version: q.version } });
    expect(sent.statusCode, sent.body).toBe(200);
    expect(sent.json().sentAt).toBe('2026-11-23');
    const edit = await call('PATCH', `/api/v1/crm/quotes/${q.id}`, { body: { lines: [{ ...lines[0], qty: 5 }], version: sent.json().version } });
    expect(edit.statusCode).toBe(409);
    const skip = await call('PATCH', `/api/v1/crm/quotes/${q.id}`, { body: { status: 'draft', version: sent.json().version } });
    expect(skip.statusCode).toBe(200);
    const s2 = await call('PATCH', `/api/v1/crm/quotes/${q.id}`, { body: { status: 'sent', version: skip.json().version } });
    const acc = await call('PATCH', `/api/v1/crm/quotes/${q.id}`, { body: { status: 'accepted', version: s2.json().version } });
    expect(acc.json().status).toBe('accepted');
    expect((await call('PATCH', `/api/v1/crm/quotes/${q.id}`, { body: { status: 'draft', version: acc.json().version } })).statusCode).toBe(409);
    expect((await db.query("SELECT count(*)::int AS n FROM event_outbox WHERE type = 'crm.quote.accepted'")).rows[0].n).toBe(1);
  });
});

describe('CRM: công việc', () => {
  it('tạo, đánh dấu xong, lọc theo hạn và trạng thái', async () => {
    const t = (await call('POST', '/api/v1/crm/tasks', { body: { title: 'Gửi bảng giá', due: '2026-11-25', kind: 'email' } })).json();
    expect(t).toMatchObject({ done: false, priority: 'medium', kind: 'email' });
    expect((await call('GET', '/api/v1/crm/tasks?done=false&dueTo=2026-11-30')).json()).toHaveLength(1);
    const d = await call('PATCH', `/api/v1/crm/tasks/${t.id}`, { body: { done: true, version: t.version } });
    expect(d.json().done).toBe(true);
    expect((await call('GET', '/api/v1/crm/tasks?done=false')).json()).toHaveLength(0);
    expect((await call('POST', '/api/v1/crm/tasks', { body: { title: 'x', due: '25/11' } })).statusCode).toBe(400);
  });
});
