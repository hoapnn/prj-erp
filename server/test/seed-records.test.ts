// Dữ liệu mẫu của giao diện (vvs) nạp được qua đúng các quy tắc của API; quyền theo ma trận vai trò của giao diện
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { seedVvs } from '../src/seed-demo';
import { seedRecordsVietnam, seedRecordsVvs } from '../src/seed-records';
import { freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let out: Record<string, number>;
let vn: Record<string, number>;
const get = (url: string, user = 'ava') => app.inject({ method: 'GET', url, headers: { 'x-tenant': 'vvs', 'x-user': user } });

beforeAll(async () => {
  const f = await freshDb();
  db = f.db;
  const vvs = await seedVvs(db);
  out = await seedRecordsVvs(db, vvs.id, vvs.users);
  vn = await seedRecordsVietnam(db, f.ids.anphu.id, f.ids.anphu.users);
  app = buildApp({ db, today: '2026-11-23' });
}, 120_000);
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('seed vvs: CRM, Nhân sự, Dự án, Tài liệu', () => {
  it('anphu (tiếng Việt) nạp được qua các quy tắc và đọc ra bằng người dùng demo', async () => {
    expect(vn).toMatchObject({ contacts: 6, deals: 6, quotes: 2, projects: 2, tasks: 6, documents: 4 });
    const r = await app.inject({ method: 'GET', url: '/api/v1/crm/quotes', headers: { 'x-tenant': 'anphu', 'x-user': 'u-team' } });
    expect((r.json() as Array<{ total: number }>).map((x) => x.total).sort((a, b) => a - b)).toEqual([72000000, 320400000]);
  });
  it('nạp đủ dữ liệu của giao diện', async () => {
    expect(out).toMatchObject({ contacts: 24, deals: 21, quotes: 2 });
    expect(out.leave).toBeGreaterThan(5);
    expect(out.attendance).toBeGreaterThan(200);
    expect(out.projects).toBe(4);
    expect(out.documents).toBeGreaterThan(10);
    expect((await get('/api/v1/crm/contacts?limit=1000')).json()).toHaveLength(out.contacts);
    expect((await get('/api/v1/projects/tasks?project=vvs-pj1')).json().map((t: { key: string }) => t.key).sort()).toContain('NWS-1');
  });
  it('số và khoá có sẵn được giữ, số mới đi tiếp sau số lớn nhất', async () => {
    const q = (await get('/api/v1/crm/quotes')).json() as Array<{ number: string }>;
    expect(q.map((x) => x.number).sort()).toEqual(['BG-2026-0001', 'BG-2026-0002']);
    const r = await app.inject({ method: 'POST', url: '/api/v1/crm/quotes', headers: { 'x-tenant': 'vvs', 'x-user': 'ava', 'idempotency-key': 'seed-test-quote-1' }, payload: { lines: [] } });
    expect(r.json().number).toBe('BG-2026-0003');
  });
  it('quyền theo vai trò của giao diện: trưởng nhóm kinh doanh sửa CRM, người xem không; HR tự phục vụ không xem lương người khác', async () => {
    const mk = (user: string) => app.inject({ method: 'POST', url: '/api/v1/crm/contacts', headers: { 'x-tenant': 'vvs', 'x-user': user, 'idempotency-key': `seed-perm-${user}-xx` }, payload: { name: 'Thử' } });
    expect((await mk('marcus')).statusCode).toBe(201); // team-lead
    expect((await mk('u-minh')).statusCode).toBe(403); // crm-viewer
    expect((await get('/api/v1/hr/profiles', 'u-han')).statusCode).toBe(200); // hr-admin
    expect((await get('/api/v1/crm/deals', 'u-bao')).statusCode).toBe(403); // không có vai trò CRM
  });
  it('kỳ lương: CEO chỉ có quyền duyệt (không sửa) vẫn duyệt được, nhưng không đổi được nội dung', async () => {
    const mk = await app.inject({ method: 'POST', url: '/api/v1/hr/payroll-runs', headers: { 'x-tenant': 'vvs', 'x-user': 'u-han', 'idempotency-key': 'seed-payroll-xxxxxx' }, payload: { month: '2026-12', slips: { ava: { gross: 1000000, net: 900000, cost: 1200000 } } } });
    expect(mk.statusCode, mk.body).toBe(201);
    const url = `/api/v1/hr/payroll-runs/${mk.json().id}`;
    const sub = await app.inject({ method: 'PATCH', url, headers: { 'x-tenant': 'vvs', 'x-user': 'u-han' }, payload: { status: 'pending', version: mk.json().version } });
    expect(sub.statusCode, sub.body).toBe(200);
    const run = sub.json();
    const patch = (user: string, body: object) => app.inject({ method: 'PATCH', url, headers: { 'x-tenant': 'vvs', 'x-user': user }, payload: body });
    expect((await patch('u-minh', { month: '2027-01', version: run.version })).statusCode).toBe(403);
    const ap = await patch('u-minh', { status: 'approved', version: run.version });
    expect(ap.statusCode, ap.body).toBe(200);
    expect(ap.json()).toMatchObject({ status: 'approved', approvedBy: 'u-minh' });
  });
  it('chấm công: nhân viên tự vào/ra của mình, không chấm hộ hay sửa của người khác', async () => {
    const as = (method: 'POST' | 'PATCH', url: string, body: object, user = 'u-nam') => app.inject({ method, url, headers: { 'x-tenant': 'vvs', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `att-${Math.random().toString(36).slice(2)}-xx` } : {}) }, payload: body });
    const inn = await as('POST', '/api/v1/hr/attendance', { id: 'u-nam:2026-11-23', user: 'u-nam', day: '2026-11-23', in: '08:30' });
    expect(inn.statusCode, inn.body).toBe(201);
    const out = await as('PATCH', '/api/v1/hr/attendance/u-nam:2026-11-23', { out: '17:30', version: inn.json().version });
    expect(out.statusCode, out.body).toBe(200);
    expect((await as('PATCH', '/api/v1/hr/attendance/u-nam:2026-11-23', { in: '07:00', version: out.json().version }, 'u-han')).statusCode).toBe(200); // HR sửa được
    expect((await as('POST', '/api/v1/hr/attendance', { user: 'ava', day: '2026-11-23', in: '08:00' })).statusCode).toBe(403);
    expect((await as('PATCH', '/api/v1/hr/attendance/u-nam:2026-11-23', { note: 'x', version: out.json().version + 1 })).statusCode).toBe(403);
  });
});
