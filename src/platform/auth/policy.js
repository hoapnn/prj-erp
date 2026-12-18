// Pure rules of sign-in: password policy, lockout after repeated failures, session lifetimes. Used by the server and
// by the forms (live hints), so both say the same thing.

export const PASSWORD_MIN = 10;
export const LOCKOUT = { maxFailures: 5, lockMinutes: 15 };
export const SESSION = { ttlMinutes: 12 * 60, idleMinutes: 120 };
export const TOKEN_TTL_MINUTES = { invite: 48 * 60, reset: 60 };

const COMMON = ['password', 'matkhau', '12345678', '123456789', '1234567890', 'qwertyuiop', 'abcdefgh', 'iloveyou', 'admin123', 'vanvatso'];

/** Problems with a password as stable codes ([] = acceptable): short, no_letter, no_digit, common, has_login */
export function passwordProblems(pw, { login = '', name = '' } = {}) {
  const p = String(pw ?? '');
  const out = [];
  if (p.length < PASSWORD_MIN) out.push('short');
  if (!/\p{L}/u.test(p)) out.push('no_letter');
  if (!/\d/.test(p)) out.push('no_digit');
  const low = p.toLowerCase();
  if (COMMON.some((c) => low.includes(c))) out.push('common');
  const l = String(login).split('@')[0].toLowerCase();
  if ((l.length >= 3 && low.includes(l)) || (name.length >= 4 && low.includes(name.toLowerCase().replace(/\s+/g, '')))) out.push('has_login');
  return out;
}

/** Vietnamese message for a problem code */
export const PASSWORD_MESSAGES = {
  short: `Mật khẩu cần ít nhất ${PASSWORD_MIN} ký tự`,
  no_letter: 'Mật khẩu cần có chữ cái',
  no_digit: 'Mật khẩu cần có chữ số',
  common: 'Mật khẩu quá phổ biến',
  has_login: 'Mật khẩu không được chứa tên đăng nhập hoặc họ tên',
};

/** Minutes left on a lock (0 when not locked) */
export const lockMinutesLeft = (lockedUntil, now = Date.now()) => {
  const t = lockedUntil ? new Date(lockedUntil).getTime() : 0;
  return t > now ? Math.ceil((t - now) / 60000) : 0;
};

/** Is a session still valid at `now`: not revoked, inside both the absolute and the idle lifetime */
export function sessionAlive(s, now = Date.now()) {
  if (s.revokedAt) return false;
  const t = (v) => new Date(v).getTime();
  return now < t(s.expiresAt) && now < t(s.lastSeenAt) + (s.idleMinutes ?? SESSION.idleMinutes) * 60000;
}
