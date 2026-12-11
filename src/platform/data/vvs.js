// Vạn Vật Số's own business data (not a customer's): its staff (operators), the price book, each tenant's
// subscription, the invoices VVS sends its tenants, their payments and reminders, change requests and the
// operations audit. Kept in the platform store like tenants, because tenants read their own part (Admin → Plan &
// billing) and the billing jobs run whoever is signed in. In production these are the `price`, `subscription*`,
// `billing_*`, `operator*` tables of DB plan 3.9, without tenant RLS.

import { TODAY_ISO } from '../clock';

/** What a portal role may do. Resource → actions; checked with access.can('portal', resource, action). */
export const PORTAL_PERMISSIONS = [
  { id: 'dashboard', actions: ['view'] },
  { id: 'tenants', actions: ['view', 'create', 'edit', 'operate'] },
  { id: 'plans', actions: ['view', 'edit'] },
  { id: 'subscriptions', actions: ['view', 'edit'] },
  { id: 'invoices', actions: ['view', 'create', 'collect', 'void'] },
  { id: 'licences', actions: ['view', 'create'] },
  { id: 'staff', actions: ['view', 'manage'] },
  { id: 'system', actions: ['view', 'run'] },
  { id: 'audit', actions: ['view', 'export'] },
  { id: 'reports', actions: ['view', 'export'] },
];
const grant = (fn) => Object.fromEntries(PORTAL_PERMISSIONS.map((r) => [r.id, r.actions.filter((a) => fn(r.id, a))]).filter(([, a]) => a.length));

export const OPERATOR_ROLES = {
  owner: { id: 'portal-owner', module: 'portal', name: 'Platform owner', scope: 'all', builtIn: true, permissions: grant(() => true) },
  billing: {
    id: 'portal-billing', module: 'portal', name: 'Billing', scope: 'all', builtIn: true,
    permissions: grant((r, a) => a === 'view' || ['plans', 'subscriptions', 'invoices'].includes(r) || (r === 'licences' && a === 'create') || (['audit', 'reports'].includes(r) && a === 'export')),
  },
  support: {
    id: 'portal-support', module: 'portal', name: 'Support', scope: 'all', builtIn: true,
    permissions: grant((r, a) => a === 'view' || (r === 'tenants' && a === 'operate') || (r === 'system' && a === 'run')),
  },
};
export const OPERATOR_ROLE_IDS = Object.keys(OPERATOR_ROLES);

/** Plans: seat limit across paid modules (null = no limit) and what the plan is for. */
export const PLAN_LIST = [
  { id: 'starter', name: 'Starter', seatLimit: 10, note: 'Small teams getting started: CRM plus one or two modules.' },
  { id: 'business', name: 'Business', seatLimit: 60, note: 'Growing companies running several departments on the ERP.' },
  { id: 'enterprise', name: 'Enterprise', seatLimit: null, note: 'Negotiated contract, dedicated database or on-premise optional.' },
];

/** Price book: VND per seat per month, by plan and module. Administration is included in every plan. */
export const PRICES = {
  starter: { crm: 290000, sales: 250000, finance: 250000, hr: 220000, inventory: 250000, procurement: 250000, projects: 190000, docs: 90000, assets: 120000, admin: 0 },
  business: { crm: 590000, sales: 490000, finance: 490000, hr: 390000, inventory: 450000, procurement: 450000, projects: 350000, docs: 150000, assets: 190000, admin: 0 },
  enterprise: { crm: 790000, sales: 650000, finance: 650000, hr: 520000, inventory: 600000, procurement: 600000, projects: 480000, docs: 200000, assets: 250000, admin: 0 },
};

export const BILLING_SETTINGS = {
  currency: 'VND',
  vatPct: 10, // to confirm with the accountant: software services may be outside VAT
  netDays: 14, // invoice due date = issue date + netDays
  yearlyMonths: 10, // a yearly plan costs 10 months (2 months free)
  trialDays: 30,
  trialReminders: [7, 1], // days before the trial ends
  dunningDays: [3, 7, 14], // reminders after the due date
  suspendAfter: 30, // days overdue before the organization becomes read-only
  autoSeats: true, // more seats are approved at once at the price book price
  autoModules: false, // a new module waits for VVS to approve
  bank: { name: 'Vietcombank', branch: 'CN Tân Định', account: '0071 0012 34567', holder: 'CONG TY CO PHAN VAN VAT SO', bin: '970436' },
  gateways: { bank_transfer: true, mock: true, vnpay: false, momo: false },
  einvoice: 'mock',
};

export const COUPONS = [
  { code: 'LAUNCH10', pct: 10, months: 6, until: '2026-12-31', note: 'Beta launch: 10% off the first 6 months' },
  { code: 'NONPROFIT30', pct: 30, months: 12, until: '2027-06-30', note: 'Schools and non-profits' },
];

const line = (module, seats, unit) => ({ kind: 'seat', module, seats, unit, amount: seats * unit });
const totals = (lines, vatPct = 10) => {
  const net = lines.reduce((s, l) => s + l.amount, 0);
  const vat = Math.round((net * vatPct) / 100);
  return { net, vat, total: net + vat };
};

// An Phú (Business, monthly): 15 CRM, 10 Sales, 5 Finance, 5 Inventory, 3 Purchasing, 6 Projects, 8 Documents
const B = PRICES.business;
// (Documents went from 5 to 8 seats on Nov 10: the 3 extra seats are prorated on the December invoice)
const ANPHU_NOV = [line('crm', 15, B.crm), line('sales', 10, B.sales), line('finance', 5, B.finance), line('inventory', 5, B.inventory), line('procurement', 3, B.procurement), line('projects', 6, B.projects), line('docs', 5, B.docs)];
const S = PRICES.starter;
const HOABINH_LINES = [line('crm', 8, S.crm), line('inventory', 3, S.inventory)];

const inv = (n, tenantId, start, end, lines, status, extra = {}) => ({
  id: `bi-${tenantId}-${start.slice(0, 7)}`,
  key: `inv-${tenantId}-${start}`,
  number: `VVS-2026-${String(n).padStart(5, '0')}`,
  tenantId,
  period: { start, end },
  issueDate: start,
  due: start.slice(0, 8) + '15',
  lines,
  ...totals(lines),
  status,
  einvoice: { provider: 'mock', code: `C26TVV${String(n).padStart(7, '0')}` },
  ...extra,
});

export const SEED_INVOICES = [
  inv(1, 'hoabinh', '2026-09-01', '2026-09-30', HOABINH_LINES, 'paid'),
  inv(2, 'anphu', '2026-09-01', '2026-09-30', ANPHU_NOV, 'paid'),
  inv(3, 'hoabinh', '2026-10-01', '2026-10-31', HOABINH_LINES, 'issued'),
  inv(4, 'anphu', '2026-10-01', '2026-10-31', ANPHU_NOV, 'paid'),
  inv(5, 'hoabinh', '2026-11-01', '2026-11-30', HOABINH_LINES, 'issued'),
  inv(6, 'anphu', '2026-11-01', '2026-11-30', ANPHU_NOV, 'issued'),
];

export const SEED_PAYMENTS = [
  { id: 'bp-1', invoiceId: 'bi-hoabinh-2026-09', amount: SEED_INVOICES[0].total, method: 'bank_transfer', ref: 'FT26254901122', paidAt: '2026-09-14', by: 'u-trang' },
  { id: 'bp-2', invoiceId: 'bi-anphu-2026-09', amount: SEED_INVOICES[1].total, method: 'bank_transfer', ref: 'FT26255120344', paidAt: '2026-09-12', by: 'u-trang' },
  { id: 'bp-3', invoiceId: 'bi-anphu-2026-10', amount: SEED_INVOICES[3].total, method: 'gateway', provider: 'mock', ref: 'MOCK-7Q2K9', paidAt: '2026-10-14', by: 'ap-ha' },
];

const dun = (invoiceId, step, sentAt) => ({ id: `bd-${invoiceId}-${step}`, invoiceId, step, sentAt });
export const SEED_DUNNING = [
  dun('bi-hoabinh-2026-10', 3, '2026-10-18'),
  dun('bi-hoabinh-2026-10', 7, '2026-10-22'),
  dun('bi-hoabinh-2026-10', 14, '2026-10-29'),
  dun('bi-hoabinh-2026-11', 3, '2026-11-18'),
  dun('bi-hoabinh-2026-11', 7, '2026-11-22'),
  dun('bi-anphu-2026-11', 3, '2026-11-18'),
  dun('bi-anphu-2026-11', 7, '2026-11-22'),
];

export const SEED_SUBSCRIPTIONS = [
  { id: 'sub-anphu', tenantId: 'anphu', plan: 'business', period: 'month', status: 'active', startedAt: '2026-04-18', periodStart: '2026-11-01', periodEnd: '2026-11-30', coupon: null, graceUntil: null },
  { id: 'sub-minhlong', tenantId: 'minhlong', plan: 'starter', period: 'month', status: 'trial', startedAt: '2026-11-09', trialEnds: '2026-12-09', periodStart: null, periodEnd: null, coupon: 'LAUNCH10', graceUntil: null },
  { id: 'sub-hoabinh', tenantId: 'hoabinh', plan: 'starter', period: 'month', status: 'suspended', startedAt: '2025-12-01', periodStart: '2026-11-01', periodEnd: '2026-11-30', coupon: null, graceUntil: null, suspendedAt: '2026-11-14' },
];

/** Seat changes in the middle of a period: billed (prorated) on the next invoice */
export const SEED_CHANGES = [
  { id: 'sc-1', tenantId: 'anphu', module: 'docs', from: 5, to: 8, amount: 315000, at: '2026-11-10', by: 'ap-thao', billed: false, note: '3 seats × 150.000 ₫ × 21/30 days' },
  { id: 'sc-2', tenantId: 'anphu', module: 'projects', from: 0, to: 6, amount: 0, at: '2026-08-20', by: 'u-minh', billed: true, note: 'Module added' },
];

export const SEED_REQUESTS = [
  { id: 'br-1', tenantId: 'anphu', type: 'module', module: 'hr', seats: 6, status: 'pending', at: '2026-11-20', by: 'ap-thao', note: 'We want payroll for the warehouse team from January.' },
];

export const SEED_IMPERSONATIONS = [
  { id: 'im-1', operator: 'u-long', tenantId: 'anphu', reason: 'Ticket #2114: help set up the Purchasing approval limit', startedAt: '2026-11-19 10:05', minutes: 30 },
];

export const SEED_OPS_AUDIT = [
  { id: 'oa-1', at: '2026-11-19 10:05', actor: 'u-long', action: 'tenant.operate', target: 'anphu', meta: 'Ticket #2114: help set up the Purchasing approval limit · 30 min' },
  { id: 'oa-2', at: '2026-11-14 00:30', actor: 'system', action: 'tenant.suspended', target: 'hoabinh', meta: 'VVS-2026-00003 overdue 30 days' },
  { id: 'oa-3', at: '2026-11-09 09:12', actor: 'u-minh', action: 'tenant.created', target: 'minhlong', meta: 'Starter · trial until 2026-12-09' },
  { id: 'oa-4', at: '2026-11-01 00:30', actor: 'system', action: 'invoice.issued', target: 'VVS-2026-00006', meta: 'An Phú Foods JSC · November 2026' },
  { id: 'oa-5', at: '2026-10-14 15:40', actor: 'system', action: 'payment.recorded', target: 'VVS-2026-00004', meta: 'Online payment MOCK-7Q2K9' },
];

export const SEED_OPERATORS = [
  { userId: 'u-minh', role: 'owner', since: '2025-03-02' },
  { userId: 'u-long', role: 'support', since: '2025-03-02' },
  { userId: 'u-trang', role: 'billing', since: '2026-11-01' },
];

export const BILLING_SEQUENCE = { prefix: 'VVS-{YYYY}-', pad: 5, next: 7 };

/** The VVS slice of the platform store, fresh */
export const freshVvs = () =>
  JSON.parse(
    JSON.stringify({
      operators: SEED_OPERATORS,
      plans: PLAN_LIST,
      prices: PRICES,
      coupons: COUPONS,
      settings: BILLING_SETTINGS,
      subscriptions: SEED_SUBSCRIPTIONS,
      invoices: SEED_INVOICES,
      payments: SEED_PAYMENTS,
      dunning: SEED_DUNNING,
      changes: SEED_CHANGES,
      requests: SEED_REQUESTS,
      impersonations: SEED_IMPERSONATIONS,
      audit: SEED_OPS_AUDIT,
      jobs: [],
      sent: [],
      sequence: BILLING_SEQUENCE,
      asOf: TODAY_ISO,
    }),
  );
