// 0020 + màn Kế toán: tài khoản, bút toán thủ công nháp → ghi sổ → đảo, sổ cái, bảng cân đối phát sinh, kỳ kế toán
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { TODAY, freshDb } from './setup';
import { balanceSheet, trialBalance as tb } from '../../src/platform/accounting/statements.js';

let db: Db;
let app: ReturnType<typeof buildApp>;
let n = 0;
const call = (method: 'GET' | 'POST' | 'PATCH', url: string, { user = 'u-owner', body }: { user?: string; body?: unknown } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `accounting-test-${++n}` } : {}) }, ...(body ? { payload: body as object } : {}) });

beforeAll(async () => {
  ({ db } = await freshDb());
  app = buildApp({ db, today: TODAY });
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('hệ thống tài khoản', () => {
  it('liệt kê theo chế độ của tenant kèm ánh xạ hạch toán; người xem đọc được', async () => {
    const r = await call('GET', '/api/v1/finance/accounts', { user: 'u-view' });
    expect(r.statusCode).toBe(200);
    const j = r.json();
    expect(j.chart).toMatch(/^tt/);
    expect(j.accounts.length).toBeGreaterThan(50);
    expect(j.postingMap.receivable).toBe('131');
  });
  it('mở tài khoản chi tiết, đổi tên, ngừng dùng; tài khoản mặc định không ngừng được', async () => {
    const c = await call('POST', '/api/v1/finance/accounts', { body: { parentCode: '6421', code: '64211', name: 'Chi phí văn phòng phẩm' } });
    expect(c.statusCode, c.body).toBe(201);
    expect(c.json()).toMatchObject({ code: '64211', parent_code: '6421', custom: true, active: true });
    expect((await call('PATCH', '/api/v1/finance/accounts/64211', { body: { name: 'Văn phòng phẩm' } })).json().name).toBe('Văn phòng phẩm');
    expect((await call('PATCH', '/api/v1/finance/accounts/64211', { body: { active: false } })).json().active).toBe(false);
    const root = (await call('GET', '/api/v1/finance/accounts')).json().postingMap.receivable;
    expect((await call('PATCH', `/api/v1/finance/accounts/${root}`, { body: { active: false } })).statusCode).toBe(409);
    expect((await call('PATCH', '/api/v1/finance/accounts/64211', { user: 'u-acct', body: { active: true } })).statusCode).toBe(403);
    expect((await call('POST', '/api/v1/finance/accounts', { body: { parentCode: '6421', code: '7001', name: 'sai số hiệu' } })).statusCode).toBe(400);
  });
});

let draft: { id: string; version: number };
let entry: { id: string; number: string; lines?: unknown[] };
describe('bút toán thủ công', () => {
  it('nháp lưu được khi chưa cân, ghi sổ thì phải cân', async () => {
    const d = await call('POST', '/api/v1/finance/journal-drafts', { user: 'u-cashier', body: { date: '2026-11-10', memo: 'Góp vốn', lines: [{ account: '112', debit: 5000000 }, { account: '4112', credit: 4000000 }] } });
    expect(d.statusCode, d.body).toBe(201);
    draft = d.json();
    expect(draft).toMatchObject({ balanced: false, debit: 5000000, credit: 4000000 });
    const bad = await call('POST', `/api/v1/finance/journal-drafts/${draft.id}/post`, { body: { version: draft.version } });
    expect(bad.statusCode).toBe(400);
    const fixed = await call('PATCH', `/api/v1/finance/journal-drafts/${draft.id}`, { user: 'u-cashier', body: { version: 1, lines: [{ account: '112', debit: 5000000 }, { account: '4112', credit: 5000000 }] } });
    expect(fixed.json()).toMatchObject({ balanced: true, version: 2 });
    draft = fixed.json();
  });
  it('thành viên không ghi sổ được, quản lý ghi sổ → bút toán manual', async () => {
    expect((await call('POST', `/api/v1/finance/journal-drafts/${draft.id}/post`, { user: 'u-cashier', body: { version: draft.version } })).statusCode).toBe(403);
    const p = await call('POST', `/api/v1/finance/journal-drafts/${draft.id}/post`, { user: 'u-acct', body: { version: draft.version } });
    expect(p.statusCode, p.body).toBe(200);
    entry = p.json();
    expect(entry).toMatchObject({ kind: 'manual', date: '2026-11-10' });
    expect(entry.lines).toHaveLength(2);
    expect((await call('PATCH', `/api/v1/finance/journal-drafts/${draft.id}`, { body: { version: 3, memo: 'x' } })).statusCode).toBe(409);
  });
  it('tài khoản có tài khoản con hoặc đã ngừng bị từ chối khi ghi sổ', async () => {
    const mk = async (acc: string) => {
      const d = (await call('POST', '/api/v1/finance/journal-drafts', { body: { date: '2026-11-11', lines: [{ account: acc, debit: 10 }, { account: '111', credit: 10 }].map((l) => (l.account === '111' ? { account: (acc === '111' ? '112' : '111'), credit: 10 } : l)) } })).json();
      return call('POST', `/api/v1/finance/journal-drafts/${d.id}/post`, { body: { version: d.version } });
    };
    expect((await mk('64211')).statusCode).toBe(400); // đã ngừng ở test trước (VV018)
    expect((await mk('6421')).statusCode).toBe(400); // có tài khoản con
  });
  it('đảo bút toán: một lần, số đảo liên kết, sổ về 0', async () => {
    const r = await call('POST', `/api/v1/finance/journal/${entry.id}/reverse`, { user: 'u-acct', body: { reason: 'Nhập nhầm' } });
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json()).toMatchObject({ kind: 'reversal', reversal_of: entry.id });
    expect((await call('GET', `/api/v1/finance/journal/${entry.id}`)).json().reversed_by).toBe(r.json().number);
    expect((await call('POST', `/api/v1/finance/journal/${entry.id}/reverse`, { user: 'u-acct', body: { reason: 'lại' } })).statusCode).toBe(409);
  });
  it('bút toán tự động không đảo tay được; nháp bỏ không ghi sổ được', async () => {
    const list = (await call('GET', '/api/v1/finance/journal')).json();
    const auto = list.find((e: { kind: string }) => e.kind === 'auto');
    if (auto) expect((await call('POST', `/api/v1/finance/journal/${auto.id}/reverse`, { user: 'u-acct', body: { reason: 'thử' } })).statusCode).toBe(409);
    const d = (await call('POST', '/api/v1/finance/journal-drafts', { body: { date: '2026-11-12', lines: [] } })).json();
    expect((await call('POST', `/api/v1/finance/journal-drafts/${d.id}/discard`, { body: { version: d.version } })).json().status).toBe('discarded');
  });
});

describe('sổ cái và bảng cân đối phát sinh', () => {
  it('sổ chi tiết có dư đầu, dư lũy kế và dư cuối', async () => {
    await call('POST', '/api/v1/finance/journal-drafts', { body: { date: '2026-11-15', memo: 'Chi phí', lines: [{ account: '642', debit: 100 }, { account: '112', credit: 100 }] } });
    const d = (await call('GET', '/api/v1/finance/journal-drafts')).json().find((x: { memo: string }) => x.memo === 'Chi phí');
    // 642 có tài khoản con (64211 đã ngừng): dùng 64212
    await call('POST', '/api/v1/finance/accounts', { body: { parentCode: '6421', code: '64212', name: 'Chi phí khác QLDN' } });
    await call('PATCH', `/api/v1/finance/journal-drafts/${d.id}`, { body: { version: d.version, lines: [{ account: '64212', debit: 700000 }, { account: '112', credit: 700000 }] } });
    const d2 = (await call('GET', `/api/v1/finance/journal-drafts/${d.id}`)).json();
    expect((await call('POST', `/api/v1/finance/journal-drafts/${d.id}/post`, { user: 'u-acct', body: { version: d2.version } })).statusCode).toBe(200);
    const l = (await call('GET', '/api/v1/finance/ledger?account=112&from=2026-11-12&to=2026-11-30')).json();
    const all = (await call('GET', '/api/v1/finance/ledger?account=112')).json();
    expect(l.close).toBe(all.close);
    expect(l.open + l.debit - l.credit).toBe(l.close);
    expect(l.lines.at(-1).balance).toBe(l.close);
    expect((await call('GET', '/api/v1/finance/ledger')).statusCode).toBe(400);
  });
  it('bảng cân đối phát sinh cân và bảng cân đối kế toán cân', async () => {
    const r = (await call('GET', '/api/v1/finance/trial-balance?from=2026-01-01&to=2026-12-31')).json();
    const t = tb(r.accounts, r.rows, 1);
    expect(t.balanced).toBe(true);
    expect(t.total.debit).toBeGreaterThan(0);
    expect(balanceSheet(r.rows).balanced).toBe(true);
    expect((await call('GET', '/api/v1/finance/trial-balance')).statusCode).toBe(400);
  });
});

describe('kỳ kế toán', () => {
  it('liệt kê năm tài chính kèm kỳ; khoá kỳ bị chặn khi còn nháp bút toán', async () => {
    const ys = (await call('GET', '/api/v1/finance/fiscal-years')).json();
    expect(ys[0].periods.length).toBeGreaterThanOrEqual(1);
    const per = ys.flatMap((y: { periods: { id: string; start_date: string; end_date: string; status: string; version: number }[] }) => y.periods).find((p: { status: string }) => p.status === 'open');
    expect(per).toBeTruthy();
    const dr = (await call('POST', '/api/v1/finance/journal-drafts', { body: { date: per.start_date, lines: [] } })).json();
    const blocked = await call('POST', `/api/v1/finance/periods/${per.id}/close`, { user: 'u-acct', body: { version: per.version } });
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json().message).toMatch(/nháp/);
    await call('POST', `/api/v1/finance/journal-drafts/${dr.id}/discard`, { body: { version: dr.version } });
  });
});
