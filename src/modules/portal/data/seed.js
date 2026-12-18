// Sample data the VVS portal keeps for itself: licence files for on-premise installs, feedback from beta users
// and the health figures the System page shows (in production they come from monitoring, DB plan 5.4).

export const SEED_LICENCES = [
  { id: 'lic-1', number: 'LIC-2026-001', customer: 'Thép Nam Việt JSC', contact: 'it@thepnamviet.vn', modules: { crm: 40, hr: 120, finance: 12, inventory: 25, admin: 3 }, issuedAt: '2026-03-28', expires: '2027-03-31', hardware: 'srv-tnv-01 · 4C:52:62:0E:91:7A', status: 'active', renewals: [] },
  { id: 'lic-2', number: 'LIC-2026-002', customer: 'Bệnh viện Đa khoa Hòa An', contact: 'cntt@hoaan-hospital.vn', modules: { hr: 300, docs: 300, admin: 5 }, issuedAt: '2025-12-10', expires: '2026-12-15', hardware: 'ha-erp-prod · 00:1B:21:3A:4F:10', status: 'active', renewals: [] },
];

export const SEED_FEEDBACK = [
  { id: 'fb-1', tenantId: 'anphu', by: 'ap-ha', at: '2026-11-21', module: 'finance', kind: 'idea', text: 'Export receivables to Excel with the customer tax code in its own column.', status: 'planned' },
  { id: 'fb-2', tenantId: 'minhlong', by: 'ml-duc', at: '2026-11-20', module: 'crm', kind: 'bug', text: 'Zalo conversations show the wrong time after midnight.', status: 'new' },
  { id: 'fb-3', tenantId: 'anphu', by: 'ap-tai', at: '2026-11-18', module: 'inventory', kind: 'praise', text: 'Stock count on the phone works well in the warehouse.', status: 'closed' },
];

export const HEALTH = {
  backup: { at: '2026-11-23 02:00', size: '18.4 GB', ok: true, restoreTest: '2026-11-16' },
  replica: { lagSec: 0.8, host: 'pg-replica-1 (VPS 2)', ok: true },
  outbox: { pending: 2, oldestSec: 4, ok: true },
  jobs: { failed: 0, last24h: 412 },
  storage: { usedGb: 18.4, totalGb: 200 },
  uptime: '99.97%',
  clusters: [
    { id: 'pg-shared-1', name: 'pg-shared-1', note: 'Main server (Docker Compose), shared database with RLS', tenants: ['vvs', 'anphu', 'minhlong', 'hoabinh'] },
    { id: 'pg-shared-2', name: 'pg-shared-2', note: 'Second shared cluster, opens when the first is 70% full', tenants: [] },
    { id: 'dedicated', name: 'Dedicated', note: 'Own database server for one customer (DB plan 1.2.1)', tenants: [] },
  ],
};

export const CHANNELS = ['stable', 'beta', 'preview'];
export const CLUSTERS = HEALTH.clusters.map((c) => c.id);
export const LICENCE_COUNTER = 3;
