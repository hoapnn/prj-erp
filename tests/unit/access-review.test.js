import { describe, expect, it } from 'vitest';
import { SOD_RULES, accessReview } from '../../src/modules/admin/accessReview';

const now = Date.UTC(2026, 10, 23, 14);
const day = 864e5;
const roles = [
  { id: 'po-all', module: 'procurement', permissions: { orders: ['view', 'create', 'approve'], bills: ['view', 'create'], requests: ['view', 'create'] } },
  { id: 'po-buyer', module: 'procurement', permissions: { orders: ['view', 'create'], bills: ['view', 'create'] } },
  { id: 'po-approver', module: 'procurement', permissions: { orders: ['view', 'approve'] } },
  { id: 'fin-pay', module: 'finance', permissions: { payments: ['view', 'create'] } },
  { id: 'org-admin', module: 'admin', permissions: { users: ['view', 'edit'] } },
  { id: 'hr-self', module: 'hr', permissions: { leave: ['view'] } },
];
const U = (id, o) => ({ id, status: 'active', mfa: true, lastActive: now - day, access: {}, ...o });
const users = [
  U('a', { access: { procurement: 'po-all' }, mfa: false }), // makes and approves; privileged without MFA
  U('b', { access: { procurement: 'po-buyer', finance: 'fin-pay' } }), // records a bill and pays it
  U('c', { access: { procurement: 'po-approver' }, lastActive: now - 90 * day }), // inactive
  U('d', { access: { admin: 'org-admin', hr: 'hr-self' }, mfa: false }),
  U('e', { access: { hr: 'hr-self' }, status: 'suspended', mfa: false, lastActive: now - 400 * day }),
  U('f', { status: 'invited', mfa: false, lastActive: null }),
  U('g', { access: { procurement: 'ghost-role' } }), // role id that does not exist
];
const modules = [{ id: 'procurement', enabled: true, seats: 3 }, { id: 'hr', enabled: true, seats: 10 }, { id: 'finance', enabled: false, seats: 5 }, { id: 'admin', enabled: true, seats: 0 }];
const r = accessReview({ users, roles, modules, now });

describe('accessReview', () => {
  it('counts people by status', () => {
    expect(r.total).toBe(7);
    expect(r.status).toEqual({ active: 5, invited: 1, suspended: 1 });
  });
  it('finds active people without MFA, and those who also approve or manage', () => {
    expect(r.noMfa).toEqual(['a', 'd']); // suspended and invited people are not asked
    expect(r.noMfaPrivileged).toEqual(['a', 'd']);
  });
  it('lists people who have been quiet for 60 days, longest first', () => {
    expect(r.inactive).toEqual([{ user: 'c', days: 90 }]);
  });
  it('lists admins and people without any working role', () => {
    expect(r.admins).toEqual(['d']);
    expect(r.noAccess).toEqual(['f', 'g']);
  });
  it('compares seats with licences for enabled modules only', () => {
    const p = r.seats.find((s) => s.module === 'procurement');
    expect(p).toMatchObject({ used: 3, seats: 3, over: false, near: true });
    expect(r.seats.find((s) => s.module === 'finance')).toBeUndefined();
    expect(r.seats.find((s) => s.module === 'admin')).toMatchObject({ over: false, near: false }); // 0 seats = no limit
    expect(r.seatsOver).toBe(0);
    expect(accessReview({ users, roles, modules: [{ id: 'procurement', enabled: true, seats: 2 }], now }).seatsOver).toBe(1);
  });
  it('flags one person who can both make and approve, or record a bill and pay it', () => {
    expect(r.sod).toEqual([{ user: 'a', rule: 'po' }, { user: 'b', rule: 'billpay' }]);
    expect(r.sodUsers).toBe(2);
    expect(SOD_RULES.map((x) => x.id)).toContain('payroll');
  });
  it('ranks roles by holders and skips suspended people', () => {
    expect(r.holders.map((h) => h.role)).toEqual(['fin-pay', 'hr-self', 'org-admin', 'po-all', 'po-approver', 'po-buyer']); // one holder each: ties by role id
    expect(r.holders.find((h) => h.role === 'hr-self').count).toBe(1); // d only; e is suspended
    expect(r.holders.every((h) => h.count > 0)).toBe(true);
  });
});
