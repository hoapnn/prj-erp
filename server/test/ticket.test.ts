// 0029: phiếu hỗ trợ — SLA theo ưu tiên, giao việc, bình luận, vòng đời, đóng là kết thúc
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let n = 0;
const call = (method: 'GET' | 'POST', url: string, { user = 'u-owner', body }: { user?: string; body?: unknown } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `tk-test-${++n}-xx` } : {}) }, ...(body ? { payload: body as object } : {}) });
let partner = '';
let t: { id: string; version: number; number: string };

beforeAll(async () => {
  ({ db } = await freshDb());
  app = buildApp({ db, today: '2026-11-23' });
  partner = (await call('GET', '/api/v1/partners?limit=1')).json()[0].id;
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('phiếu hỗ trợ', () => {
  it('mở phiếu: số TK-, hạn theo mức ưu tiên, quyền member, khách phải tồn tại', async () => {
    const body = { partnerId: partner, title: 'Máy chủ không truy cập được', priority: 'urgent' };
    expect((await call('POST', '/api/v1/service/tickets', { user: 'u-view', body })).statusCode).toBe(403);
    expect((await call('POST', '/api/v1/service/tickets', { body: { ...body, title: 'ab' } })).statusCode).toBe(400);
    expect((await call('POST', '/api/v1/service/tickets', { body: { ...body, partnerId: '00000000-0000-4000-8000-000000000000' } })).statusCode).toBe(400);
    const r = await call('POST', '/api/v1/service/tickets', { body });
    expect(r.statusCode, r.body).toBe(201);
    t = r.json();
    expect(t.number).toMatch(/^TK-20\d\d-/);
    const j = r.json();
    expect(j).toMatchObject({ status: 'open', priority: 'urgent', sla: 'ok' });
    expect(new Date(j.due_at).getTime() - new Date(j.opened_at).getTime()).toBe(4 * 3600_000);
  });

  it('phiếu nhập lại từ hộp thư quá hạn SLA được đánh dấu breached; phiếu thấp còn ok', async () => {
    const old = (await call('POST', '/api/v1/service/tickets', { body: { partnerId: partner, title: 'Phiếu cũ từ hộp thư', priority: 'high', openedAt: '2026-01-05T03:00:00.000Z', inboxRef: 'thread-77' } })).json();
    expect(old.sla).toBe('breached');
    const low = (await call('POST', '/api/v1/service/tickets', { body: { partnerId: partner, title: 'Hỏi thông tin hoá đơn', priority: 'low' } })).json();
    expect(low.sla).toBe('ok');
    const list = (await call('GET', '/api/v1/service/tickets?open=true')).json() as { id: string }[];
    expect(list[0].id).toBe(old.id); // sắp theo hạn, quá hạn lên đầu
  });

  it('giao việc, phản hồi khách tính SLA phản hồi, ghi chú nội bộ thì không', async () => {
    const users = (await call('GET', '/api/v1/service/assignees')).json() as { id: string }[];
    const a = await call('POST', `/api/v1/service/tickets/${t.id}/assign`, { body: { assigneeId: users[0].id, version: t.version } });
    expect(a.json().assignee_id).toBe(users[0].id);
    const internal = (await call('POST', `/api/v1/service/tickets/${t.id}/comments`, { body: { body: 'Kiểm tra log trước', internal: true } })).json();
    expect(internal.first_response_at).toBeNull();
    const pub = (await call('POST', `/api/v1/service/tickets/${t.id}/comments`, { body: { body: 'Chúng tôi đang xử lý, báo lại sau 1 giờ' } })).json();
    expect(pub.first_response_at).not.toBeNull();
    expect(pub.comments).toHaveLength(2);
    expect((await call('POST', `/api/v1/service/tickets/${t.id}/comments`, { body: { body: '  ' } })).statusCode).toBe(400);
    await expect(db.query("UPDATE service_ticket_comment SET body = 'x'")).rejects.toBeTruthy();
  });

  it('vòng đời: bắt đầu → xử lý (cần ghi cách xử lý) → đóng; đóng rồi không sửa, không bình luận', async () => {
    let cur = (await call('GET', `/api/v1/service/tickets/${t.id}`)).json();
    cur = (await call('POST', `/api/v1/service/tickets/${t.id}/start`, { body: { version: cur.version } })).json();
    expect(cur.status).toBe('in_progress');
    expect((await call('POST', `/api/v1/service/tickets/${t.id}/resolve`, { body: { resolution: 'x', version: cur.version } })).statusCode).toBe(400);
    expect((await call('POST', `/api/v1/service/tickets/${t.id}/close`, { body: { version: cur.version } })).statusCode).toBe(409); // chưa xử lý xong
    cur = (await call('POST', `/api/v1/service/tickets/${t.id}/resolve`, { body: { resolution: 'Khởi động lại dịch vụ, đã ổn định', version: cur.version } })).json();
    expect(cur).toMatchObject({ status: 'resolved', sla: 'met' });
    const re = (await call('POST', `/api/v1/service/tickets/${t.id}/reopen`, { body: { version: cur.version } })).json();
    expect(re).toMatchObject({ status: 'open', resolved_at: null });
    cur = (await call('POST', `/api/v1/service/tickets/${t.id}/resolve`, { body: { resolution: 'Đã thay ổ đĩa', version: re.version } })).json();
    const closed = (await call('POST', `/api/v1/service/tickets/${t.id}/close`, { body: { version: cur.version } })).json();
    expect(closed.status).toBe('closed');
    expect((await call('POST', `/api/v1/service/tickets/${t.id}/comments`, { body: { body: 'thêm' } })).statusCode).toBe(409);
    expect((await call('POST', `/api/v1/service/tickets/${t.id}/reopen`, { body: { version: closed.version } })).statusCode).toBe(409);
    await expect(db.query("UPDATE service_ticket SET title = 'x' WHERE status = 'closed'")).rejects.toBeTruthy();
    await expect(db.query('DELETE FROM service_ticket')).rejects.toBeTruthy();
  });
});
