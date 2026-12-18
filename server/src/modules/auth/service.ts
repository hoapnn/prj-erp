// Đăng nhập thật (migration 0021): mật khẩu scrypt, phiên token, khoá sau nhiều lần sai, mời / quên mật khẩu, MFA TOTP, cầu nối SSO.
// Chỉ lưu SHA-256 của token. Gửi thư mời/đặt lại qua sự kiện outbox 'auth.token.issued' (chưa có dịch vụ thư: xem README).
import { createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { z } from 'zod';
import { type Ctx, type Db, type Tx, inTenant } from '../../db';
import { AppError } from '../../errors';
import { audit, emit, need } from '../../platform/core';
import { newSecret, otpauthUri, verifyTotp } from '../../platform/totp';
import { LOCKOUT, PASSWORD_MESSAGES, SESSION, TOKEN_TTL_MINUTES, lockMinutesLeft, passwordProblems } from '../../../../src/platform/auth/policy.js';

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const newToken = () => randomBytes(32).toString('base64url');

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('base64')}$${(await scrypt(pw, salt, 64)).toString('base64')}`;
}
export async function verifyPassword(pw: string, stored: string | null) {
  const [alg, salt, hash] = (stored ?? '').split('$');
  // không có hash (người dùng không tồn tại / chưa đặt): vẫn tốn một lần băm để thời gian trả lời không lộ tài khoản
  if (alg !== 'scrypt' || !salt || !hash) { await scrypt(pw, Buffer.alloc(16), 64); return false; }
  const want = Buffer.from(hash, 'base64');
  const got = await scrypt(pw, Buffer.from(salt, 'base64'), want.length);
  return want.length === got.length && timingSafeEqual(want, got);
}

/** Chạy trong giao dịch với vai trò erp_app nhưng chưa biết tenant (đăng nhập, quên mật khẩu): chỉ gọi các hàm DEFINER */
async function asApp<T>(db: Db, fn: (c: Tx) => Promise<T>): Promise<T> {
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    await c.query('SET LOCAL ROLE erp_app');
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

const GENERIC = 'Sai tên đăng nhập hoặc mật khẩu';

const policy = (pw: string, login: string, name: string) => {
  const p = passwordProblems(pw, { login, name });
  if (p.length) throw new AppError('invalid', PASSWORD_MESSAGES[p[0] as keyof typeof PASSWORD_MESSAGES], { field: 'password', problems: p });
};

export const LoginIn = z.object({ tenant: z.string().min(1), login: z.string().min(1), password: z.string().min(1), otp: z.string().optional() });

const REFRESH_DAYS = 30;

async function openSession(db: Db, tenantId: string, userId: string, method: 'password' | 'sso', ua: string) {
  const token = newToken();
  const refreshToken = newToken();
  await asApp(db, (c) => c.query('SELECT auth_create_session_rt($1, $2, $3, $4, $5, $6, $7, $8, $9)', [tenantId, userId, sha256(token), sha256(refreshToken), method, SESSION.ttlMinutes, SESSION.idleMinutes, REFRESH_DAYS, ua]));
  return { token, expiresAt: new Date(Date.now() + SESSION.ttlMinutes * 60000).toISOString(), refreshToken, refreshExpiresAt: new Date(Date.now() + REFRESH_DAYS * 86400000).toISOString() };
}

/** Đổi refresh token lấy token truy cập mới + refresh token mới (xoay vòng). Dùng lại token cũ thì thu hồi phiên. */
export async function refresh(db: Db, refreshToken: string) {
  if (!refreshToken) throw new AppError('unauthorized', 'Thiếu refresh token');
  const token = newToken();
  const next = newToken();
  const r = await asApp(db, async (c) => (await c.query('SELECT * FROM auth_refresh_session($1, $2, $3, $4)', [sha256(refreshToken), sha256(token), sha256(next), SESSION.ttlMinutes])).rows[0]);
  if (!r) throw new AppError('unauthorized', 'Refresh token không hợp lệ hoặc đã hết hạn, hãy đăng nhập lại');
  return { token, expiresAt: new Date(r.expires_at).toISOString(), refreshToken: next, refreshExpiresAt: new Date(r.refresh_expires_at).toISOString() };
}

export async function login(db: Db, input: z.input<typeof LoginIn>, ua = '') {
  const v = LoginIn.parse(input);
  const u = await asApp(db, async (c) => (await c.query('SELECT * FROM auth_find_user($1, $2)', [v.tenant, v.login])).rows[0]);
  const ok = await verifyPassword(v.password, u?.password_hash ?? null);
  if (!u) throw new AppError('unauthorized', GENERIC);
  const left = lockMinutesLeft(u.locked_until);
  if (left) throw new AppError('locked', `Tài khoản tạm khoá, thử lại sau ${left} phút`, { minutes: left });
  const fail = async (msg: string) => {
    const lu = await asApp(db, async (c) => (await c.query('SELECT auth_record_failure($1, $2, $3, $4) AS lu', [u.tenant_id, u.user_id, LOCKOUT.maxFailures, LOCKOUT.lockMinutes])).rows[0].lu);
    if (lu) throw new AppError('locked', `Sai quá ${LOCKOUT.maxFailures} lần: tài khoản khoá ${LOCKOUT.lockMinutes} phút`, { minutes: LOCKOUT.lockMinutes });
    throw new AppError('unauthorized', msg);
  };
  if (u.status === 'invited') throw new AppError('unauthorized', 'Tài khoản chưa kích hoạt: dùng liên kết mời đã gửi');
  if (!ok) return fail(GENERIC);
  if (u.status !== 'active') throw new AppError('unauthorized', 'Tài khoản đã bị khoá hoặc ngừng dùng');
  if (u.mfa_enabled) {
    if (!v.otp) throw new AppError('mfa_required', 'Nhập mã xác thực 6 số từ ứng dụng Authenticator');
    if (!verifyTotp(u.mfa_secret, v.otp.trim())) return fail('Mã xác thực không đúng');
  }
  const s = await openSession(db, u.tenant_id, u.user_id, 'password', ua);
  return { ...s, user: { id: u.user_id, code: u.code, name: u.name, email: u.email } };
}

/** Tra phiên từ token cho mọi yêu cầu có Authorization: Bearer */
export async function resolveBearer(db: Db, token: string) {
  return asApp(db, async (c) => (await c.query('SELECT * FROM resolve_bearer($1)', [sha256(token)])).rows[0] as { tenant_id: string; user_id: string; session_id: string; access: Ctx['access']; perms: string[]; scopes: Record<string, string> } | undefined);
}

export async function logout(db: Db, ctx: Ctx) {
  await inTenant(db, ctx, (tx) => tx.query('UPDATE auth_session SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL', [ctx.sessionId]));
  return { ok: true };
}

export async function me(tx: Tx, ctx: Ctx) {
  const u = (await tx.query('SELECT id, code, name, email, mfa_enabled, last_login_at, password_changed_at FROM app_user WHERE id = $1', [ctx.userId])).rows[0];
  const s = ctx.sessionId ? (await tx.query('SELECT expires_at, last_seen_at, idle_minutes, method FROM auth_session WHERE id = $1', [ctx.sessionId])).rows[0] : null;
  return { user: u, access: ctx.access, perms: ctx.perms ?? [], session: s };
}

export async function listSessions(tx: Tx, ctx: Ctx) {
  return (await tx.query(
    `SELECT id, method, created_at, last_seen_at, expires_at, user_agent, id = $2 AS current FROM auth_session
      WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now() ORDER BY created_at DESC`, [ctx.userId, ctx.sessionId ?? null])).rows;
}
export async function revokeSession(tx: Tx, ctx: Ctx, id: string) {
  const r = await tx.query('UPDATE auth_session SET revoked_at = now() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL RETURNING id', [id, ctx.userId]);
  if (!r.rowCount) throw new AppError('not_found', 'Phiên không tồn tại');
  return { ok: true };
}

/** Phát token mời / đặt lại và đưa vào outbox để dịch vụ thư gửi; trả token chỉ khi ERP_AUTH_DEV_TOKENS=1 (dev, test) */
async function issueToken(tx: Tx, ctx: Ctx, userId: string, kind: 'invite' | 'reset') {
  await tx.query("UPDATE auth_token SET used_at = now() WHERE user_id = $1 AND kind = $2 AND used_at IS NULL", [userId, kind]);
  const token = newToken();
  await tx.query('INSERT INTO auth_token (tenant_id, user_id, kind, token_hash, expires_at, created_by) VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5), $6)',
    [ctx.tenantId, userId, kind, sha256(token), TOKEN_TTL_MINUTES[kind], ctx.userId]);
  const u = (await tx.query('SELECT email, name FROM app_user WHERE id = $1', [userId])).rows[0];
  await emit(tx, ctx, 'auth.token.issued', { userId, kind, email: u?.email ?? null, name: u?.name ?? null, minutes: TOKEN_TTL_MINUTES[kind] });
  return process.env.ERP_AUTH_DEV_TOKENS === '1' ? token : undefined;
}

export const InviteIn = z.object({ code: z.string().regex(/^[a-z0-9._-]{2,40}$/), name: z.string().trim().min(2), email: z.string().email(), roles: z.record(z.string(), z.string().uuid()).default({}) });
export async function inviteUser(tx: Tx, ctx: Ctx, input: z.input<typeof InviteIn>) {
  need(ctx, 'admin', 'admin');
  const v = InviteIn.parse(input);
  const id = (await tx.query("INSERT INTO app_user (tenant_id, code, name, email, status) VALUES ($1, $2, $3, $4, 'invited') RETURNING id", [ctx.tenantId, v.code, v.name, v.email])).rows[0].id as string;
  for (const [module, roleId] of Object.entries(v.roles)) await tx.query('INSERT INTO user_module_role (tenant_id, user_id, module_id, role_id, granted_by) VALUES ($1, $2, $3, $4, $5)', [ctx.tenantId, id, module, roleId, ctx.userId]);
  const token = await issueToken(tx, ctx, id, 'invite');
  await audit(tx, ctx, 'admin', 'user.invited', v.code, { email: v.email });
  return { id, code: v.code, status: 'invited', ...(token ? { token } : {}) };
}
export async function resendInvite(tx: Tx, ctx: Ctx, userId: string) {
  need(ctx, 'admin', 'admin');
  const u = (await tx.query('SELECT status FROM app_user WHERE id = $1', [userId])).rows[0];
  if (!u) throw new AppError('not_found', 'Người dùng không tồn tại');
  if (u.status !== 'invited') throw new AppError('state', 'Người dùng đã kích hoạt');
  const token = await issueToken(tx, ctx, userId, 'invite');
  return { ok: true, ...(token ? { token } : {}) };
}

export async function listUsers(tx: Tx, ctx: Ctx) {
  need(ctx, 'admin', 'admin');
  return (await tx.query(
    `SELECT u.id, u.code, u.name, u.email, u.status, u.mfa_enabled, u.last_login_at, u.locked_until,
            coalesce((SELECT jsonb_object_agg(m.module_id, jsonb_build_object('roleId', r.id, 'role', r.name, 'level', r.level)) FROM user_module_role m JOIN role r ON r.id = m.role_id WHERE m.user_id = u.id), '{}') AS roles
       FROM app_user u ORDER BY u.name`)).rows;
}
export async function listRoles(tx: Tx, ctx: Ctx) {
  need(ctx, 'admin', 'admin');
  return (await tx.query('SELECT id, module_id, code, name, level, scope FROM role WHERE active ORDER BY module_id, level, name')).rows;
}
export const RoleIn = z.object({ module: z.string(), roleId: z.string().uuid().nullable() });
/** Gán (hoặc gỡ khi roleId null) vai trò theo module; trigger DB kiểm vai trò cùng module, đang dùng */
export async function setUserRole(tx: Tx, ctx: Ctx, userId: string, input: z.input<typeof RoleIn>) {
  need(ctx, 'admin', 'admin');
  const v = RoleIn.parse(input);
  if (userId === ctx.userId && v.module === 'admin') throw new AppError('state', 'Không tự đổi vai trò quản trị của chính mình');
  if (v.roleId === null) await tx.query('DELETE FROM user_module_role WHERE user_id = $1 AND module_id = $2', [userId, v.module]);
  else await tx.query(
    `INSERT INTO user_module_role (tenant_id, user_id, module_id, role_id, granted_by) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (tenant_id, user_id, module_id) DO UPDATE SET role_id = EXCLUDED.role_id, granted_by = EXCLUDED.granted_by, granted_at = now()`, [ctx.tenantId, userId, v.module, v.roleId, ctx.userId]);
  // quyền đổi thì phiên đang mở phải đăng nhập lại để lấy quyền mới? Không: quyền tra lại ở mỗi yêu cầu (resolve_bearer), có hiệu lực ngay.
  await audit(tx, ctx, 'admin', 'user.role_set', userId, v);
  return { ok: true };
}
export async function setUserStatus(tx: Tx, ctx: Ctx, userId: string, status: 'active' | 'disabled') {
  need(ctx, 'admin', 'admin');
  if (userId === ctx.userId) throw new AppError('state', 'Không tự khoá chính mình');
  const r = await tx.query("UPDATE app_user SET status = $2, locked_until = NULL, failed_logins = 0 WHERE id = $1 AND status IN ('active', 'locked', 'disabled') RETURNING id", [userId, status]);
  if (!r.rowCount) throw new AppError('not_found', 'Người dùng không tồn tại hoặc chưa kích hoạt');
  if (status === 'disabled') await tx.query('UPDATE auth_session SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
  await audit(tx, ctx, 'admin', `user.${status}`, userId);
  return { ok: true };
}

export const ForgotIn = z.object({ tenant: z.string().min(1), login: z.string().min(1) });
/** Luôn trả cùng một câu trả lời dù tài khoản có tồn tại hay không (không lộ tài khoản) */
export async function forgotPassword(db: Db, input: z.input<typeof ForgotIn>) {
  const v = ForgotIn.parse(input);
  const u = await asApp(db, async (c) => (await c.query('SELECT * FROM auth_find_user($1, $2)', [v.tenant, v.login])).rows[0]);
  let token: string | undefined;
  if (u && ['active', 'locked'].includes(u.status)) {
    token = await inTenant(db, { tenantId: u.tenant_id, userId: u.user_id }, (tx) => issueToken(tx, { tenantId: u.tenant_id, userId: u.user_id } as Ctx, u.user_id, 'reset'));
  }
  return { ok: true, ...(token ? { token } : {}) };
}

export const ResetIn = z.object({ token: z.string().min(20), password: z.string().min(1) });
/** Đặt mật khẩu bằng token mời hoặc đặt lại (một lần). Mọi phiên cũ bị thu hồi. */
export async function resetPassword(db: Db, input: z.input<typeof ResetIn>) {
  const v = ResetIn.parse(input);
  const h = sha256(v.token);
  // chính sách không biết tên người dùng ở bước này (token chưa dùng); đổi mật khẩu trong tài khoản thì kiểm cả tên
  policy(v.password, '', '');
  const hash = await hashPassword(v.password);
  const r = await asApp(db, async (c) => (await c.query('SELECT * FROM auth_consume_token($1, $2)', [h, hash])).rows[0]);
  if (!r) throw new AppError('invalid', 'Liên kết không hợp lệ, đã dùng hoặc hết hạn');
  return { ok: true, kind: r.kind as string };
}

export const ChangePwIn = z.object({ current: z.string().min(1), password: z.string().min(1) });
export async function changePassword(tx: Tx, ctx: Ctx, input: z.input<typeof ChangePwIn>) {
  const v = ChangePwIn.parse(input);
  const u = (await tx.query('SELECT code, name, email, password_hash FROM app_user WHERE id = $1', [ctx.userId])).rows[0];
  if (!(await verifyPassword(v.current, u.password_hash))) throw new AppError('unauthorized', 'Mật khẩu hiện tại không đúng');
  policy(v.password, u.email || u.code, u.name);
  await tx.query('UPDATE app_user SET password_hash = $2, password_changed_at = now() WHERE id = $1', [ctx.userId, await hashPassword(v.password)]);
  // thu hồi các phiên khác, giữ phiên đang dùng
  await tx.query('UPDATE auth_session SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL AND id IS DISTINCT FROM $2', [ctx.userId, ctx.sessionId ?? null]);
  await audit(tx, ctx, 'admin', 'password.changed', ctx.userId);
  return { ok: true };
}

// ───────── MFA (TOTP) ─────────
export async function mfaSetup(tx: Tx, ctx: Ctx) {
  const u = (await tx.query('SELECT code, email, mfa_enabled FROM app_user WHERE id = $1', [ctx.userId])).rows[0];
  if (u.mfa_enabled) throw new AppError('state', 'MFA đã bật');
  const secret = newSecret();
  await tx.query('UPDATE app_user SET mfa_secret = $2 WHERE id = $1', [ctx.userId, secret]);
  return { secret, uri: otpauthUri(secret, u.email || u.code) };
}
export async function mfaEnable(tx: Tx, ctx: Ctx, code: string) {
  const u = (await tx.query('SELECT mfa_secret, mfa_enabled FROM app_user WHERE id = $1', [ctx.userId])).rows[0];
  if (u.mfa_enabled) throw new AppError('state', 'MFA đã bật');
  if (!u.mfa_secret) throw new AppError('state', 'Chưa tạo khoá MFA');
  if (!verifyTotp(u.mfa_secret, String(code).trim())) throw new AppError('invalid', 'Mã xác thực không đúng', { field: 'code' });
  await tx.query('UPDATE app_user SET mfa_enabled = true WHERE id = $1', [ctx.userId]);
  await audit(tx, ctx, 'admin', 'mfa.enabled', ctx.userId);
  return { ok: true };
}
export async function mfaDisable(tx: Tx, ctx: Ctx, password: string, code: string) {
  const u = (await tx.query('SELECT password_hash, mfa_secret, mfa_enabled FROM app_user WHERE id = $1', [ctx.userId])).rows[0];
  if (!u.mfa_enabled) throw new AppError('state', 'MFA chưa bật');
  if (!(await verifyPassword(password, u.password_hash)) || !verifyTotp(u.mfa_secret, String(code).trim())) throw new AppError('unauthorized', 'Mật khẩu hoặc mã xác thực không đúng');
  await tx.query('UPDATE app_user SET mfa_enabled = false, mfa_secret = NULL WHERE id = $1', [ctx.userId]);
  await audit(tx, ctx, 'admin', 'mfa.disabled', ctx.userId);
  return { ok: true };
}
/** Quản trị gỡ MFA của người mất điện thoại */
export async function mfaReset(tx: Tx, ctx: Ctx, userId: string) {
  need(ctx, 'admin', 'admin');
  await tx.query('UPDATE app_user SET mfa_enabled = false, mfa_secret = NULL WHERE id = $1', [userId]);
  await audit(tx, ctx, 'admin', 'mfa.reset', userId);
  return { ok: true };
}

// ───────── SSO (cầu nối) ─────────
// Chưa nói chuyện trực tiếp với IdP: một IdP / Keycloak đứng trước (hoặc dịch vụ chuyển tiếp OIDC) xác thực xong rồi gọi cầu nối này
// với khẳng định ký HMAC-SHA256 bằng ERP_SSO_SECRET: base64url(JSON{tenant,sub,email,exp}) + '.' + hex(HMAC). Không đặt ERP_SSO_SECRET = SSO tắt.
export function signSsoAssertion(payload: { tenant: string; sub: string; email?: string; exp: number }, secret: string) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${createHmac('sha256', secret).update(body).digest('hex')}`;
}
export async function ssoCallback(db: Db, assertion: string, ua = '') {
  const secret = process.env.ERP_SSO_SECRET;
  if (!secret) throw new AppError('unauthorized', 'SSO chưa được bật');
  const [body, sig] = String(assertion).split('.');
  const want = createHmac('sha256', secret).update(body ?? '').digest('hex');
  if (!body || !sig || sig.length !== want.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(want))) throw new AppError('unauthorized', 'Khẳng định SSO không hợp lệ');
  const p = JSON.parse(Buffer.from(body, 'base64url').toString()) as { tenant: string; sub: string; email?: string; exp: number };
  if (!(p.exp * 1000 > Date.now())) throw new AppError('unauthorized', 'Khẳng định SSO đã hết hạn');
  const u = await asApp(db, async (c) => (await c.query('SELECT * FROM auth_find_sso_user($1, $2, $3)', [p.tenant, p.sub, p.email ?? null])).rows[0]);
  if (!u) throw new AppError('unauthorized', 'Tài khoản SSO chưa được cấp trong tổ chức này');
  if (u.status !== 'active') throw new AppError('unauthorized', 'Tài khoản đã bị khoá hoặc chưa kích hoạt');
  const s = await openSession(db, u.tenant_id, u.user_id, 'sso', ua);
  return { ...s, tenant: p.tenant };
}
