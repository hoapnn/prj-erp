// SaaS tenants. Vạn Vật Số runs the platform and is also its own first tenant ("vvs").
// Each tenant has its own directory (org, module licences, departments, users, roles, security, audit).
import { TODAY_ISO } from '../clock';
import { AUDIT, DEPARTMENTS, MODULES, ORG, ROLES, SECURITY, USERS } from './erp';

export const HOST_TENANT = 'vvs';

/** Platform staff (Vạn Vật Số operators). They sign in to their own tenant and can open the Console. */
export const OPERATORS = [
  { tenantId: 'vvs', userId: 'u-minh', role: 'owner' },
  { tenantId: 'vvs', userId: 'u-long', role: 'support' },
];

export const PLANS = {
  starter: { name: 'Starter', seats: 10, price: 290000 },
  business: { name: 'Business', seats: 50, price: 590000 },
  enterprise: { name: 'Enterprise', seats: null, price: null },
};

export const TENANTS = [
  { id: 'vvs', name: 'Vạn Vật Số', domain: 'vanvatso.vn', plan: 'enterprise', status: 'active', region: 'VN-South', createdAt: '2025-03-02', industry: 'Software', contact: 'minh.nguyen@vanvatso.vn' },
  { id: 'anphu', name: 'An Phú Foods JSC', domain: 'anphufoods.vn', plan: 'business', status: 'active', region: 'VN-South', createdAt: '2026-04-18', industry: 'Food & beverage', contact: 'thao.nguyen@anphufoods.vn' },
  { id: 'minhlong', name: 'Minh Long Logistics', domain: 'minhlonglogistics.vn', plan: 'starter', status: 'trial', trialEnds: '2026-12-09', region: 'VN-North', createdAt: '2026-11-09', industry: 'Logistics', contact: 'duc.tran@minhlonglogistics.vn' },
  { id: 'hoabinh', name: 'Hòa Bình Furniture', domain: 'hoabinhfurniture.vn', plan: 'starter', status: 'suspended', suspendedReason: 'Invoice overdue 30 days', region: 'VN-Central', createdAt: '2025-12-01', industry: 'Manufacturing', contact: 'lan.pham@hoabinhfurniture.vn' },
];

const moduleRows = (licensed) =>
  MODULES.map(({ icon, ...m }) => {
    const l = licensed[m.id];
    return { ...m, licensed: !!l, enabled: !!l && l.enabled !== false, seats: l ? l.seats : 0 };
  });

const person = (id, name, email, title, dept, manager, access, extra = {}) => ({
  id, name, email, title, dept, manager, status: 'active', mfa: true, lastActive: '2026-11-23T08:10', joined: '2026-04-20', location: 'Ho Chi Minh City', access, ...extra,
});

/** A small company directory for a customer tenant. */
function smallTenant({ org, licensed, departments, users, security }) {
  return {
    org: { timezone: 'Asia/Ho_Chi_Minh', defaultLocale: 'en', ...org },
    modules: moduleRows(licensed),
    departments,
    users,
    roles: ROLES.map((r) => ({ ...r })),
    security: { ...SECURITY, ...security },
    audit: [],
  };
}

const ANPHU = smallTenant({
  org: { name: 'An Phú Foods JSC', domain: 'anphufoods.vn', plan: 'Business' },
  licensed: { crm: { seats: 15 }, admin: { seats: 3 }, sales: { seats: 10 }, finance: { seats: 5 }, inventory: { seats: 5 }, procurement: { seats: 3 }, projects: { seats: 6 }, docs: { seats: 8 } },
  departments: [
    { id: 'ap-root', name: 'Board of Directors', parent: null, head: 'ap-thao', code: 'BOD', location: 'Ho Chi Minh City' },
    { id: 'ap-sales', name: 'Sales', parent: 'ap-root', head: 'ap-quang', code: 'SAL', location: 'Ho Chi Minh City' },
    { id: 'ap-fin', name: 'Finance', parent: 'ap-root', head: 'ap-ha', code: 'FIN', location: 'Ho Chi Minh City' },
    { id: 'ap-wh', name: 'Warehouse', parent: 'ap-root', head: 'ap-tai', code: 'WH', location: 'Long An' },
  ],
  users: [
    person('ap-thao', 'Nguyễn Phương Thảo', 'thao.nguyen@anphufoods.vn', 'General Director', 'ap-root', null, { admin: 'org-admin', crm: 'crm-admin', sales: 'so-admin', finance: 'finance-viewer', procurement: 'procurement-admin', projects: 'projects-admin', docs: 'docs-admin' }, { joined: '2026-04-18' }),
    person('ap-quang', 'Lê Minh Quang', 'quang.le@anphufoods.vn', 'Sales Manager', 'ap-sales', 'ap-thao', { crm: 'sales-manager', sales: 'so-manager', projects: 'projects-manager', docs: 'docs-manager' }),
    person('ap-dung', 'Phan Thị Dung', 'dung.phan@anphufoods.vn', 'Sales Executive', 'ap-sales', 'ap-quang', { crm: 'sales-rep', sales: 'so-member', projects: 'projects-member', docs: 'docs-member' }),
    person('ap-khang', 'Trương Gia Khang', 'khang.truong@anphufoods.vn', 'Sales Executive', 'ap-sales', 'ap-quang', { crm: 'sales-rep' }, { mfa: false }),
    person('ap-ha', 'Đoàn Thu Hà', 'ha.doan@anphufoods.vn', 'Chief Accountant', 'ap-fin', 'ap-thao', { finance: 'finance-admin', admin: 'auditor', procurement: 'procurement-viewer', docs: 'docs-manager' }),
    person('ap-tai', 'Hồ Văn Tài', 'tai.ho@anphufoods.vn', 'Warehouse Lead', 'ap-wh', 'ap-thao', { inventory: 'inventory-admin', sales: 'so-member', procurement: 'procurement-member', projects: 'projects-member', docs: 'docs-member' }, { location: 'Long An' }),
  ],
  security: { sso: { ...SECURITY.sso, enabled: false, domain: 'anphufoods.vn' } },
});

const MINHLONG = smallTenant({
  org: { name: 'Minh Long Logistics', domain: 'minhlonglogistics.vn', plan: 'Starter' },
  licensed: { crm: { seats: 5 }, admin: { seats: 1 } },
  departments: [
    { id: 'ml-root', name: 'Minh Long Logistics', parent: null, head: 'ml-duc', code: 'ML', location: 'Hanoi' },
    { id: 'ml-sales', name: 'Business Development', parent: 'ml-root', head: 'ml-duc', code: 'BD', location: 'Hanoi' },
  ],
  users: [
    person('ml-duc', 'Trần Văn Đức', 'duc.tran@minhlonglogistics.vn', 'Founder', 'ml-root', null, { admin: 'org-admin', crm: 'crm-admin' }, { location: 'Hanoi', joined: '2026-11-09' }),
    person('ml-yen', 'Vương Hải Yến', 'yen.vuong@minhlonglogistics.vn', 'Account Manager', 'ml-sales', 'ml-duc', { crm: 'sales-rep' }, { location: 'Hanoi', joined: '2026-11-10' }),
    person('ml-tung', 'Cao Thanh Tùng', 'tung.cao@minhlonglogistics.vn', 'Account Manager', 'ml-sales', 'ml-duc', { crm: 'sales-rep' }, { location: 'Hai Phong', status: 'invited', mfa: false, lastActive: null, joined: '2026-11-20' }),
  ],
  security: { mfa: { policy: 'optional' }, sso: { ...SECURITY.sso, enabled: false, domain: 'minhlonglogistics.vn' } },
});

const HOABINH = smallTenant({
  org: { name: 'Hòa Bình Furniture', domain: 'hoabinhfurniture.vn', plan: 'Starter' },
  licensed: { crm: { seats: 8 }, admin: { seats: 1 }, inventory: { seats: 3 } },
  departments: [{ id: 'hb-root', name: 'Hòa Bình Furniture', parent: null, head: 'hb-lan', code: 'HB', location: 'Da Nang' }],
  security: { sso: { ...SECURITY.sso, enabled: false, domain: 'hoabinhfurniture.vn' } },
  users: [
    person('hb-lan', 'Phạm Ngọc Lan', 'lan.pham@hoabinhfurniture.vn', 'Owner', 'hb-root', null, { admin: 'org-admin', crm: 'crm-admin', inventory: 'inventory-admin' }, { location: 'Da Nang', joined: '2025-12-01' }),
    person('hb-phuc', 'Nguyễn Hữu Phúc', 'phuc.nguyen@hoabinhfurniture.vn', 'Sales', 'hb-root', 'hb-lan', { crm: 'sales-rep' }, { location: 'Da Nang', joined: '2025-12-03' }),
  ],
});

/** The host tenant keeps the original demo directory (the one the CRM video shows). */
const HOST = {
  org: ORG,
  modules: moduleRows(Object.fromEntries(MODULES.map((m) => [m.id, { seats: m.seats, enabled: m.enabled }]))),
  departments: DEPARTMENTS,
  users: USERS,
  roles: ROLES,
  security: SECURITY,
  audit: AUDIT,
};

export const TENANT_DATA = { vvs: HOST, anphu: ANPHU, minhlong: MINHLONG, hoabinh: HOABINH };

/** Directory for a brand-new tenant created from the Console: one admin user, licences from the plan. */
export function newTenantData({ name, domain, adminName, adminEmail, modules }) {
  const adminId = `${domain.split('.')[0]}-admin`.replace(/[^a-z0-9-]/gi, '').toLowerCase();
  return smallTenant({
    org: { name, domain, plan: '' },
    licensed: Object.fromEntries(Object.entries(modules).map(([id, seats]) => [id, { seats }])),
    departments: [{ id: `${adminId}-root`, name, parent: null, head: adminId, code: name.slice(0, 3).toUpperCase(), location: '' }],
    users: [person(adminId, adminName, adminEmail, 'Administrator', `${adminId}-root`, null, { admin: 'org-admin', ...(modules.crm ? { crm: 'crm-admin' } : {}) }, { status: 'invited', mfa: false, lastActive: null, joined: TODAY_ISO })],
    security: { sso: { ...SECURITY.sso, enabled: false, domain } },
  });
}
