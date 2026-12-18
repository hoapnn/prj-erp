// 0033: Nhân sự, Dự án, Tài liệu trên API — quy tắc nghiệp vụ, quyền duyệt, bất biến
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let n = 0;
let ids: Record<string, string> = {};
const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, { user = 'u-team', body }: { user?: string; body?: unknown } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': user, ...(method === 'POST' && !url.endsWith('/restore') ? { 'idempotency-key': `rec-test-${++n}-xxxx` } : {}) }, ...(body ? { payload: body as object } : {}) });
const post = async (url: string, body: unknown, user?: string) => { const r = await call('POST', url, { user, body }); expect(r.statusCode, r.body).toBe(201); return r.json(); };
const patch = (url: string, body: unknown, user?: string) => call('PATCH', url, { user, body });

beforeAll(async () => {
  const f = await freshDb();
  db = f.db;
  ids = f.ids.anphu.users;
  app = buildApp({ db, today: '2026-11-23' });
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('Nhân sự', () => {
  it('hồ sơ: id là mã nhân viên, hợp đồng có thời hạn cần ngày kết thúc', async () => {
    expect((await call('POST', '/api/v1/hr/profiles', { body: { id: 'u-team', salary: 20000000, contract: 'fixed' } })).statusCode).toBe(400);
    const p = await post('/api/v1/hr/profiles', { id: 'u-team', salary: 20000000, allowance: 1000000, contract: 'fixed', contractEnd: '2027-06-30', bank: 'ACB' });
    expect(p).toMatchObject({ id: 'u-team', salary: 20000000, bank: 'ACB' });
    expect((await call('POST', '/api/v1/hr/profiles', { user: 'u-guest', body: { id: 'x', salary: 1 } })).statusCode).toBe(403);
    expect((await call('PATCH', '/api/v1/hr/profiles/u-team', { body: { salary: -5, version: 1 } })).statusCode).toBe(400);
  });
  let leave: { id: string; version: number };
  it('nghỉ phép: số ngày tính ở server (bỏ cuối tuần và lễ), nửa ngày, giới hạn theo loại', async () => {
    leave = await post('/api/v1/hr/leave', { user: 'u-team', type: 'annual', from: '2026-12-07', to: '2026-12-11', days: 99, reason: 'Về quê' });
    expect(leave).toMatchObject({ days: 5, status: 'pending', createdAt: '2026-11-23' });
    expect((await post('/api/v1/hr/leave', { user: 'u-team', type: 'annual', from: '2026-12-14', to: '2026-12-14', half: true })).days).toBe(0.5);
    expect((await call('POST', '/api/v1/hr/leave', { body: { user: 'u-team', type: 'wedding', from: '2027-01-04', to: '2027-01-15' } })).statusCode).toBe(400);
    expect((await call('POST', '/api/v1/hr/leave', { body: { user: 'u-team', type: 'annual', from: '2026-12-12', to: '2026-12-13' } })).statusCode).toBe(400); // cuối tuần
    expect((await call('POST', '/api/v1/hr/leave', { body: { user: 'u-team', type: 'sick', from: '2026-12-09', to: '2026-12-09' } })).statusCode).toBe(409); // trùng đơn
  });
  it('duyệt cần quyền hr.leave.approve, không tự duyệt, đơn đã duyệt không đổi ngày', async () => {
    expect((await patch(`/api/v1/hr/leave/${leave.id}`, { status: 'approved', version: leave.version })).statusCode).toBe(403);
    const own = await post('/api/v1/hr/leave', { user: 'u-owner', type: 'annual', from: '2026-12-21', to: '2026-12-22' }, 'u-owner');
    expect((await patch(`/api/v1/hr/leave/${own.id}`, { status: 'approved', version: own.version }, 'u-owner')).statusCode).toBe(403);
    const ok = await patch(`/api/v1/hr/leave/${leave.id}`, { status: 'approved', version: leave.version }, 'u-owner');
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json()).toMatchObject({ status: 'approved', decidedBy: 'u-owner', decidedAt: '2026-11-23' });
    expect((await patch(`/api/v1/hr/leave/${leave.id}`, { to: '2026-12-12', version: ok.json().version })).statusCode).toBe(409);
    expect((await patch(`/api/v1/hr/leave/${leave.id}`, { status: 'pending', version: ok.json().version }, 'u-owner')).statusCode).toBe(409);
    expect((await db.query("SELECT count(*)::int AS n FROM event_outbox WHERE type = 'hr.leave.approved'")).rows[0].n).toBe(1);
  });
  it('chấm công: HH:MM, không ra trước vào, không cho tương lai, mỗi người một dòng mỗi ngày', async () => {
    const a = await post('/api/v1/hr/attendance', { user: 'u-team', day: '2026-11-23', in: '08:50' });
    expect((await patch(`/api/v1/hr/attendance/${a.id}`, { out: '07:00', version: a.version })).statusCode).toBe(400);
    expect((await patch(`/api/v1/hr/attendance/${a.id}`, { out: '17:45', version: a.version })).json()).toMatchObject({ in: '08:50', out: '17:45' });
    expect((await call('POST', '/api/v1/hr/attendance', { body: { user: 'u-team', day: '2026-11-23' } })).statusCode).toBe(409);
    expect((await call('POST', '/api/v1/hr/attendance', { body: { user: 'u-team', day: '2026-11-30' } })).statusCode).toBe(400);
    expect((await call('POST', '/api/v1/hr/attendance', { body: { user: 'u-team', day: '2026-11-22', in: '9h' } })).statusCode).toBe(400);
  });
  it('kỳ lương: tổng tính ở server, gửi → duyệt cần quyền, đã gửi thì khoá phiếu lương', async () => {
    const slips = { a: { gross: 20000000, net: 17000000, cost: 24000000 }, b: { gross: 10000000, net: 9000000, cost: 12000000 } };
    const run = await post('/api/v1/hr/payroll-runs', { month: '2026-11', slips, net: 1 }, 'u-owner');
    expect(run).toMatchObject({ status: 'draft', headcount: 2, gross: 30000000, net: 26000000, cost: 36000000 });
    expect((await call('POST', '/api/v1/hr/payroll-runs', { user: 'u-owner', body: { month: '2026-11', slips: {} } })).statusCode).toBe(409);
    const sub = await patch(`/api/v1/hr/payroll-runs/${run.id}`, { status: 'pending', version: run.version }, 'u-owner');
    expect(sub.statusCode, sub.body).toBe(200);
    expect((await patch(`/api/v1/hr/payroll-runs/${run.id}`, { slips: {}, version: sub.json().version }, 'u-owner')).statusCode).toBe(409);
    expect((await patch(`/api/v1/hr/payroll-runs/${run.id}`, { status: 'approved', version: sub.json().version })).statusCode).toBe(403);
    const ap = await patch(`/api/v1/hr/payroll-runs/${run.id}`, { status: 'approved', version: sub.json().version }, 'u-owner');
    expect(ap.json()).toMatchObject({ status: 'approved', approvedBy: 'u-owner' });
    expect((await patch(`/api/v1/hr/payroll-runs/${run.id}`, { status: 'draft', version: ap.json().version }, 'u-owner')).statusCode).toBe(409);
  });
});

describe('Dự án', () => {
  let p: { id: string; version: number; number: string };
  it('dự án: số DA-, mã viết hoa, không đổi mã, ngày hợp lệ', async () => {
    p = await post('/api/v1/projects/projects', { code: 'nws', name: 'Northwind rollout', status: 'active', start: '2026-10-15', end: '2026-12-18', budget: 18000, manager: 'u-mai' });
    expect(p).toMatchObject({ code: 'NWS', number: 'DA-2026-0001', budget: 18000 });
    expect((await call('POST', '/api/v1/projects/projects', { body: { code: 'X1', name: 'x', start: '2026-12-01', end: '2026-11-01' } })).statusCode).toBe(400);
    expect((await call('POST', '/api/v1/projects/projects', { body: { code: 'NWS', name: 'trùng mã' } })).statusCode).toBe(409);
    expect((await patch(`/api/v1/projects/projects/${p.id}`, { code: 'ABC', version: p.version })).statusCode).toBe(409);
  });
  let t: { id: string; version: number; key: string };
  it('công việc: khoá NWS-1, NWS-2 theo dự án; mốc phải cùng dự án; xong thì ghi ngày', async () => {
    const m = await post('/api/v1/projects/milestones', { project: p.id, name: 'Kick-off', due: '2026-10-30' });
    t = await post('/api/v1/projects/tasks', { project: p.id, title: 'Workshop khởi động', assignee: 'u-mai', estimate: 6, milestone: m.id, key: 'tự đặt' });
    expect(t).toMatchObject({ key: 'NWS-1', status: 'todo', priority: 'medium' });
    expect((await post('/api/v1/projects/tasks', { project: p.id, title: 'Cấu hình SSO' })).key).toBe('NWS-2');
    expect((await post('/api/v1/projects/tasks', { project: p.id, title: 'Nhập lại', key: 'NWS-9' })).key).toBe('NWS-9');
    expect((await post('/api/v1/projects/tasks', { project: p.id, title: 'Sau đó' })).key).toBe('NWS-10');
    expect((await post('/api/v1/projects/tasks', { project: p.id, title: 'Trùng khoá', key: 'NWS-9' })).key).toBe('NWS-11');
    expect((await call('POST', '/api/v1/projects/tasks', { body: { project: 'khong-co', title: 'x' } })).statusCode).toBe(400);
    const other = await post('/api/v1/projects/projects', { code: 'ATL', name: 'Atlas' });
    const m2 = await post('/api/v1/projects/milestones', { project: other.id, name: 'm' });
    expect((await call('POST', '/api/v1/projects/tasks', { body: { project: p.id, title: 'x', milestone: m2.id } })).statusCode).toBe(400);
    const done = await patch(`/api/v1/projects/tasks/${t.id}`, { status: 'done', version: t.version });
    expect(done.json()).toMatchObject({ status: 'done', doneAt: '2026-11-23', key: 'NWS-1' });
    expect((await patch(`/api/v1/projects/tasks/${t.id}`, { status: 'todo', version: done.json().version })).json().doneAt).toBeNull();
    expect((await db.query("SELECT count(*)::int AS n FROM event_outbox WHERE type = 'projects.task.done'")).rows[0].n).toBe(1);
  });
  it('giờ làm → bảng giờ theo dự án → duyệt: kéo theo dòng giờ, không tự duyệt, giờ đã duyệt khoá', async () => {
    const me = 'u-team';
    const e1 = await post('/api/v1/projects/time', { project: p.id, user: me, date: '2026-11-16', hours: 6, note: 'họp' });
    const e2 = await post('/api/v1/projects/time', { project: p.id, user: me, date: '2026-11-17', hours: 2 });
    expect((await call('POST', '/api/v1/projects/time', { body: { project: p.id, user: me, date: '2026-11-17', hours: 25 } })).statusCode).toBe(400);
    expect((await call('POST', '/api/v1/projects/time', { body: { project: p.id, user: 'u-owner', date: '2026-11-17', hours: 1 } })).statusCode).toBe(403);
    expect((await call('POST', '/api/v1/projects/sheets', { body: { user: me, week: '2026-11-17', project: p.id } })).statusCode).toBe(400); // không phải thứ Hai
    const sh = await post('/api/v1/projects/sheets', { user: me, week: '2026-11-16', project: p.id, submittedAt: '2026-11-18' });
    expect(sh.status).toBe('submitted');
    expect((await call('POST', '/api/v1/projects/sheets', { body: { user: me, week: '2026-11-16', project: p.id } })).statusCode).toBe(409);
    for (const e of [e1, e2]) expect((await patch(`/api/v1/projects/time/${e.id}`, { status: 'submitted', sheet: sh.id, version: e.version })).statusCode).toBe(200);
    expect((await patch(`/api/v1/projects/sheets/${sh.id}`, { status: 'approved', version: sh.version })).statusCode).toBe(403);
    const ap = await patch(`/api/v1/projects/sheets/${sh.id}`, { status: 'approved', version: sh.version }, 'u-owner');
    expect(ap.statusCode, ap.body).toBe(200);
    expect(ap.json()).toMatchObject({ decidedBy: 'u-owner' });
    expect((await db.query("SELECT DISTINCT status FROM prj_time WHERE employee = $1", [me])).rows.map((r) => r.status)).toEqual(['approved']);
    const cur = (await call('GET', `/api/v1/projects/time/${e1.id}`)).json();
    expect((await patch(`/api/v1/projects/time/${e1.id}`, { hours: 7, version: cur.version })).statusCode).toBe(409);
    expect((await patch(`/api/v1/projects/time/${e1.id}`, { version: cur.version })).statusCode).toBe(200); // gửi lại y nguyên: không ghi
  });
  it('bảng giờ bị từ chối: dòng giờ về nháp, nộp lại cùng id; quản lý dự án tự duyệt giờ của mình', async () => {
    const e = await post('/api/v1/projects/time', { project: p.id, user: 'u-team', date: '2026-11-09', hours: 3 });
    const sh = await post('/api/v1/projects/sheets', { user: 'u-team', week: '2026-11-09', project: p.id });
    await patch(`/api/v1/projects/time/${e.id}`, { status: 'submitted', sheet: sh.id, version: e.version });
    const rej = await patch(`/api/v1/projects/sheets/${sh.id}`, { status: 'rejected', version: sh.version }, 'u-owner');
    expect(rej.statusCode, rej.body).toBe(200);
    expect((await call('GET', `/api/v1/projects/time/${e.id}`)).json()).toMatchObject({ status: 'draft' });
    expect((await patch(`/api/v1/projects/sheets/${sh.id}`, { status: 'submitted', version: rej.json().version })).statusCode).toBe(200);
    const mp = await post('/api/v1/projects/projects', { code: 'SELF', name: 'Tự quản', manager: 'u-team' });
    const auto = await post('/api/v1/projects/sheets', { user: 'u-team', week: '2026-11-16', project: mp.id, status: 'approved', decidedBy: 'auto' });
    expect(auto).toMatchObject({ status: 'approved', decidedBy: 'auto' });
    expect((await call('POST', '/api/v1/projects/sheets', { body: { user: 'u-team', week: '2026-11-16', project: p.id + 'x', status: 'approved' } })).statusCode).toBe(400);
  });
  it('chi phí cần quyền ngân sách; số tiền dương', async () => {
    expect((await call('POST', '/api/v1/projects/expenses', { user: 'u-owner', body: { project: p.id, date: '2026-11-20', amount: 0 } })).statusCode).toBe(400);
    expect((await post('/api/v1/projects/expenses', { project: p.id, date: '2026-11-20', amount: 1500000, category: 'travel' }, 'u-owner')).amount).toBe(1500000);
    expect((await call('POST', '/api/v1/projects/expenses', { user: 'u-guest', body: { project: p.id, date: '2026-11-20', amount: 5 } })).statusCode).toBe(403);
  });
});

describe('Tài liệu', () => {
  let f: { id: string }; let d: { id: string; version: number; number: string };
  const v = (n: number) => ({ n, file: `hd-v${n}.pdf`, size: 1000 * n, at: '2026-11-23', by: 'u-team' });
  it('thư mục: cha phải tồn tại, không tạo vòng', async () => {
    f = await post('/api/v1/docs/folders', { name: 'Hợp đồng' }, 'u-owner');
    const child = await post('/api/v1/docs/folders', { name: '2026', parent: f.id }, 'u-owner');
    expect((await call('POST', '/api/v1/docs/folders', { user: 'u-owner', body: { name: 'x', parent: 'khong-co' } })).statusCode).toBe(400);
    expect((await patch(`/api/v1/docs/folders/${f.id}`, { parent: child.id, version: 1 }, 'u-owner')).statusCode).toBe(400);
    expect((await call('POST', '/api/v1/docs/folders', { body: { name: 'x' } })).statusCode).toBe(403);
  });
  it('tài liệu: số TL-, docVersion theo số phiên bản, phiên bản chỉ thêm', async () => {
    d = await post('/api/v1/docs/documents', { name: 'Hợp đồng ERP Hưng Thịnh', category: 'contract', folder: f.id, versions: [v(1)], tags: ['erp'] });
    expect(d).toMatchObject({ number: 'TL-2026-0001', status: 'draft', docVersion: 1, owner: 'u-team' });
    expect((await call('POST', '/api/v1/docs/documents', { body: { name: 'x', status: 'approved' } })).statusCode).toBe(403);
    expect((await call('POST', '/api/v1/docs/documents', { user: 'u-owner', body: { name: 'cũ', status: 'approved', number: 'TL-2026-0100' } })).statusCode).toBe(201);
    const d2 = await patch(`/api/v1/docs/documents/${d.id}`, { versions: [v(1), v(2)], version: d.version });
    expect(d2.statusCode, d2.body).toBe(200);
    expect(d2.json().docVersion).toBe(2);
    expect((await patch(`/api/v1/docs/documents/${d.id}`, { versions: [{ ...v(1), file: 'sua.pdf' }, v(2)], version: d2.json().version })).statusCode).toBe(409);
    expect((await patch(`/api/v1/docs/documents/${d.id}`, { versions: [v(2)], version: d2.json().version })).statusCode).toBe(409);
    d = d2.json();
  });
  it('gửi duyệt → duyệt: cần quyền, người sở hữu không tự duyệt, đang duyệt không thêm phiên bản, chia sẻ cần quyền share', async () => {
    const sub = await patch(`/api/v1/docs/documents/${d.id}`, { status: 'in_review', version: d.version });
    expect(sub.statusCode, sub.body).toBe(200);
    expect((await patch(`/api/v1/docs/documents/${d.id}`, { status: 'approved', version: sub.json().version })).statusCode).toBe(403);
    expect((await patch(`/api/v1/docs/documents/${d.id}`, { versions: [v(1), v(2), v(3)], version: sub.json().version })).statusCode).toBe(409);
    const ap = await patch(`/api/v1/docs/documents/${d.id}`, { status: 'approved', version: sub.json().version }, 'u-owner');
    expect(ap.statusCode, ap.body).toBe(200);
    expect(ap.json()).toMatchObject({ status: 'approved', approvedVersion: 2, decidedBy: 'u-owner' });
    expect(ap.json().activity[0]).toMatchObject({ action: 'approved' });
    expect((await call('GET', '/api/v1/docs/documents?status=approved&q=H%E1%BB%A3p')).json()).toHaveLength(1);
    expect((await patch(`/api/v1/docs/documents/${d.id}`, { share: [{ type: 'everyone', level: 'view' }], version: ap.json().version }, 'u-guest')).statusCode).toBe(403);
    expect((await db.query("SELECT type FROM event_outbox WHERE type LIKE 'docs.document.%' ORDER BY id")).rows.map((r) => r.type)).toEqual(['docs.document.in_review', 'docs.document.approved']);
  });
});
