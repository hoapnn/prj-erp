// Tenant billing (VVS portal): seat pricing, coupons, VAT, proration, period invoices and the scheduled jobs
// (invoice, reminders, read-only suspension, restore). Pure functions over the VVS data slice.
import { describe, expect, it } from 'vitest';
import { addMonths, buildInvoice, daysOverdue, invStatus, periodEndOf, planJobs, prorate, quote } from '../../src/platform/billing';

const vvs = (over = {}) => ({
  asOf: '2026-11-23',
  prices: { pro: { crm: 200_000, sales: 100_000 } },
  settings: { yearlyMonths: 10, vatPct: 10, netDays: 15, trialReminders: [7, 1], dunningDays: [3, 10], suspendAfter: 15 },
  coupons: [{ code: 'WELCOME10', pct: 10, until: '2026-12-31' }],
  changes: [],
  payments: [],
  invoices: [],
  dunning: [],
  sent: [],
  subscriptions: [],
  operators: [{ userId: 'op1', role: 'owner' }, { userId: 'op2', role: 'support' }],
  ...over,
});
const modules = [{ id: 'crm', licensed: true, seats: 5 }, { id: 'sales', licensed: true, seats: 0 }, { id: 'admin', licensed: true, seats: 0 }];
const sub = { tenantId: 't1', plan: 'pro', period: 'month', coupon: 'WELCOME10', status: 'active', periodStart: '2026-11-01', periodEnd: '2026-11-30' };

describe('dates', () => {
  it('adds months keeping the day where it exists', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-11-15', 2)).toBe('2027-01-15');
    expect(periodEndOf('2026-12-01', 'month')).toBe('2026-12-31');
    expect(periodEndOf('2026-12-01', 'year')).toBe('2027-11-30');
  });
});

describe('quote', () => {
  it('prices seats, takes the coupon off before VAT and gives MRR', () => {
    const q = quote(vvs(), sub, modules);
    expect(q.lines.map((l) => [l.kind, l.amount])).toEqual([['seat', 1_000_000], ['discount', -100_000]]);
    expect(q).toMatchObject({ net: 900_000, vat: 90_000, total: 990_000, discount: 100_000, mrr: 900_000 });
  });
  it('bills a year as settings.yearlyMonths months and spreads MRR over 12', () => {
    const q = quote(vvs(), { ...sub, period: 'year', coupon: null }, modules);
    expect(q).toMatchObject({ net: 10_000_000, vat: 1_000_000, total: 11_000_000, mrr: Math.round(10_000_000 / 12) });
  });
  it('is empty without a subscription', () => {
    expect(quote(vvs(), null, modules).total).toBe(0);
  });
});

describe('proration', () => {
  it('charges extra seats for the days left in the period, the billing day included', () => {
    expect(prorate(vvs(), sub, 'crm', 2, '2026-11-23')).toEqual({ amount: Math.round((2 * 200_000 * 8) / 30), left: 8, of: 30 });
  });
  it('gives no credit for fewer seats and nothing during a trial', () => {
    expect(prorate(vvs(), sub, 'crm', -1, '2026-11-23').amount).toBe(0);
    expect(prorate(vvs(), { ...sub, status: 'trial' }, 'crm', 3, '2026-11-23').amount).toBe(0);
  });
});

describe('period invoice', () => {
  it('has seats, unbilled prorations, the coupon while valid, the due date and VAT', () => {
    const v = vvs({ changes: [{ id: 'c1', tenantId: 't1', module: 'crm', from: 5, to: 7, amount: 106_667, at: '2026-11-23', billed: false }] });
    const inv = buildInvoice(v, sub, modules, '2026-12-01');
    expect(inv.period).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(inv.due).toBe('2026-12-16');
    expect(inv.lines.map((l) => l.kind)).toEqual(['seat', 'proration', 'discount']);
    expect(inv.net).toBe(1_000_000 + 106_667 - Math.round(1_106_667 * 0.1));
    expect(inv.total).toBe(inv.net + inv.vat);
    expect(inv.changeIds).toEqual(['c1']);
  });
  it('drops an expired coupon', () => {
    expect(buildInvoice(vvs(), sub, modules, '2027-01-01').lines.map((l) => l.kind)).toEqual(['seat']);
  });
  it('reads overdue against the billing date', () => {
    const inv = { status: 'issued', due: '2026-11-10' };
    expect(invStatus(inv, '2026-11-23')).toBe('overdue');
    expect(daysOverdue(inv, '2026-11-23')).toBe(13);
    expect(invStatus({ ...inv, status: 'paid' }, '2026-11-23')).toBe('paid');
  });
});

describe('planJobs', () => {
  const tenants = [{ id: 'vvs', name: 'VVS' }, { id: 't1', name: 'Tenant 1', status: 'active' }];
  const data = { vvs: { modules: [], users: [] }, t1: { modules, users: [{ id: 'adm', status: 'active', access: { admin: 'org-admin' } }] } };
  it('issues the next period invoice once and tells the tenant admins', () => {
    const v = vvs({ asOf: '2026-12-01', subscriptions: [sub] });
    const { actions } = planJobs(v, tenants, data);
    const adds = actions.filter((a) => a.type === 'vvs/invoice.add');
    expect(adds).toHaveLength(1);
    expect(adds[0].invoice.period.start).toBe('2026-12-01');
    expect(actions.some((a) => a.type === 'notif/add' && a.n.to === 'adm')).toBe(true);
    // idempotent: with the invoice and sub update applied, nothing new
    const again = planJobs({ ...v, invoices: [adds[0].invoice], subscriptions: [{ ...sub, periodStart: '2026-12-01', periodEnd: '2026-12-31' }], sent: actions.filter((a) => a.type === 'vvs/sent.add').map((a) => a.key) }, tenants, data);
    expect(again.actions.filter((a) => a.type === 'vvs/invoice.add')).toHaveLength(0);
  });
  it('reminds at each dunning step and makes the tenant read-only after suspendAfter days', () => {
    const late = { id: 'i1', number: 'HD-1', tenantId: 't1', status: 'issued', due: '2026-11-01', total: 990_000 };
    const v = vvs({ asOf: '2026-11-20', subscriptions: [{ ...sub, status: 'past_due' }], invoices: [late] });
    const { actions } = planJobs(v, tenants, data);
    expect(actions.filter((a) => a.type === 'vvs/dunning.add').map((a) => a.entry.step)).toEqual([3, 10]);
    expect(actions.some((a) => a.type === 'platform/tenant.update' && a.patch.status === 'suspended')).toBe(true);
    // the owner operator is told, support is not
    const ops = actions.filter((a) => a.type === 'notif/add' && a.tenantId === 'vvs').map((a) => a.n.to);
    expect(ops).toEqual(['op1']);
  });
  it('restores a tenant suspended by billing once nothing is that late', () => {
    const v = vvs({ asOf: '2026-11-20', subscriptions: [{ ...sub, status: 'suspended' }], invoices: [{ id: 'i1', number: 'HD-1', tenantId: 't1', status: 'paid', due: '2026-11-01', total: 1 }] });
    const t = [{ id: 't1', name: 'Tenant 1', status: 'suspended', suspendedBy: 'billing' }];
    const { actions } = planJobs(v, t, data);
    expect(actions.find((a) => a.type === 'platform/tenant.update').patch.status).toBe('active');
  });
});
