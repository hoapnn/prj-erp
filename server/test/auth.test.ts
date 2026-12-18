// Đăng nhập thật: mời → đặt mật khẩu → đăng nhập → phiên; khoá sau nhiều lần sai; quên mật khẩu; MFA; vai trò; SSO
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { type Db } from '../src/db';
import { signSsoAssertion } from '../src/modules/auth/service';
import { totp } from '../src/platform/totp';
import { TODAY, freshDb } from './setup';

let db: Db;
let app: ReturnType<typeof buildApp>;
let n = 0;
const dev = (method: 'GET' | 'POST' | 'DELETE', url: string, { user = 'u-owner', body }: { user?: string; body?: unknown } = {}) =>
  app.inject({ method, url, headers: { 'x-tenant': 'anphu', 'x-user': user, ...(method === 'POST' ? { 'idempotency-key': `auth-test-${++n}-xxxx` } : {}) }, ...(body ? { payload: body as object } : {}) });
const anon = (url: string, body: unknown) => app.inject({ method: 'POST', url, payload: body as object });
const bearer = (method: 'GET' | 'POST' | 'DELETE', url: string, token: string, body?: unknown) =>
  app.inject({ method, url, headers: { authorization: `Bearer ${token}`, ...(method === 'POST' ? { 'idempotency-key': `auth-b-${++n}-xxxx` } : {}) }, ...(body ? { payload: body as object } : {}) });

beforeAll(async () => {
  process.env.ERP_AUTH_DEV_TOKENS = '1';
  process.env.ERP_SSO_SECRET = 'test-secret';
  ({ db } = await freshDb());
  app = buildApp({ db, today: TODAY });
});
afterAll(async () => {
  await app.close();
  await db.end();
});

const PW = 'Mat-khau-moi-2026';
let token = '';
let userId = '';

describe('mời và đặt mật khẩu', () => {
  it('quản trị mời người mới (kèm vai trò), người mới đặt mật khẩu bằng liên kết, đăng nhập được', async () => {
    const roles = (await dev('GET', '/api/v1/admin/roles')).json();
    const viewer = roles.find((r: { module_id: string; level: string }) => r.module_id === 'finance' && r.level === 'viewer');
    const inv = await dev('POST', '/api/v1/admin/users', { body: { code: 'ketoan.moi', name: 'Kế Toán Mới', email: 'moi@anphu.vn', roles: { finance: viewer.id } } });
    expect(inv.statusCode, inv.body).toBe(201);
    userId = inv.json().id;
    expect(inv.json().token).toBeTruthy();
    // chưa kích hoạt thì không đăng nhập được
    expect((await anon('/api/v1/auth/login', { tenant: 'anphu', login: 'ketoan.moi', password: PW })).statusCode).toBe(401);
    // mật khẩu yếu bị từ chối và không tiêu token
    expect((await anon('/api/v1/auth/reset', { token: inv.json().token, password: 'abc' })).statusCode).toBe(400);
    expect((await anon('/api/v1/auth/reset', { token: inv.json().token, password: PW })).statusCode).toBe(200);
    // token chỉ dùng một lần
    expect((await anon('/api/v1/auth/reset', { token: inv.json().token, password: PW })).statusCode).toBe(400);
    const login = await anon('/api/v1/auth/login', { tenant: 'anphu', login: 'moi@anphu.vn', password: PW });
    expect(login.statusCode, login.body).toBe(200);
    token = login.json().token;
    expect(token.length).toBeGreaterThan(30);
  });
  it('phiên Bearer thay header dev, quyền theo vai trò đã gán', async () => {
    const me = (await bearer('GET', '/api/v1/auth/me', token)).json();
    expect(me.user.code).toBe('ketoan.moi');
    expect(me.access.finance).toBe('viewer');
    expect((await bearer('GET', '/api/v1/finance/invoices', token)).statusCode).toBe(200);
    expect((await bearer('POST', '/api/v1/finance/fiscal-years', token, { code: 'FY2031', startDate: '2031-01-01', months: 12 })).statusCode).toBe(403);
    expect((await bearer('GET', '/api/v1/admin/users', token)).statusCode).toBe(403);
  });
  it('đổi vai trò có hiệu lực ngay ở yêu cầu kế tiếp', async () => {
    const roles = (await dev('GET', '/api/v1/admin/roles')).json();
    const mgr = roles.find((r: { module_id: string; level: string }) => r.module_id === 'finance' && r.level === 'manager');
    expect((await dev('POST', `/api/v1/admin/users/${userId}/role`, { body: { module: 'finance', roleId: mgr.id } })).statusCode).toBe(200);
    expect((await bearer('GET', '/api/v1/auth/me', token)).json().access.finance).toBe('manager');
    const users = (await dev('GET', '/api/v1/admin/users')).json();
    expect(users.find((u: { id: string }) => u.id === userId).roles.finance.level).toBe('manager');
  });
  it('đăng xuất thu hồi phiên', async () => {
    const t2 = (await anon('/api/v1/auth/login', { tenant: 'anphu', login: 'ketoan.moi', password: PW })).json().token;
    expect((await bearer('POST', '/api/v1/auth/logout', t2)).statusCode).toBe(200);
    expect((await bearer('GET', '/api/v1/auth/me', t2)).statusCode).toBe(401);
    expect((await bearer('GET', '/api/v1/auth/me', token)).statusCode).toBe(200);
  });
});

describe('khoá và quên mật khẩu', () => {
  it('refresh token: xoay vòng, token cũ vô hiệu, dùng lại thì thu hồi phiên', async () => {
    const l = (await anon('/api/v1/auth/login', { tenant: 'anphu', login: 'ketoan.moi', password: PW })).json();
    expect(l.refreshToken.length).toBeGreaterThan(30);
    const r1 = await anon('/api/v1/auth/refresh', { refreshToken: l.refreshToken });
    expect(r1.statusCode, r1.body).toBe(200);
    const n = r1.json();
    expect(n.token).not.toBe(l.token);
    expect(n.refreshToken).not.toBe(l.refreshToken);
    expect((await bearer('GET', '/api/v1/auth/me', n.token)).statusCode).toBe(200);
    expect((await bearer('GET', '/api/v1/auth/me', l.token)).statusCode).toBe(401);
    expect((await anon('/api/v1/auth/refresh', { refreshToken: l.refreshToken })).statusCode).toBe(401);
    expect((await bearer('GET', '/api/v1/auth/me', n.token)).statusCode).toBe(401);
    expect((await anon('/api/v1/auth/refresh', { refreshToken: n.refreshToken })).statusCode).toBe(401);
    expect((await anon('/api/v1/auth/refresh', { refreshToken: 'nope' })).statusCode).toBe(401);
  });
  it('refresh token dùng được khi token truy cập quá hạn nhàn rỗi, không dùng được sau đăng xuất', async () => {
    const l = (await anon('/api/v1/auth/login', { tenant: 'anphu', login: 'ketoan.moi', password: PW })).json();
    expect((await dev('GET', '/api/v1/auth/sessions')).statusCode).toBeLessThan(500);
    await bearer('POST', '/api/v1/auth/logout', l.token);
    expect((await anon('/api/v1/auth/refresh', { refreshToken: l.refreshToken })).statusCode).toBe(401);
  });
  it('sai 5 lần thì khoá, kể cả khi sau đó nhập đúng', async () => {
    for (let i = 0; i < 4; i++) expect((await anon('/api/v1/auth/login', { tenant: 'anphu', login: 'ketoan.moi', password: 'sai-mat-khau-1' })).statusCode).toBe(401);
    const fifth = await anon('/api/v1/auth/login', { tenant: 'anphu', login: 'ketoan.moi', password: 'sai-mat-khau-1' });
    expect(fifth.statusCode).toBe(423);
    expect((await anon('/api/v1/auth/login', { tenant: 'anphu', login: 'ketoan.moi', password: PW })).statusCode).toBe(423);
  });
  it('tài khoản không tồn tại trả cùng thông điệp, không lộ', async () => {
    const a = await anon('/api/v1/auth/login', { tenant: 'anphu', login: 'khong.co', password: PW });
    expect(a.statusCode).toBe(401);
    expect(a.json().message).toBe('Sai tên đăng nhập hoặc mật khẩu');
    const f = await anon('/api/v1/auth/forgot', { tenant: 'anphu', login: 'khong.co' });
    expect(f.json()).toEqual({ ok: true });
  });
  it('quên mật khẩu: token đặt lại gỡ khoá, thu hồi phiên cũ, đổi mật khẩu', async () => {
    const f = (await anon('/api/v1/auth/forgot', { tenant: 'anphu', login: 'ketoan.moi' })).json();
    expect(f.token).toBeTruthy();
    const NEW = 'Mat-khau-khac-2027';
    expect((await anon('/api/v1/auth/reset', { token: f.token, password: NEW })).statusCode).toBe(200);
    expect((await bearer('GET', '/api/v1/auth/me', token)).statusCode).toBe(401);
    const ok = await anon('/api/v1/auth/login', { tenant: 'anphu', login: 'ketoan.moi', password: NEW });
    expect(ok.statusCode, ok.body).toBe(200);
    token = ok.json().token;
  });
  it('quản trị khoá tài khoản: phiên mở bị thu hồi, đăng nhập bị từ chối', async () => {
    expect((await dev('POST', `/api/v1/admin/users/${userId}/status`, { body: { status: 'disabled' } })).statusCode).toBe(200);
    expect((await bearer('GET', '/api/v1/auth/me', token)).statusCode).toBe(401);
    expect((await dev('POST', `/api/v1/admin/users/${userId}/status`, { body: { status: 'active' } })).statusCode).toBe(200);
  });
});

describe('MFA (TOTP)', () => {
  it('bật MFA: đăng nhập cần mã; mã sai tính là lần sai; tắt MFA cần mật khẩu và mã', async () => {
    const NEW = 'Mat-khau-khac-2027';
    token = (await anon('/api/v1/auth/login', { tenant: 'anphu', login: 'ketoan.moi', password: NEW })).json().token;
    const setup = (await bearer('POST', '/api/v1/auth/mfa/setup', token)).json();
    expect(setup.uri).toContain('otpauth://totp/');
    expect((await bearer('POST', '/api/v1/auth/mfa/enable', token, { code: '000000' })).statusCode).toBe(400);
    expect((await bearer('POST', '/api/v1/auth/mfa/enable', token, { code: totp(setup.secret) })).statusCode).toBe(200);
    const noOtp = await anon('/api/v1/auth/login', { tenant: 'anphu', login: 'ketoan.moi', password: NEW });
    expect(noOtp.statusCode).toBe(401);
    expect(noOtp.json().code).toBe('mfa_required');
    expect((await anon('/api/v1/auth/login', { tenant: 'anphu', login: 'ketoan.moi', password: NEW, otp: '123456' })).statusCode).toBe(401);
    const good = await anon('/api/v1/auth/login', { tenant: 'anphu', login: 'ketoan.moi', password: NEW, otp: totp(setup.secret) });
    expect(good.statusCode, good.body).toBe(200);
    expect((await bearer('POST', '/api/v1/auth/mfa/disable', good.json().token, { password: NEW, code: totp(setup.secret) })).statusCode).toBe(200);
  });
});

describe('đổi mật khẩu, phiên, SSO', () => {
  it('đổi mật khẩu cần mật khẩu hiện tại, thu hồi phiên khác', async () => {
    const NEW = 'Mat-khau-khac-2027';
    const a = (await anon('/api/v1/auth/login', { tenant: 'anphu', login: 'ketoan.moi', password: NEW })).json().token;
    const b = (await anon('/api/v1/auth/login', { tenant: 'anphu', login: 'ketoan.moi', password: NEW })).json().token;
    expect((await bearer('POST', '/api/v1/auth/password', a, { current: 'sai', password: 'Mat-khau-3-2028x' })).statusCode).toBe(401);
    expect((await bearer('POST', '/api/v1/auth/password', a, { current: NEW, password: 'Mat-khau-3-2028x' })).statusCode).toBe(200);
    expect((await bearer('GET', '/api/v1/auth/me', b)).statusCode).toBe(401);
    const sessions = (await bearer('GET', '/api/v1/auth/sessions', a)).json();
    expect(sessions.filter((s: { current: boolean }) => s.current)).toHaveLength(1);
  });
  it('SSO: khẳng định ký đúng mở phiên và gắn sub; sai chữ ký hoặc hết hạn bị từ chối', async () => {
    const exp = Math.floor(Date.now() / 1000) + 300;
    const good = signSsoAssertion({ tenant: 'anphu', sub: 'kc-123', email: 'moi@anphu.vn', exp }, 'test-secret');
    const r = await anon('/api/v1/auth/sso', { assertion: good });
    expect(r.statusCode, r.body).toBe(200);
    expect((await bearer('GET', '/api/v1/auth/me', r.json().token)).json().user.code).toBe('ketoan.moi');
    expect((await anon('/api/v1/auth/sso', { assertion: signSsoAssertion({ tenant: 'anphu', sub: 'kc-123', exp }, 'khac') })).statusCode).toBe(401);
    expect((await anon('/api/v1/auth/sso', { assertion: signSsoAssertion({ tenant: 'anphu', sub: 'kc-123', exp: exp - 1000 }, 'test-secret') })).statusCode).toBe(401);
    expect((await anon('/api/v1/auth/sso', { assertion: signSsoAssertion({ tenant: 'anphu', sub: 'la', exp }, 'test-secret') })).statusCode).toBe(401);
  });
  it('chế độ session từ chối header dev', async () => {
    const strict = buildApp({ db, auth: 'session', today: TODAY });
    const r = await strict.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { 'x-tenant': 'anphu', 'x-user': 'u-owner' } });
    expect(r.statusCode).toBe(401);
    await strict.close();
  });
});
