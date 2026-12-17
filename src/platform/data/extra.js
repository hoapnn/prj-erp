// Operations modules added after the first eleven (Production, Quality, Maintenance & IoT, Service, Logistics,
// Marketing, Insight, Controlling): their licence rows, permissions, built-in roles and who holds them in the demo.
import { Activity, BarChart3, Factory, Gauge, Headset, Megaphone, ShieldCheck, Truck, Wallet, Wrench } from 'lucide-react';

const P = (id, label, actions) => ({ id, label, actions });
const VIEW = ['view'];

// module → { meta, resources, rolesLabels }
export const EXTRA = {
  production: {
    meta: { name: 'Production', description: 'BOM, routing, MRP, production orders, shop floor and OEE', icon: Factory, color: '#a35f1c', seats: 30 },
    resources: [
      P('dashboard', 'Overview', VIEW), P('items', 'Items', ['view', 'create', 'edit']), P('boms', 'Bills of material', ['view', 'create', 'edit', 'approve']),
      P('routing', 'Routings & work centres', ['view', 'create', 'edit']), P('planning', 'MPS & MRP', ['view', 'run']), P('orders', 'Production orders', ['view', 'create', 'edit', 'release']),
      P('shopfloor', 'Shop floor', ['view', 'report']), P('costing', 'Costing and OEE', VIEW), P('reports', 'Reports', ['view', 'export']),
    ],
    roles: { admin: 'Production admin', manager: 'Production planner', member: 'Shop-floor supervisor', viewer: 'Viewer' },
    holders: { 'u-thinh': 'admin', 'u-bao': 'manager', 'u-quan': 'member', 'u-trang': 'viewer', 'u-minh': 'viewer', 'u-mai': 'viewer' },
  },
  quality: {
    meta: { name: 'Quality', description: 'Inspections, NCR/CAPA, SPC and vendor quality', icon: ShieldCheck, color: '#3d7a4a', seats: 20 },
    resources: [
      P('dashboard', 'Overview', VIEW), P('inspections', 'Inspections', ['view', 'create', 'edit']), P('lots', 'Lots & certificates', ['view', 'edit']),
      P('ncr', 'NCR & CAPA', ['view', 'create', 'edit', 'approve']), P('spc', 'SPC charts', VIEW), P('plans', 'Inspection plans', ['view', 'create', 'edit']), P('reports', 'Vendor quality', ['view', 'export']),
    ],
    roles: { admin: 'Quality admin', manager: 'Quality manager', member: 'Quality inspector', viewer: 'Viewer' },
    holders: { 'u-thinh': 'manager', 'u-hieu': 'member', 'u-quan': 'member', 'u-bao': 'viewer', 'u-minh': 'viewer', 'u-trang': 'viewer', 'u-long': 'admin' },
  },
  maintenance: {
    meta: { name: 'Maintenance & IoT', description: 'Equipment, PM/CM work orders, IoT sensors and MTBF/MTTR', icon: Wrench, color: '#5b6b8c', seats: 25 },
    resources: [
      P('dashboard', 'Overview', VIEW), P('equipment', 'Equipment', ['view', 'create', 'edit']), P('workorders', 'Work orders', ['view', 'create', 'edit', 'approve']),
      P('pm', 'Preventive plans', ['view', 'create', 'edit']), P('iot', 'IoT sensors and rules', ['view', 'edit']), P('reports', 'Reliability reports', ['view', 'export']),
    ],
    roles: { admin: 'Maintenance admin', manager: 'Maintenance manager', member: 'Technician', viewer: 'Viewer' },
    holders: { 'u-thinh': 'admin', 'u-quan': 'manager', 'u-bao': 'manager', 'u-long': 'member', 'u-nam': 'member', 'u-minh': 'viewer', 'u-trang': 'viewer' },
  },
  service: {
    meta: { name: 'Field Service', description: 'Tickets by serial number, warranty and AMC, SLA, dispatch and van stock', icon: Headset, color: '#2f7d6d', seats: 25 },
    resources: [
      P('dashboard', 'Overview', VIEW), P('tickets', 'Service tickets', ['view', 'create', 'edit', 'approve']), P('base', 'Installed base and AMC', ['view', 'create', 'edit']),
      P('field', 'Technicians and vans', ['view', 'edit']), P('reports', 'Service reports', ['view', 'export']),
    ],
    roles: { admin: 'Service admin', manager: 'Service manager', member: 'Field technician', viewer: 'Viewer' },
    holders: { 'u-thinh': 'admin', 'u-quan': 'manager', 'u-hieu': 'member', 'u-long': 'member', 'u-nam': 'member', 'u-minh': 'viewer', 'u-trang': 'viewer' },
  },
  logistics: {
    meta: { name: 'Logistics', description: 'Warehouse lots, FEFO picking, cycle counts, load planning and e-POD', icon: Truck, color: '#8a5a2b', seats: 30 },
    resources: [
      P('dashboard', 'Overview', VIEW), P('stock', 'Stock and lots', ['view', 'create', 'edit']), P('picking', 'Picking', ['view', 'edit']),
      P('counts', 'Cycle counts', ['view', 'edit', 'approve']), P('transport', 'Transport', ['view', 'edit']),
    ],
    roles: { admin: 'Logistics admin', manager: 'Logistics manager', member: 'Warehouse / driver', viewer: 'Viewer' },
    holders: { 'u-thinh': 'admin', 'u-quan': 'manager', 'u-nam': 'member', 'u-long': 'member', 'u-hieu': 'member', 'u-minh': 'viewer', 'u-trang': 'viewer' },
  },
  marketing: {
    meta: { name: 'Marketing', description: 'Leads and scoring, segments, campaigns, ROI and attribution', icon: Megaphone, color: '#b0457a', seats: 20 },
    resources: [
      P('dashboard', 'Overview', VIEW), P('leads', 'Leads and scoring', ['view', 'create', 'edit']), P('segments', 'Segments', ['view', 'create', 'edit']),
      P('campaigns', 'Campaigns', ['view', 'create', 'edit', 'approve']), P('reports', 'ROI and attribution', ['view', 'export']),
    ],
    roles: { admin: 'Marketing admin', manager: 'Marketing manager', member: 'Marketer', viewer: 'Viewer' },
    holders: { 'u-thinh': 'admin', 'u-trang': 'manager', 'u-minh': 'member', 'u-hieu': 'viewer', 'u-quan': 'viewer', 'u-bao': 'viewer' },
  },
  insight: {
    meta: { name: 'Insight (BI)', description: 'Executive dashboard, KPIs, drill-down, forecast, risk scores and ETL', icon: BarChart3, color: '#3d5a99', seats: 20 },
    resources: [
      P('dashboard', 'Executive dashboard', VIEW), P('kpis', 'KPI scorecard', ['view', 'export']), P('explore', 'Drill-down', VIEW), P('forecast', 'Forecast and anomalies', ['view', 'export']),
      P('risk', 'Customer risk', ['view', 'export']), P('etl', 'Data pipeline', ['view', 'edit']),
    ],
    roles: { admin: 'BI admin', manager: 'BI analyst lead', member: 'Analyst', viewer: 'Viewer' },
    holders: { 'u-minh': 'viewer', 'u-thinh': 'admin', 'u-trang': 'manager', 'u-quan': 'member', 'u-bao': 'viewer', 'u-hieu': 'viewer' },
  },
  controlling: {
    meta: { name: 'Controlling', description: 'Cost centres, budgets, allocation, profitability and product costing', icon: Wallet, color: '#7a6a2e', seats: 15 },
    resources: [
      P('dashboard', 'Overview', VIEW), P('budget', 'Budgets', ['view', 'create', 'edit', 'approve']), P('postings', 'Cost postings', ['view', 'create']),
      P('allocation', 'Allocation', ['view', 'edit']), P('copa', 'Profitability', ['view', 'export']), P('costing', 'Product costing', ['view', 'edit']),
    ],
    roles: { admin: 'Controller', manager: 'Finance manager', member: 'Cost centre owner', viewer: 'Viewer' },
    holders: { 'u-thinh': 'admin', 'u-trang': 'admin', 'u-minh': 'viewer', 'u-quan': 'member', 'u-nam': 'member', 'u-long': 'member', 'u-hieu': 'member', 'u-bao': 'viewer' },
  },
};

const allOf = (res) => Object.fromEntries(res.map((r) => [r.id, [...r.actions]]));
const pickOf = (res, fn) => Object.fromEntries(res.map((r) => [r.id, r.actions.filter((a) => fn(r.id, a))]).filter(([, a]) => a.length));

export const EXTRA_MODULES = Object.entries(EXTRA).map(([id, x]) => ({ id, ...x.meta, built: true, enabled: true }));
export const EXTRA_PERMISSIONS = Object.fromEntries(Object.entries(EXTRA).map(([id, x]) => [id, x.resources]));
export const EXTRA_ROLES = Object.entries(EXTRA).flatMap(([id, x]) => {
  const mk = (k, description, scope, permissions) => ({ id: `${id}-${k}`, module: id, name: x.roles[k], description, scope, builtIn: true, permissions });
  return [
    mk('admin', `Everything in ${x.meta.name}, including settings.`, 'all', allOf(x.resources)),
    mk('manager', `Plans and approves in ${x.meta.name}; no settings.`, 'all', pickOf(x.resources, (r, a) => a !== 'manage')),
    mk('member', `Does the daily work in ${x.meta.name}: creates and edits records.`, 'all', pickOf(x.resources, (r, a) => ['view', 'create', 'edit', 'report', 'assign'].includes(a))),
    mk('viewer', `Read-only in ${x.meta.name}.`, 'all', pickOf(x.resources, (r, a) => a === 'view')),
  ];
});
/** Adds the new modules' roles to the demo users */
export function grantExtra(users) {
  for (const [id, x] of Object.entries(EXTRA)) {
    for (const [uid, k] of Object.entries(x.holders)) {
      const u = users.find((y) => y.id === uid);
      if (u) u.access = { ...u.access, [id]: `${id}-${k}` };
    }
  }
}
