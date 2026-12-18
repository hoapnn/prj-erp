// 0028: hợp đồng bán — nháp → hiệu lực → lập hoá đơn định kỳ (mỗi kỳ một lần) → gia hạn / chấm dứt / hết hạn
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { Db } from '../src/db';
import { TODAY, freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let n = 0;
const call = (method: 'GET' | 'POST', url: string, { user = 'u-owner', body }: { user?: string; body?: unknown } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `ctr-test-${++n}-xx` } : {}) }, ...(body ? { payload: body as object } : {}) });
let partner = '';
let c: { id: string; version: number; number: string };
const month = TODAY.slice(0, 7);

beforeAll(async () => {
  ({ db } = await freshDb());
  app = buildApp({ db, today: TODAY });
  partner = (await call('GET', '/api/v1/partners?limit=1')).json()[0].id;
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('hợp đồng bán', () => {
  it('tạo nháp: số HDB-, chu kỳ hợp lệ, đối tác tồn tại; nháp chưa lập hoá đơn', async () => {
    const body = { partnerId: partner, title: 'Thuê bao phần mềm', startDate: `${month}-01`, endDate: `${Number(month.slice(0, 4)) + 1}-${month.slice(5)}-01`, cycle: 'month', lines: [{ name: 'Phí thuê bao', qty: 2, unitPrice: 1500000, vatCode: '10' }] };
    expect((await call('POST', '/api/v1/sales/contracts', { user: 'u-view', body })).statusCode).toBe(403);
    expect((await call('POST', '/api/v1/sales/contracts', { body: { ...body, cycle: 'week' } })).statusCode).toBe(400);
    expect((await call('POST', '/api/v1/sales/contracts', { body: { ...body, endDate: '2020-01-01' } })).statusCode).toBe(400);
    const r = await call('POST', '/api/v1/sales/contracts', { body });
    expect(r.statusCode, r.body).toBe(201);
    c = r.json();
    expect(c.number).toMatch(/^HDB-2026-/);
    expect(c).toMatchObject({ status: 'draft', period_net: 3000000, next_billing: null });
    expect((await call('POST', `/api/v1/sales/contracts/${c.id}/bill`, { body: { version: c.version } })).statusCode).toBe(409);
  });

  it('hiệu lực rồi lập hoá đơn: kỳ đã đến hạn, mỗi kỳ một hoá đơn nháp, không lập trùng', async () => {
    const a = await call('POST', `/api/v1/sales/contracts/${c.id}/activate`, { body: { version: c.version } });
    expect(a.json()).toMatchObject({ status: 'active', next_billing: `${month}-01` });
    const b = await call('POST', `/api/v1/sales/contracts/${c.id}/bill`, { body: { version: a.json().version } });
    expect(b.statusCode, b.body).toBe(201);
    const out = b.json();
    expect(out.invoices).toHaveLength(1);
    expect(out.contract.billed_periods).toBe(1);
    expect(out.contract.billings[0]).toMatchObject({ period_index: 0, invoice_status: 'draft', total: 3300000 });
    expect(String(out.contract.billings[0].period_end).slice(0, 10) >= `${month}-28`).toBe(true);
    const again = await call('POST', `/api/v1/sales/contracts/${c.id}/bill`, { body: { version: out.contract.version } });
    expect(again.json().invoices).toHaveLength(0); // kỳ sau chưa đến hạn
    await expect(db.query('DELETE FROM sales_contract_billing')).rejects.toBeTruthy();
  });

  it('chạy theo lịch: hợp đồng khác đến hạn được lập, hợp đồng vừa lập thì bỏ qua', async () => {
    const lines = [{ name: 'Bảo trì', qty: 1, unitPrice: 1000000 }];
    const q = (await call('POST', '/api/v1/sales/contracts', { body: { partnerId: partner, title: 'Bảo trì quý', startDate: '2026-01-01', cycle: 'quarter', lines } })).json();
    await call('POST', `/api/v1/sales/contracts/${q.id}/activate`, { body: { version: q.version } });
    const r = await call('POST', '/api/v1/sales/contracts/run-due');
    expect(r.statusCode, r.body).toBe(201);
    const j = r.json();
    expect(j.billed.map((x: { contract: string }) => x.contract)).toEqual([q.number]);
    expect(j.billed[0].invoices).toBeGreaterThanOrEqual(3); // quý 1, 2, 3 của năm
    expect((await call('GET', '/api/v1/sales/contracts?status=active')).json()).toHaveLength(2);
  });

  it('gia hạn, chấm dứt có lý do, hết hạn khi cạn kỳ; hợp đồng đã đóng không sửa', async () => {
    const cur = (await call('GET', `/api/v1/sales/contracts/${c.id}`)).json();
    expect((await call('POST', `/api/v1/sales/contracts/${c.id}/renew`, { body: { endDate: '2020-01-01', version: cur.version } })).statusCode).toBe(400);
    const next = `${Number(month.slice(0, 4)) + 2}-01-01`;
    const rn = await call('POST', `/api/v1/sales/contracts/${c.id}/renew`, { body: { endDate: next, version: cur.version } });
    expect(String(rn.json().end_date).slice(0, 10)).toBe(next);
    expect((await call('POST', `/api/v1/sales/contracts/${c.id}/terminate`, { body: { reason: 'x', version: rn.json().version } })).statusCode).toBe(400);
    const t = await call('POST', `/api/v1/sales/contracts/${c.id}/terminate`, { body: { reason: 'Khách chuyển nhà cung cấp', version: rn.json().version } });
    expect(t.json()).toMatchObject({ status: 'terminated', termination_reason: 'Khách chuyển nhà cung cấp', next_billing: null });
    expect((await call('POST', `/api/v1/sales/contracts/${c.id}/bill`, { body: { version: t.json().version } })).statusCode).toBe(409);
    await expect(db.query("UPDATE sales_contract SET title = 'x'")).rejects.toBeTruthy();

    const short = (await call('POST', '/api/v1/sales/contracts', { body: { partnerId: partner, title: 'Ngắn hạn', startDate: '2026-09-01', endDate: '2026-10-31', cycle: 'month', lines: [{ name: 'Phí', qty: 1, unitPrice: 100000 }] } })).json();
    const act = (await call('POST', `/api/v1/sales/contracts/${short.id}/activate`, { body: { version: short.version } })).json();
    const done = (await call('POST', `/api/v1/sales/contracts/${short.id}/bill`, { body: { version: act.version } })).json();
    expect(done.invoices).toHaveLength(2);
    expect(done.contract.status).toBe('expired');
  });
});
