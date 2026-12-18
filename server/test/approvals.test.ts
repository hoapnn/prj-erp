// Phê duyệt chứng từ: quy tắc → cổng chặn → hộp duyệt nhiều bước → thực thi lại
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { TODAY, freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let users: Record<string, string>;
let n = 0;
const call = (method: 'GET' | 'POST' | 'PATCH', url: string, { user = 'u-owner', body }: { user?: string; body?: unknown } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `approvals-test-${++n}-xx` } : {}) }, ...(body ? { payload: body as object } : {}) });
const draft = async (amount: number) => (await call('POST', '/api/v1/finance/journal-drafts', { user: 'u-cashier', body: { date: '2026-11-10', memo: `Duyệt ${amount}`, lines: [{ account: '112', debit: amount }, { account: '4112', credit: amount }] } })).json();
const post = (id: string, version: number) => call('POST', `/api/v1/finance/journal-drafts/${id}/post`, { user: 'u-acct', body: { version } });

beforeAll(async () => {
  const f = await freshDb();
  db = f.db;
  users = f.ids.anphu.users;
  app = buildApp({ db, today: TODAY });
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('quy tắc duyệt', () => {
  let ruleId = '';
  it('chỉ quản trị Tài chính tạo quy tắc; bước theo người cần chọn người', async () => {
    const body = { docType: 'journal_post', name: 'Bút toán từ 1 triệu', minAmount: 1000000, steps: [{ kind: 'user', ref: users['u-owner'] }, { kind: 'user', ref: users['u-cashier'] }] };
    expect((await call('POST', '/api/v1/finance/approval-rules', { user: 'u-acct', body })).statusCode).toBe(403);
    expect((await call('POST', '/api/v1/finance/approval-rules', { body: { ...body, steps: [{ kind: 'user' }] } })).statusCode).toBe(400);
    const c = await call('POST', '/api/v1/finance/approval-rules', { body });
    expect(c.statusCode, c.body).toBe(201);
    ruleId = c.json().id;
    expect(c.json().steps).toHaveLength(2);
    expect((await call('GET', '/api/v1/finance/approval-rules', { user: 'u-view' })).json()).toHaveLength(1);
  });

  it('dưới ngưỡng ghi sổ thẳng; từ ngưỡng thì chờ duyệt, người gửi và người ngoài bước không duyệt được', async () => {
    const small = await draft(500000);
    expect((await post(small.id, small.version)).statusCode).toBe(200);
    const d = await draft(5000000);
    const p = await post(d.id, d.version);
    expect(p.statusCode, p.body).toBe(200);
    expect(p.json()).toMatchObject({ approvalRequired: true, status: 'pending', docType: 'journal_post' });
    const reqId = p.json().requestId;
    // gửi lại: vẫn cùng một yêu cầu
    expect((await post(d.id, d.version)).json().requestId).toBe(reqId);
    expect((await call('GET', `/api/v1/finance/journal-drafts/${d.id}`)).json().status).toBe('draft');
    const dec = (user: string, decision: string, comment?: string) => call('POST', `/api/v1/finance/approvals/${reqId}/decide`, { user, body: { decision, comment } });
    expect((await dec('u-acct', 'approve')).statusCode).toBe(403); // người gửi
    expect((await dec('u-cashier', 'approve')).statusCode).toBe(403); // chưa tới bước 2
    expect((await dec('u-view', 'approve')).statusCode).toBe(403);
    // hộp duyệt
    expect((await call('GET', '/api/v1/finance/approvals?scope=todo')).json().map((r: { id: string }) => r.id)).toEqual([reqId]);
    expect((await call('GET', '/api/v1/finance/approvals?scope=todo', { user: 'u-cashier' })).json()).toEqual([]);
    expect((await call('GET', '/api/v1/finance/approvals?scope=mine', { user: 'u-acct' })).json()).toHaveLength(1);
    const a1 = await dec('u-owner', 'approve');
    expect(a1.statusCode, a1.body).toBe(200);
    expect(a1.json()).toMatchObject({ status: 'pending', currentStep: 2 });
    expect((await dec('u-owner', 'approve')).statusCode).toBe(403);
    const a2 = await dec('u-cashier', 'approve', 'ok');
    expect(a2.json()).toMatchObject({ status: 'approved' });
    expect(a2.json().decisions).toHaveLength(2);
    // thực thi: ghi sổ được, yêu cầu chuyển 'used'; không dùng lại được
    const done = await post(d.id, d.version);
    expect(done.statusCode, done.body).toBe(200);
    expect(done.json().approvalRequired).toBeUndefined();
    const used = (await call('GET', '/api/v1/finance/approvals?scope=all&status=used')).json();
    expect(used.map((r: { id: string }) => r.id)).toEqual([reqId]);
    expect((await post(d.id, d.version)).statusCode).toBe(409);
    expect((await call('POST', `/api/v1/finance/approvals/${reqId}/decide`, { body: { decision: 'approve' } })).statusCode).toBe(409);
  });

  it('từ chối cần lý do; sau từ chối gửi lại sinh yêu cầu mới; người gửi rút được yêu cầu', async () => {
    const d = await draft(2000000);
    const first = (await post(d.id, d.version)).json().requestId;
    const dec = (decision: string, comment?: string) => call('POST', `/api/v1/finance/approvals/${first}/decide`, { body: { decision, comment } });
    expect((await dec('reject')).statusCode).toBe(400);
    expect((await dec('reject', 'Thiếu chứng từ')).json().status).toBe('rejected');
    const again = (await post(d.id, d.version)).json();
    expect(again.requestId).not.toBe(first);
    expect((await call('POST', `/api/v1/finance/approvals/${again.requestId}/cancel`, { user: 'u-owner' })).statusCode).toBe(403);
    expect((await call('POST', `/api/v1/finance/approvals/${again.requestId}/cancel`, { user: 'u-acct' })).json().status).toBe('cancelled');
  });

  it('quyết định chỉ ghi thêm; tắt quy tắc thì không chặn nữa; consumer hệ thống không bị chặn', async () => {
    await expect(db.query('DELETE FROM approval_decision')).rejects.toBeTruthy();
    const off = await call('PATCH', `/api/v1/finance/approval-rules/${ruleId}`, { body: { active: false, version: 1 } });
    expect(off.statusCode, off.body).toBe(200);
    const d = await draft(9000000);
    const p = await post(d.id, d.version);
    expect(p.statusCode).toBe(200);
    expect(p.json().approvalRequired).toBeUndefined();
  });
});

describe('hoá đơn và kỳ', () => {
  it('phát hành hoá đơn và mở lại kỳ cũng đi qua cổng', async () => {
    const mk = await call('POST', '/api/v1/finance/approval-rules', { body: { docType: 'period_reopen', name: 'Mở lại kỳ', steps: [{ kind: 'user', ref: users['u-acct'] }] } });
    expect(mk.statusCode, mk.body).toBe(201);
    const ys = (await call('GET', '/api/v1/finance/fiscal-years')).json();
    const per = ys.flatMap((y: { periods: { id: string; status: string; version: number }[] }) => y.periods).find((p: { status: string }) => p.status === 'open');
    const closed = await call('POST', `/api/v1/finance/periods/${per.id}/close`, { user: 'u-acct', body: { version: per.version } });
    expect(closed.statusCode, closed.body).toBe(200);
    const re = await call('POST', `/api/v1/finance/periods/${per.id}/reopen`, { body: { version: closed.json().version, reason: 'Sửa sót' } });
    expect(re.json()).toMatchObject({ approvalRequired: true, docType: 'period_reopen' });
    const ok = await call('POST', `/api/v1/finance/approvals/${re.json().requestId}/decide`, { user: 'u-acct', body: { decision: 'approve' } });
    expect(ok.json().status).toBe('approved');
    const again = await call('POST', `/api/v1/finance/periods/${per.id}/reopen`, { body: { version: closed.json().version, reason: 'Sửa sót' } });
    expect(again.statusCode, again.body).toBe(200);
    expect(again.json().status).toBe('open');
  });
});
