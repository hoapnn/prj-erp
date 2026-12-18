// Security helpers shared by the Security page and the admin Overview.

export const MFA_POLICIES = ['optional', 'admins', 'all'];
export const CURRENT_IP = '203.0.113.24'; // the demo's "your IP" (the store stamps it on every audit entry)

/** Admins = anyone with a role in Administration, or the built-in admin role of any module */
export const isAdminUser = (u, roles) =>
  Object.entries(u.access || {}).some(([m, rid]) => rid && (m === 'admin' ? roles.some((r) => r.id === rid) : rid === `${m}-admin`));

/** Active people a 2FA policy applies to, and those of them who'd be blocked (no 2FA yet) */
export function mfaReach(policy, users, roles) {
  const active = users.filter((u) => u.status === 'active');
  const covered = policy === 'all' ? active : policy === 'admins' ? active.filter((u) => isAdminUser(u, roles)) : [];
  return { covered, blocked: covered.filter((u) => !u.mfa) };
}

// ---- IPv4 CIDR ----
const ipToInt = (ip) => {
  const p = String(ip).split('.');
  if (p.length !== 4 || p.some((x) => !/^\d{1,3}$/.test(x) || Number(x) > 255 || (x.length > 1 && x[0] === '0'))) return null;
  return p.reduce((n, x) => n * 256 + Number(x), 0);
};
const intToIp = (n) => [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join('.');

/** Parses "a.b.c.d/n" (or a bare address, read as /32). Returns {cidr, normalized, changed} or null when invalid. */
export function parseCidr(input) {
  const s = String(input || '').trim();
  const m = s.match(/^([\d.]+)(?:\/(\d{1,2}))?$/);
  if (!m) return null;
  const ip = ipToInt(m[1]);
  const bits = m[2] === undefined ? 32 : Number(m[2]);
  if (ip === null || bits < 0 || bits > 32) return null;
  const size = 2 ** (32 - bits);
  const net = Math.floor(ip / size) * size;
  const normalized = `${intToIp(net)}/${bits}`;
  return { normalized, changed: normalized !== s, net, size };
}

export function cidrContains(cidr, ip) {
  const c = parseCidr(cidr);
  const n = ipToInt(ip);
  return !!c && n !== null && n >= c.net && n < c.net + c.size;
}
