// Access review (pure): who can do what, who has gone quiet, who has no second factor, seats against licences and
// segregation-of-duties conflicts (one person able to both make and approve the same thing).
import { canRole, roleFor } from '../../platform/access';

const DAY = 864e5;
export const INACTIVE_DAYS = 60;

/** A person holding both permissions can make and approve the same thing; a/b are { module, resource, action } */
export const SOD_RULES = [
  { id: 'po', a: { module: 'procurement', resource: 'orders', action: 'create' }, b: { module: 'procurement', resource: 'orders', action: 'approve' } },
  { id: 'request', a: { module: 'procurement', resource: 'requests', action: 'create' }, b: { module: 'procurement', resource: 'requests', action: 'approve' } },
  { id: 'payroll', a: { module: 'hr', resource: 'payroll', action: 'edit' }, b: { module: 'hr', resource: 'payroll', action: 'approve' } },
  { id: 'stock', a: { module: 'inventory', resource: 'stock', action: 'create' }, b: { module: 'inventory', resource: 'stock', action: 'approve' } },
  { id: 'journal', a: { module: 'finance', resource: 'ledger', action: 'create' }, b: { module: 'finance', resource: 'ledger', action: 'approve' } },
  { id: 'vendor', a: { module: 'procurement', resource: 'vendors', action: 'create' }, b: { module: 'finance', resource: 'payments', action: 'create' } },
  { id: 'grn', a: { module: 'procurement', resource: 'receipts', action: 'create' }, b: { module: 'finance', resource: 'payables', action: 'create' } },
  { id: 'price', a: { module: 'sales', resource: 'orders', action: 'create' }, b: { module: 'sales', resource: 'products', action: 'edit' } },
  { id: 'hrghost', a: { module: 'hr', resource: 'employees', action: 'create' }, b: { module: 'hr', resource: 'payroll', action: 'edit' } },
  { id: 'billpay', a: { module: 'procurement', resource: 'bills', action: 'create' }, b: { module: 'finance', resource: 'payments', action: 'create' } },
];

const holds = (user, roles, p) => canRole(roleFor(user, p.module, roles), p.resource, p.action);
/** Something that approves or manages: such a person should have a second factor */
const privileged = (user, roles) => Object.keys(user.access || {}).some((m) => {
  const r = roleFor(user, m, roles);
  return !!r && (m === 'admin' || Object.values(r.permissions || {}).some((acts) => acts.includes('approve') || acts.includes('manage')));
});

/** users, roles, modules ([{ id, enabled, seats }]); now in epoch ms */
export function accessReview({ users, roles, modules, now, inactiveDays = INACTIVE_DAYS }) {
  const live = users.filter((u) => u.status !== 'suspended');
  const active = users.filter((u) => u.status === 'active');
  const holdingIn = (m) => live.filter((u) => roleFor(u, m, roles));
  const seats = modules.filter((m) => m.enabled).map((m) => {
    const used = holdingIn(m.id).length;
    return { module: m.id, used, seats: m.seats, over: m.seats > 0 && used > m.seats, near: m.seats > 0 && used >= m.seats * 0.9 && used <= m.seats };
  });
  const sod = [];
  for (const u of live) for (const rule of SOD_RULES) if (holds(u, roles, rule.a) && holds(u, roles, rule.b)) sod.push({ user: u.id, rule: rule.id });
  const holders = roles.map((r) => ({ role: r.id, module: r.module, count: users.filter((u) => u.status !== 'suspended' && u.access?.[r.module] === r.id).length })).filter((x) => x.count > 0).sort((a, b) => b.count - a.count || a.role.localeCompare(b.role));
  return {
    total: users.length,
    status: { active: active.length, invited: users.filter((u) => u.status === 'invited').length, suspended: users.filter((u) => u.status === 'suspended').length },
    noMfa: active.filter((u) => !u.mfa).map((u) => u.id),
    noMfaPrivileged: active.filter((u) => !u.mfa && privileged(u, roles)).map((u) => u.id),
    inactive: active.filter((u) => u.lastActive && now - u.lastActive > inactiveDays * DAY).map((u) => ({ user: u.id, days: Math.floor((now - u.lastActive) / DAY) })).sort((a, b) => b.days - a.days),
    admins: live.filter((u) => roleFor(u, 'admin', roles)).map((u) => u.id),
    noAccess: live.filter((u) => !Object.keys(u.access || {}).some((m) => roleFor(u, m, roles))).map((u) => u.id),
    seats,
    seatsOver: seats.filter((s) => s.over).length,
    sod,
    sodUsers: [...new Set(sod.map((x) => x.user))].length,
    holders,
  };
}
