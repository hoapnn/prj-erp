// Ngân hàng (danh sách, sao kê), tỷ giá nhập tay và nhật ký lấy tỷ giá, pháp nhân và chi nhánh
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { type Db } from '../src/db';
import { TODAY, freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let n = 0;
const call = (method: 'GET' | 'POST' | 'PATCH', url: string, { user = 'u-owner', body }: { user?: string; body?: unknown } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `treasury-test-${++n}-xx` } : {}) }, ...(body ? { payload: body as object } : {}) });

beforeAll(async () => {
  ({ db } = await freshDb());
  app = buildApp({ db, today: TODAY });
});
afterAll(async () => {
  await app.close();
  await db.end();
});

describe('ngân hàng', () => {
  let accId = '';
  it('tạo tài khoản, đặt mặc định, ngừng dùng; kế toán trưởng không đủ quyền quản trị', async () => {
    const c = await call('POST', '/api/v1/finance/bank-accounts', { body: { bankCode: 'VCB', bankName: 'Vietcombank', accountNo: '0071000123456', accountName: 'Cty An Phu', glAccountCode: '112', isDefault: true } });
    expect(c.statusCode, c.body).toBe(201);
    accId = c.json().id;
    const list = (await call('GET', '/api/v1/finance/bank-accounts', { user: 'u-view' })).json();
    expect(list).toHaveLength(1);
    expect(list[0].open_lines).toBe(0);
    const p = await call('PATCH', `/api/v1/finance/bank-accounts/${accId}`, { body: { version: 1, accountName: 'Công ty An Phú' } });
    expect(p.statusCode, p.body).toBe(200);
    expect(p.json().version).toBe(2);
    expect((await call('PATCH', `/api/v1/finance/bank-accounts/${accId}`, { body: { version: 1, active: false } })).statusCode).toBe(409);
    expect((await call('PATCH', `/api/v1/finance/bank-accounts/${accId}`, { user: 'u-acct', body: { version: 2, active: false } })).statusCode).toBe(403);
  });
  it('sao kê nhập vào hiện trong danh sách với số dòng và số dòng đã đối soát', async () => {
    const rows = [{ Date: '2026-11-02', Description: 'Thu tien KH', Credit: '1000000', Debit: '', Ref: 'FT001' }, { Date: '2026-11-03', Description: 'Phi', Credit: '', Debit: '11000', Ref: 'FT002' }];
    const imp = await call('POST', '/api/v1/finance/bank-statements', { body: { bankAccountId: accId, periodFrom: '2026-11-01', periodTo: '2026-11-30', openingBalance: 0, closingBalance: 989000, fileSha256: createHash('sha256').update('x').digest('hex'), mapping: { date: 'Date', description: 'Description', credit: 'Credit', debit: 'Debit', ref: 'Ref' }, rows } });
    expect(imp.statusCode, imp.body).toBe(201);
    const list = (await call('GET', `/api/v1/finance/bank-statements?bankAccountId=${accId}`)).json();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ lines: 2, matched: 0 });
    expect((await call('GET', '/api/v1/finance/bank-accounts')).json()[0].open_lines).toBe(2);
    const line = imp.json().lines[0];
    expect((await call('GET', `/api/v1/finance/bank-lines/${line.id}/reconciliations`)).json()).toEqual([]);
  });
});

describe('tỷ giá', () => {
  it('kế toán trưởng nhập tay có lý do; danh sách thấy dòng tay; tiền tệ hạch toán bị từ chối', async () => {
    const body = { currency: 'USD', date: '2026-11-20', kind: 'sell', rate: 25800, reason: 'Theo hợp đồng' };
    const r = await call('POST', '/api/v1/finance/fx-rates', { user: 'u-acct', body });
    expect(r.statusCode, r.body).toBe(201);
    const list = (await call('GET', '/api/v1/finance/fx-rates?currency=USD&from=2026-11-01')).json();
    expect(list.find((x: { source: string }) => x.source === 'manual')).toMatchObject({ rate: 25800, shared: false });
    expect((await call('POST', '/api/v1/finance/fx-rates', { user: 'u-acct', body: { ...body, reason: 'a' } })).statusCode).toBe(400);
    expect((await call('POST', '/api/v1/finance/fx-rates', { user: 'u-acct', body: { ...body, currency: 'VND' } })).statusCode).toBe(400);
    expect((await call('POST', '/api/v1/finance/fx-rates', { user: 'u-view', body })).statusCode).toBe(403);
    expect(Array.isArray((await call('GET', '/api/v1/finance/fx-fetches')).json())).toBe(true);
  });
});

describe('pháp nhân và chi nhánh', () => {
  it('liệt kê, thêm pháp nhân và chi nhánh (MST chi nhánh theo MST pháp nhân), ngừng dùng, không ngừng mặc định', async () => {
    const org = (await call('GET', '/api/v1/finance/org')).json();
    const main = org.legalEntities.find((e: { is_default: boolean }) => e.is_default);
    expect(main).toBeTruthy();
    const le = await call('POST', '/api/v1/finance/legal-entities', { body: { code: 'CT2', name: 'Công ty con', taxCode: '0109876543', address: { province: 'Hà Nội' } } });
    expect(le.statusCode, le.body).toBe(201);
    const br = await call('POST', '/api/v1/finance/branches', { body: { legalEntityId: le.json().id, code: 'HN01', name: 'Chi nhánh Hà Nội', taxCode: '0109876543-001' } });
    expect(br.statusCode, br.body).toBe(201);
    expect((await call('POST', '/api/v1/finance/branches', { body: { legalEntityId: le.json().id, code: 'HN02', name: 'Sai MST', taxCode: '0100000000-002' } })).statusCode).toBeGreaterThanOrEqual(400);
    expect((await call('PATCH', `/api/v1/finance/branches/${br.json().id}`, { body: { active: false } })).json().active).toBe(false);
    expect((await call('PATCH', `/api/v1/finance/legal-entities/${main.id}`, { body: { active: false } })).statusCode).toBe(409);
    expect((await call('PATCH', `/api/v1/finance/legal-entities/${le.json().id}`, { body: { name: 'Công ty con 2' } })).json().name).toBe('Công ty con 2');
    expect((await call('POST', '/api/v1/finance/legal-entities', { user: 'u-acct', body: { code: 'CT3', name: 'x y' } })).statusCode).toBe(403);
  });
});
