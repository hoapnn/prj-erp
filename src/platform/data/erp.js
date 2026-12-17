// Organisation-wide (ERP) directory: modules, departments, users, roles, security, audit.
// The CRM is one module; its owners/assignees are ERP users (ids 'ava', 'marcus', 'lena', 'diego' are reused by CRM data).
import { demoAt } from '../clock';
import { EXTRA_MODULES, EXTRA_PERMISSIONS, EXTRA_ROLES, grantExtra } from './extra';
import { Boxes, FileText, FolderKanban, Handshake, Landmark, Laptop, ShieldCheck, ShoppingBag, ShoppingCart, Users } from 'lucide-react';

export const ORG = { name: 'Vạn Vật Số', domain: 'vanvatso.vn', plan: 'Enterprise', timezone: 'Asia/Ho_Chi_Minh', defaultLocale: 'en' };

// built: the module has screens in this app. Other modules are part of the ERP but ship separately.
export const MODULES = [
  { id: 'crm', name: 'CRM', description: 'Contacts, deals, inbox and sales reports', icon: Handshake, color: '#1f7d52', built: true, enabled: true, seats: 30 },
  { id: 'admin', name: 'Administration', description: 'Users, organization, roles and security', icon: ShieldCheck, color: '#3f4bb8', built: true, enabled: true, seats: null },
  { id: 'sales', name: 'Sales', description: 'Orders from won deals, deliveries and the price list', icon: ShoppingBag, color: '#2c5a8f', built: true, enabled: true, seats: 20 },
  { id: 'hr', name: 'People & HR', description: 'People, leave, attendance and payroll', icon: Users, color: '#b8572a', built: true, enabled: true, seats: 60 },
  { id: 'finance', name: 'Finance', description: 'Invoices, receivables and payments', icon: Landmark, color: '#0f6b8a', built: true, enabled: true, seats: 10 },
  { id: 'inventory', name: 'Inventory', description: 'Items, stock moves, warehouses', icon: Boxes, color: '#7a5a12', built: true, enabled: true, seats: 10 },
  { id: 'procurement', name: 'Purchasing', description: 'Requests, purchase orders, vendors', icon: ShoppingCart, color: '#8a3b78', built: true, enabled: true, seats: 10 },
  { id: 'projects', name: 'Projects', description: 'Projects, tasks, timesheets', icon: FolderKanban, color: '#5a46b8', built: true, enabled: true, seats: 40 },
  { id: 'docs', name: 'Documents', description: 'Folders, files, versions, sharing and reviews', icon: FileText, color: '#4a5563', built: true, enabled: true, seats: 60 },
  { id: 'assets', name: 'Assets', description: 'Fixed assets, tools and subscriptions held by people', icon: Laptop, color: '#2f6f73', built: true, enabled: true, seats: 30 },
  ...EXTRA_MODULES,
];

// What can be granted, per module. Actions are checked with can(module, resource, action).
export const PERMISSIONS = {
  crm: [
    { id: 'dashboard', label: 'Dashboard', actions: ['view'] },
    { id: 'contacts', label: 'Contacts', actions: ['view', 'create', 'edit', 'delete', 'export'] },
    { id: 'companies', label: 'Companies', actions: ['view', 'create', 'edit'] },
    { id: 'deals', label: 'Deals', actions: ['view', 'create', 'edit', 'delete', 'export', 'approve'] },
    { id: 'quotes', label: 'Quotes', actions: ['view', 'create', 'edit', 'delete', 'export'] },
    { id: 'tasks', label: 'Tasks', actions: ['view', 'create', 'edit', 'delete'] },
    { id: 'inbox', label: 'Inbox', actions: ['view', 'reply', 'assign', 'close'] },
    { id: 'calendar', label: 'Calendar', actions: ['view'] },
    { id: 'reports', label: 'Reports', actions: ['view', 'export'] },
    { id: 'channels', label: 'Channels', actions: ['view', 'manage'] },
    { id: 'settings', label: 'CRM settings', actions: ['view', 'manage'] },
  ],
  admin: [
    { id: 'users', label: 'Users', actions: ['view', 'invite', 'edit', 'suspend', 'delete', 'impersonate'] },
    { id: 'org', label: 'Organization', actions: ['view', 'edit'] },
    { id: 'roles', label: 'Roles & permissions', actions: ['view', 'edit'] },
    { id: 'modules', label: 'Modules & licenses', actions: ['view', 'manage'] },
    { id: 'security', label: 'Security & sign-in', actions: ['view', 'manage'] },
    { id: 'audit', label: 'Audit log', actions: ['view', 'export'] },
    { id: 'access', label: 'Access review', actions: ['view', 'export'] },
    { id: 'mdm', label: 'Master data quality', actions: ['view', 'export'] },
  ],
  sales: [
    { id: 'dashboard', label: 'Dashboard', actions: ['view'] },
    { id: 'orders', label: 'Sales orders', actions: ['view', 'create', 'edit', 'delete', 'export'] },
    { id: 'deliveries', label: 'Deliveries', actions: ['view', 'create', 'edit'] },
    { id: 'products', label: 'Price list', actions: ['view', 'edit'] },
    { id: 'customers', label: 'Customers', actions: ['view'] },
    { id: 'reports', label: 'Sales reports', actions: ['view', 'export'] },
    { id: 'returns', label: 'Sales returns', actions: ['view', 'create'] },
    { id: 'contracts', label: 'Sales contracts', actions: ['view', 'create'] },
    { id: 'tickets', label: 'Service tickets', actions: ['view', 'create'] },
  ],
  hr: [
    { id: 'dashboard', label: 'Overview', actions: ['view'] },
    { id: 'employees', label: 'Employees', actions: ['view', 'create', 'edit', 'delete'] },
    { id: 'leave', label: 'Leave', actions: ['view', 'create', 'approve'] },
    { id: 'attendance', label: 'Attendance', actions: ['view', 'create', 'edit'] },
    { id: 'payroll', label: 'Payroll', actions: ['view', 'edit', 'approve'] },
    { id: 'reports', label: 'HR reports', actions: ['view', 'export'] },
  ],
  finance: [
    { id: 'dashboard', label: 'Dashboard', actions: ['view'] },
    { id: 'invoices', label: 'Invoices', actions: ['view', 'create', 'edit', 'delete'] },
    { id: 'payments', label: 'Payments', actions: ['view', 'create', 'delete'] },
    { id: 'receivables', label: 'Receivables', actions: ['view', 'export'] },
    { id: 'payables', label: 'Payables', actions: ['view', 'create', 'export'] },
    { id: 'reports', label: 'Finance reports', actions: ['view', 'export'] },
    { id: 'ledger', label: 'General ledger', actions: ['view', 'create', 'approve', 'export'] },
    { id: 'accounts', label: 'Chart of accounts', actions: ['view', 'edit'] },
    { id: 'periods', label: 'Fiscal years and periods', actions: ['view', 'manage'] },
    { id: 'einvoice', label: 'E-invoices', actions: ['view', 'edit'] },
    { id: 'approvals', label: 'Approvals', actions: ['view', 'approve'] },
    { id: 'bank', label: 'Bank reconciliation', actions: ['view', 'edit'] },
    { id: 'fx', label: 'Exchange rates', actions: ['view', 'edit'] },
    { id: 'org', label: 'Entities and branches', actions: ['view', 'manage'] },
    { id: 'taxes', label: 'Tax rates', actions: ['view', 'manage'] },
    { id: 'imports', label: 'Import Center', actions: ['view', 'manage'] },
  ],
  inventory: [
    { id: 'dashboard', label: 'Overview', actions: ['view'] },
    { id: 'items', label: 'Items', actions: ['view', 'create', 'edit', 'delete'] },
    { id: 'stock', label: 'Stock moves', actions: ['view', 'create', 'approve'] },
    { id: 'warehouses', label: 'Warehouses', actions: ['view', 'edit'] },
    { id: 'reports', label: 'Reports', actions: ['view', 'export'] },
  ],
  procurement: [
    { id: 'dashboard', label: 'Overview', actions: ['view'] },
    { id: 'requests', label: 'Purchase requests', actions: ['view', 'create', 'approve'] },
    { id: 'orders', label: 'Purchase orders', actions: ['view', 'create', 'edit', 'approve'] },
    { id: 'receipts', label: 'Goods receipts', actions: ['view', 'create'] },
    { id: 'bills', label: 'Vendor bills', actions: ['view', 'create'] },
    { id: 'vendors', label: 'Vendors', actions: ['view', 'create', 'edit'] },
    { id: 'reports', label: 'Reports', actions: ['view', 'export'] },
    { id: 'settings', label: 'Purchasing settings', actions: ['view', 'manage'] },
  ],
  projects: [
    { id: 'dashboard', label: 'Overview', actions: ['view'] },
    { id: 'projects', label: 'Projects', actions: ['view', 'create', 'edit', 'delete'] },
    { id: 'tasks', label: 'Tasks', actions: ['view', 'create', 'edit', 'delete'] },
    { id: 'timesheets', label: 'Timesheets', actions: ['view', 'create', 'approve'] },
    { id: 'budget', label: 'Budget & costs', actions: ['view', 'edit'] },
    { id: 'reports', label: 'Reports', actions: ['view', 'export'] },
    { id: 'settings', label: 'Projects settings', actions: ['view', 'manage'] },
  ],
  docs: [
    { id: 'dashboard', label: 'Overview', actions: ['view'] },
    { id: 'documents', label: 'Documents', actions: ['view', 'create', 'edit', 'delete', 'share'] },
    { id: 'folders', label: 'Folders', actions: ['view', 'manage'] },
    { id: 'approvals', label: 'Reviews', actions: ['view', 'create', 'approve'] },
    { id: 'reports', label: 'Reports', actions: ['view', 'export'] },
  ],
  assets: [
    { id: 'dashboard', label: 'Overview', actions: ['view'] },
    { id: 'assets', label: 'Assets & tools', actions: ['view', 'create', 'edit', 'delete', 'assign', 'export'] },
    { id: 'subscriptions', label: 'Subscriptions', actions: ['view', 'create', 'edit', 'delete', 'assign'] },
    { id: 'requests', label: 'Requests', actions: ['view', 'create', 'approve'] },
    { id: 'maintenance', label: 'Maintenance', actions: ['view', 'create', 'edit'] },
    { id: 'counts', label: 'Stock counts', actions: ['view', 'create', 'approve'] },
    { id: 'disposals', label: 'Disposals', actions: ['view', 'create', 'approve'] },
    { id: 'depreciation', label: 'Depreciation & period close', actions: ['view', 'manage'] },
    { id: 'reports', label: 'Reports', actions: ['view', 'export'] },
    { id: 'settings', label: 'Assets settings', actions: ['view', 'manage'] },
  ],
  ...EXTRA_PERMISSIONS,
};

// Data scope: which records a role sees.
//   own        – records the user owns or is assigned to
//   team       – records owned by anyone in the user's team (their own department node)
//   department – records owned by anyone under the user's top-level department
//   all        – every record in the organization
export const SCOPES = ['own', 'team', 'department', 'all'];

const all = (module) => Object.fromEntries(PERMISSIONS[module].map((r) => [r.id, [...r.actions]]));
const pick = (module, fn) => Object.fromEntries(PERMISSIONS[module].map((r) => [r.id, r.actions.filter((a) => fn(r.id, a))]).filter(([, acts]) => acts.length));

const CRM_ROLES = [
  { id: 'crm-admin', module: 'crm', name: 'CRM admin', description: 'Everything in the CRM, including channels and settings.', scope: 'all', builtIn: true, permissions: all('crm') },
  {
    id: 'sales-manager', module: 'crm', name: 'Sales manager', description: 'Runs the sales department: all records in the department, reports and exports.', scope: 'department', builtIn: true,
    permissions: pick('crm', (r, a) => !(r === 'channels' && a === 'manage') && !(r === 'settings' && a === 'manage')),
  },
  {
    id: 'team-lead', module: 'crm', name: 'Team lead', description: 'Works the team’s pipeline and inbox; can reassign within the team.', scope: 'team', builtIn: true,
    permissions: pick('crm', (r, a) => !['channels', 'settings'].includes(r) && !(a === 'delete' && r === 'deals') && a !== 'approve'),
  },
  {
    id: 'sales-rep', module: 'crm', name: 'Sales rep', description: 'Own contacts, deals, tasks and conversations.', scope: 'own', builtIn: true,
    permissions: pick('crm', (r, a) => ['dashboard', 'calendar'].includes(r) || (['contacts', 'companies', 'deals', 'quotes'].includes(r) && ['view', 'create', 'edit'].includes(a)) || r === 'tasks' || (r === 'inbox' && a !== 'assign') || (r === 'reports' && a === 'view')),
  },
  {
    id: 'support-agent', module: 'crm', name: 'Support agent', description: 'Answers the shared inbox; reads contacts and tasks, no pipeline.', scope: 'team', builtIn: true,
    permissions: pick('crm', (r, a) => r === 'inbox' || r === 'calendar' || (r === 'contacts' && ['view', 'edit'].includes(a)) || (r === 'companies' && a === 'view') || (r === 'tasks' && a !== 'delete')),
  },
  { id: 'crm-viewer', module: 'crm', name: 'Viewer', description: 'Read-only access to every CRM page except channels and settings.', scope: 'all', builtIn: true, permissions: pick('crm', (r, a) => a === 'view' && !['channels', 'settings'].includes(r)) },
];

const ADMIN_ROLES = [
  { id: 'org-admin', module: 'admin', name: 'Organization admin', description: 'Full control of users, structure, roles, modules and security.', scope: 'all', builtIn: true, permissions: all('admin') },
  {
    id: 'user-manager', module: 'admin', name: 'User manager', description: 'Onboards and offboards people and keeps the org chart current.', scope: 'all', builtIn: true,
    permissions: pick('admin', (r, a) => (r === 'users' && !['delete', 'impersonate'].includes(a)) || r === 'org' || (['roles', 'modules', 'audit'].includes(r) && a === 'view')),
  },
  { id: 'auditor', module: 'admin', name: 'Auditor', description: 'Read-only access to every admin page and the audit log export.', scope: 'all', builtIn: true, permissions: pick('admin', (r, a) => a === 'view' || (['audit', 'access'].includes(r) && a === 'export')) },
];

// Documents keeps the ids people already hold. What a person sees is decided per document (owner, sharing with
// people, departments, roles or everyone); the role's scope adds documents owned in the department (manager) or all
// of them (admin). Managers and admins approve reviews.
const DOCS_ROLES = [
  { id: 'docs-admin', module: 'docs', name: 'Documents admin', description: 'Every document and folder, whoever shared it; approves reviews.', scope: 'all', builtIn: true, permissions: all('docs') },
  { id: 'docs-manager', module: 'docs', name: 'Manager', description: 'Documents owned in their department, folders and sharing; approves reviews.', scope: 'department', builtIn: true, permissions: all('docs') },
  { id: 'docs-member', module: 'docs', name: 'Member', description: 'Their own documents and what is shared with them; uploads, shares and asks for reviews.', scope: 'own', builtIn: true, permissions: { dashboard: ['view'], documents: ['view', 'create', 'edit', 'share'], folders: ['view'], approvals: ['view', 'create'] } },
  { id: 'docs-viewer', module: 'docs', name: 'Viewer', description: 'Read-only: documents shared with them.', scope: 'own', builtIn: true, permissions: pick('docs', (r, a) => a === 'view') },
];
// Assets: asset managers see the whole register and hand things out; accountants close periods and approve
// disposals; department heads see what their department holds and approve its requests; everyone else sees what
// they hold and asks for what they need.
const ASSET_ROLES = [
  { id: 'assets-admin', module: 'assets', name: 'Assets admin', description: 'Everything in Assets, including settings and disposals.', scope: 'all', builtIn: true, permissions: all('assets') },
  { id: 'assets-manager', module: 'assets', name: 'Asset manager', description: 'Registers, hands out and takes back assets and seats; maintenance and counts.', scope: 'all', builtIn: true, permissions: pick('assets', (r, a) => !(r === 'settings' && a === 'manage') && !(r === 'depreciation' && a === 'manage') && !(r === 'disposals' && a === 'approve')) },
  { id: 'assets-accountant', module: 'assets', name: 'Accountant', description: 'Reads the whole register, closes periods, approves disposals, exports reports.', scope: 'all', builtIn: true, permissions: pick('assets', (r, a) => a === 'view' || a === 'export' || (r === 'depreciation' && a === 'manage') || (r === 'disposals' && a === 'approve')) },
  { id: 'assets-lead', module: 'assets', name: 'Department head', description: 'What the department holds; approves its requests.', scope: 'department', builtIn: true, permissions: { dashboard: ['view'], assets: ['view'], subscriptions: ['view'], requests: ['view', 'create', 'approve'], maintenance: ['view'], reports: ['view'] } },
  { id: 'assets-member', module: 'assets', name: 'Employee', description: 'What they hold; confirms handovers and asks for assets or seats.', scope: 'own', builtIn: true, permissions: { dashboard: ['view'], assets: ['view'], subscriptions: ['view'], requests: ['view', 'create'] } },
  { id: 'assets-viewer', module: 'assets', name: 'Viewer', description: 'Read-only: the whole register.', scope: 'all', builtIn: true, permissions: pick('assets', (r, a) => a === 'view') },
];
// Inventory is company-wide, so every role sees all warehouses; scope only narrows who may act.
const INV_ROLES = [
  { id: 'inventory-admin', module: 'inventory', name: 'Inventory admin', description: 'Everything in Inventory, including warehouses.', scope: 'all', builtIn: true, permissions: all('inventory') },
  { id: 'inventory-manager', module: 'inventory', name: 'Warehouse manager', description: 'Items, receipts, issues, transfers; approves stock counts.', scope: 'all', builtIn: true, permissions: { items: ['view', 'create', 'edit'], stock: ['view', 'create', 'approve'], warehouses: ['view', 'edit'], reports: ['view', 'export'] } },
  { id: 'inventory-member', module: 'inventory', name: 'Warehouse clerk', description: 'Records receipts, issues and transfers; proposes stock counts.', scope: 'all', builtIn: true, permissions: { items: ['view', 'create', 'edit'], stock: ['view', 'create'], warehouses: ['view'], reports: ['view'] } },
  { id: 'inventory-viewer', module: 'inventory', name: 'Viewer', description: 'Read-only: stock levels and movements.', scope: 'all', builtIn: true, permissions: pick('inventory', (r, a) => a === 'view') },
];
// Purchasing: everyone works on the company's purchases (scope all), except requesters who see their own requests.
const PROC_ROLES = [
  { id: 'procurement-admin', module: 'procurement', name: 'Purchasing admin', description: 'Everything in Purchasing, including the approval limit.', scope: 'all', builtIn: true, permissions: all('procurement') },
  { id: 'procurement-manager', module: 'procurement', name: 'Purchasing manager', description: 'Approves requests and purchase orders over the limit; buys, receives and records bills.', scope: 'all', builtIn: true, permissions: pick('procurement', (r, a) => !(r === 'settings' && a === 'manage')) },
  { id: 'procurement-member', module: 'procurement', name: 'Buyer', description: 'Turns requests into purchase orders, sends them, receives goods and records vendor bills.', scope: 'all', builtIn: true, permissions: pick('procurement', (r, a) => a !== 'approve' && !(r === 'settings' && a === 'manage')) },
  { id: 'procurement-requester', module: 'procurement', name: 'Requester', description: 'Asks for things to be bought and receives goods at the warehouse.', scope: 'own', builtIn: true, permissions: { dashboard: ['view'], requests: ['view', 'create'], orders: ['view'], receipts: ['view', 'create'], vendors: ['view'] } },
  { id: 'procurement-viewer', module: 'procurement', name: 'Viewer', description: 'Read-only: requests, purchase orders, receipts and bills.', scope: 'all', builtIn: true, permissions: pick('procurement', (r, a) => a === 'view') },
];
// Projects keeps the ids people already hold. Managers run every project (scope all); members see the projects
// they are on (scope own = manager or member of the project) and never the money.
const PROJ_ROLES = [
  { id: 'projects-admin', module: 'projects', name: 'Projects admin', description: 'Everything in Projects, including the default hourly cost.', scope: 'all', builtIn: true, permissions: all('projects') },
  { id: 'projects-manager', module: 'projects', name: 'Project manager', description: 'Plans projects, assigns work, approves timesheets and follows budgets.', scope: 'all', builtIn: true, permissions: pick('projects', (r, a) => !(r === 'settings' && a === 'manage')) },
  { id: 'projects-member', module: 'projects', name: 'Member', description: 'Works on the projects they are on: tasks and their own timesheet.', scope: 'own', builtIn: true, permissions: { dashboard: ['view'], projects: ['view'], tasks: ['view', 'create', 'edit'], timesheets: ['view', 'create'] } },
  { id: 'projects-viewer', module: 'projects', name: 'Viewer', description: 'Read-only: projects, tasks, timesheets and budgets.', scope: 'all', builtIn: true, permissions: pick('projects', (r, a) => a === 'view') },
];
// HR keeps the ids people already hold. Visibility: HR roles see everyone, a team lead sees their reporting
// line, employees see themselves. Pay is only visible to HR (payroll edit) and to the employee.
const HR_ROLES = [
  { id: 'hr-admin', module: 'hr', name: 'HR admin', description: 'Everything in HR: records, pay, payroll runs and rules.', scope: 'all', builtIn: true, permissions: all('hr') },
  { id: 'hr-manager', module: 'hr', name: 'Executive', description: 'Sees every employee, approves leave and signs off payroll. Cannot change records.', scope: 'all', builtIn: true, permissions: { dashboard: ['view'], employees: ['view'], leave: ['view', 'create', 'approve'], attendance: ['view', 'create'], payroll: ['view', 'approve'], reports: ['view', 'export'] } },
  { id: 'hr-lead', module: 'hr', name: 'Team lead', description: 'Sees their reporting line and approves their leave.', scope: 'team', builtIn: true, permissions: { dashboard: ['view'], employees: ['view'], leave: ['view', 'create', 'approve'], attendance: ['view', 'create'], payroll: ['view'], reports: ['view'] } },
  { id: 'hr-member', module: 'hr', name: 'HR specialist', description: 'Maintains records and attendance; approves leave. No payroll runs.', scope: 'all', builtIn: true, permissions: { dashboard: ['view'], employees: ['view', 'create', 'edit'], leave: ['view', 'create', 'approve'], attendance: ['view', 'create', 'edit'], payroll: ['view'], reports: ['view', 'export'] } },
  { id: 'hr-viewer', module: 'hr', name: 'Viewer', description: 'Read-only: people, leave and attendance.', scope: 'all', builtIn: true, permissions: { dashboard: ['view'], employees: ['view'], leave: ['view'], attendance: ['view'], reports: ['view'] } },
  { id: 'hr-self', module: 'hr', name: 'Employee self-service', description: 'Own profile, leave, check-in and payslips.', scope: 'own', builtIn: true, permissions: { dashboard: ['view'], employees: ['view'], leave: ['view', 'create'], attendance: ['view', 'create'], payroll: ['view'] } },
];

// Sales has its own ids (the CRM already uses sales-manager / sales-rep)
const SALES_ROLES = [
  { id: 'so-admin', module: 'sales', name: 'Sales admin', description: 'Everything in Sales, including the price list.', scope: 'all', builtIn: true, permissions: all('sales') },
  { id: 'so-manager', module: 'sales', name: 'Sales manager', description: 'All orders and deliveries in the department; edits the price list.', scope: 'department', builtIn: true, permissions: pick('sales', (r, a) => a !== 'delete') },
  { id: 'so-member', module: 'sales', name: 'Order desk', description: 'Creates and confirms their own orders, ships deliveries.', scope: 'own', builtIn: true, permissions: pick('sales', (r, a) => (r === 'products' ? a === 'view' : ['view', 'create', 'edit'].includes(a))) },
  { id: 'so-viewer', module: 'sales', name: 'Viewer', description: 'Read-only, every order.', scope: 'all', builtIn: true, permissions: pick('sales', (r, a) => a === 'view') },
];

// Finance keeps the ids people already hold (finance-admin, …); an accountant works on every customer
const FINANCE_ROLES = [
  { id: 'finance-admin', module: 'finance', name: 'Finance admin', description: 'Everything in Finance, including voiding and deleting.', scope: 'all', builtIn: true, permissions: all('finance') },
  { id: 'finance-manager', module: 'finance', name: 'Finance manager', description: 'Issues invoices and records payments for every customer; no deleting.', scope: 'all', builtIn: true, permissions: pick('finance', (r, a) => a !== 'delete') },
  { id: 'finance-member', module: 'finance', name: 'Accountant', description: 'Creates invoices and records payments.', scope: 'all', builtIn: true, permissions: pick('finance', (r, a) => ['view', 'create', 'edit'].includes(a)) },
  { id: 'finance-viewer', module: 'finance', name: 'Viewer', description: 'Read-only: invoices, payments and what customers owe.', scope: 'all', builtIn: true, permissions: pick('finance', (r, a) => a === 'view') },
];

export const ROLES = [...CRM_ROLES, ...ADMIN_ROLES, ...SALES_ROLES, ...FINANCE_ROLES, ...HR_ROLES, ...INV_ROLES, ...PROC_ROLES, ...PROJ_ROLES, ...DOCS_ROLES, ...ASSET_ROLES, ...EXTRA_ROLES];

// Org chart. parent: null = top level under the company.
export const DEPARTMENTS = [
  { id: 'd-exec', name: 'Executive Office', parent: null, head: 'u-minh', code: 'EXEC', location: 'Ho Chi Minh City' },
  { id: 'd-sales', name: 'Sales', parent: 'd-exec', head: 'ava', code: 'SAL', location: 'Ho Chi Minh City' },
  { id: 'd-sales-hcm', name: 'Sales · Ho Chi Minh City', parent: 'd-sales', head: 'marcus', code: 'SAL-HCM', location: 'Ho Chi Minh City' },
  { id: 'd-sales-hn', name: 'Sales · Hanoi', parent: 'd-sales', head: 'lena', code: 'SAL-HN', location: 'Hanoi' },
  { id: 'd-cs', name: 'Customer Success', parent: 'd-exec', head: 'u-khoa', code: 'CS', location: 'Ho Chi Minh City' },
  { id: 'd-marketing', name: 'Marketing', parent: 'd-exec', head: 'u-vy', code: 'MKT', location: 'Ho Chi Minh City' },
  { id: 'd-eng', name: 'Engineering', parent: 'd-exec', head: 'u-bao', code: 'ENG', location: 'Ho Chi Minh City' },
  { id: 'd-it', name: 'IT & Security', parent: 'd-eng', head: 'u-long', code: 'IT', location: 'Ho Chi Minh City' },
  { id: 'd-product', name: 'Product', parent: 'd-exec', head: 'u-mai', code: 'PRD', location: 'Hanoi' },
  { id: 'd-finance', name: 'Finance & Accounting', parent: 'd-exec', head: 'u-trang', code: 'FIN', location: 'Ho Chi Minh City' },
  { id: 'd-hr', name: 'People & HR', parent: 'd-exec', head: 'u-han', code: 'HR', location: 'Ho Chi Minh City' },
  { id: 'd-ops', name: 'Operations & Purchasing', parent: 'd-exec', head: 'u-thinh', code: 'OPS', location: 'Binh Duong' },
];

const D = (n) => demoAt('14:00') - n * 3600e3; // hours before the demo's "now" (14:00)
const base = { hr: 'hr-self', docs: 'docs-member', assets: 'assets-member' };

// status: active | invited | suspended. Times are epoch ms.
export const USERS = [
  { id: 'u-minh', name: 'Nguyễn Hoàng Minh', email: 'minh.nguyen@vanvatso.vn', title: 'Chief Executive Officer', dept: 'd-exec', manager: null, status: 'active', mfa: true, lastActive: D(2), joined: '2019-03-01', location: 'Ho Chi Minh City', access: { sales: 'so-viewer', ...base, crm: 'crm-viewer', admin: 'auditor', finance: 'finance-viewer', hr: 'hr-manager', projects: 'projects-viewer' } },
  { id: 'ava', name: 'Ava Patel', email: 'ava.patel@vanvatso.vn', title: 'Head of Sales', dept: 'd-sales', manager: 'u-minh', status: 'active', mfa: true, lastActive: D(0), joined: '2021-06-14', location: 'Ho Chi Minh City', owner: true, access: { sales: 'so-admin', ...base, crm: 'crm-admin', admin: 'org-admin', projects: 'projects-member', finance: 'finance-viewer' } },
  { id: 'marcus', name: 'Marcus Chen', email: 'marcus.chen@vanvatso.vn', title: 'Sales Team Lead', dept: 'd-sales-hcm', manager: 'ava', status: 'active', mfa: true, lastActive: D(1), joined: '2022-02-07', location: 'Ho Chi Minh City', access: { sales: 'so-manager', ...base, crm: 'team-lead' } },
  { id: 'lena', name: 'Lena Okafor', email: 'lena.okafor@vanvatso.vn', title: 'Account Executive', dept: 'd-sales-hn', manager: 'ava', status: 'active', mfa: true, lastActive: D(0.5), joined: '2023-01-09', location: 'Hanoi', access: { sales: 'so-member', ...base, crm: 'sales-rep' } },
  { id: 'diego', name: 'Diego Ruiz', email: 'diego.ruiz@vanvatso.vn', title: 'Account Executive', dept: 'd-sales-hcm', manager: 'marcus', status: 'active', mfa: false, lastActive: D(3), joined: '2023-08-21', location: 'Ho Chi Minh City', access: { sales: 'so-member', ...base, crm: 'sales-rep' } },
  { id: 'u-qanh', name: 'Phạm Quỳnh Anh', email: 'quynhanh.pham@vanvatso.vn', title: 'Sales Development Rep', dept: 'd-sales-hn', manager: 'lena', status: 'invited', mfa: false, lastActive: null, joined: '2026-11-20', location: 'Hanoi', access: { ...base, crm: 'sales-rep' } },
  { id: 'u-huy', name: 'Trịnh Gia Huy', email: 'giahuy.trinh@vanvatso.vn', title: 'Account Executive', dept: 'd-sales-hcm', manager: 'marcus', status: 'suspended', mfa: true, lastActive: D(24 * 19), joined: '2022-10-03', location: 'Ho Chi Minh City', access: { ...base, crm: 'sales-rep' } },
  { id: 'u-khoa', name: 'Đặng Minh Khoa', email: 'khoa.dang@vanvatso.vn', title: 'Customer Success Lead', dept: 'd-cs', manager: 'u-minh', status: 'active', mfa: true, lastActive: D(1), joined: '2021-11-15', location: 'Ho Chi Minh City', access: { ...base, crm: 'support-agent', projects: 'projects-member' } },
  { id: 'u-linh', name: 'Ngô Thùy Linh', email: 'linh.ngo@vanvatso.vn', title: 'Support Specialist', dept: 'd-cs', manager: 'u-khoa', status: 'active', mfa: true, lastActive: D(0.2), joined: '2024-04-01', location: 'Ho Chi Minh City', access: { ...base, crm: 'support-agent' } },
  { id: 'u-tuan', name: 'Đỗ Anh Tuấn', email: 'tuan.do@vanvatso.vn', title: 'Support Specialist', dept: 'd-cs', manager: 'u-khoa', status: 'active', mfa: false, lastActive: D(5), joined: '2025-02-17', location: 'Hanoi', access: { ...base, crm: 'support-agent' } },
  { id: 'u-vy', name: 'Lê Thảo Vy', email: 'vy.le@vanvatso.vn', title: 'Marketing Lead', dept: 'd-marketing', manager: 'u-minh', status: 'active', mfa: true, lastActive: D(4), joined: '2022-05-23', location: 'Ho Chi Minh City', access: { ...base, crm: 'crm-viewer', projects: 'projects-manager' } },
  { id: 'u-ngoc', name: 'Lâm Bảo Ngọc', email: 'ngoc.lam@vanvatso.vn', title: 'Content Marketer', dept: 'd-marketing', manager: 'u-vy', status: 'active', mfa: false, lastActive: D(26), joined: '2025-07-01', location: 'Ho Chi Minh City', access: { ...base, projects: 'projects-member' } },
  { id: 'u-bao', name: 'Trần Quốc Bảo', email: 'bao.tran@vanvatso.vn', title: 'Chief Technology Officer', dept: 'd-eng', manager: 'u-minh', status: 'active', mfa: true, lastActive: D(6), joined: '2019-03-01', location: 'Ho Chi Minh City', access: { ...base, admin: 'auditor', projects: 'projects-admin' } },
  { id: 'u-long', name: 'Vũ Hải Long', email: 'long.vu@vanvatso.vn', title: 'IT Administrator', dept: 'd-it', manager: 'u-bao', status: 'active', mfa: true, lastActive: D(0.1), joined: '2020-09-14', location: 'Ho Chi Minh City', access: { ...base, admin: 'org-admin', crm: 'crm-admin', docs: 'docs-admin' } },
  { id: 'u-nam', name: 'Hoàng Phúc Nam', email: 'nam.hoang@vanvatso.vn', title: 'Software Engineer', dept: 'd-eng', manager: 'u-bao', status: 'active', mfa: true, lastActive: D(2), joined: '2024-01-08', location: 'Ho Chi Minh City', access: { ...base, projects: 'projects-member' } },
  { id: 'u-mai', name: 'Lý Tuyết Mai', email: 'mai.ly@vanvatso.vn', title: 'Product Manager', dept: 'd-product', manager: 'u-minh', status: 'active', mfa: true, lastActive: D(8), joined: '2023-03-20', location: 'Hanoi', access: { ...base, crm: 'crm-viewer', projects: 'projects-manager' } },
  { id: 'u-trang', name: 'Hoàng Thu Trang', email: 'trang.hoang@vanvatso.vn', title: 'Chief Accountant', dept: 'd-finance', manager: 'u-minh', status: 'active', mfa: true, lastActive: D(3), joined: '2020-02-10', location: 'Ho Chi Minh City', access: { sales: 'so-viewer', ...base, finance: 'finance-admin', crm: 'crm-viewer', procurement: 'procurement-manager' } },
  { id: 'u-hieu', name: 'Phạm Minh Hiếu', email: 'hieu.pham@vanvatso.vn', title: 'Accountant', dept: 'd-finance', manager: 'u-trang', status: 'active', mfa: true, lastActive: D(7), joined: '2024-06-03', location: 'Ho Chi Minh City', access: { ...base, finance: 'finance-member' } },
  { id: 'u-son', name: 'Mai Hồng Sơn', email: 'son.mai@vanvatso.vn', title: 'Financial Analyst', dept: 'd-finance', manager: 'u-trang', status: 'invited', mfa: false, lastActive: null, joined: '2026-11-24', location: 'Ho Chi Minh City', access: { ...base, finance: 'finance-viewer', crm: 'crm-viewer' } },
  { id: 'u-han', name: 'Bùi Ngọc Hân', email: 'han.bui@vanvatso.vn', title: 'HR Manager', dept: 'd-hr', manager: 'u-minh', status: 'active', mfa: true, lastActive: D(1.5), joined: '2021-01-04', location: 'Ho Chi Minh City', access: { ...base, hr: 'hr-admin', admin: 'user-manager' } },
  { id: 'u-thu', name: 'Võ Hoài Thu', email: 'thu.vo@vanvatso.vn', title: 'HR Specialist', dept: 'd-hr', manager: 'u-han', status: 'active', mfa: false, lastActive: D(9), joined: '2024-09-09', location: 'Ho Chi Minh City', access: { ...base, hr: 'hr-member' } },
  { id: 'u-thinh', name: 'Phan Đức Thịnh', email: 'thinh.phan@vanvatso.vn', title: 'Operations Manager', dept: 'd-ops', manager: 'u-minh', status: 'active', mfa: true, lastActive: D(12), joined: '2020-07-27', location: 'Binh Duong', access: { sales: 'so-manager', ...base, inventory: 'inventory-admin', procurement: 'procurement-admin' } },
  { id: 'u-quan', name: 'Đinh Văn Quân', email: 'quan.dinh@vanvatso.vn', title: 'Warehouse Lead', dept: 'd-ops', manager: 'u-thinh', status: 'active', mfa: false, lastActive: D(30), joined: '2022-12-12', location: 'Binh Duong', access: { ...base, inventory: 'inventory-member' } },
];
// people who lead a team approve its leave
['ava', 'marcus', 'lena', 'u-khoa', 'u-vy', 'u-bao', 'u-trang', 'u-thinh', 'u-mai'].forEach((id) => {
  const u = USERS.find((x) => x.id === id);
  if (u) u.access = { ...u.access, hr: 'hr-lead' };
});
// Purchasing: the warehouse lead asks for stock, the CEO and accountants follow spending
[['u-quan', 'procurement-requester'], ['u-minh', 'procurement-viewer'], ['u-hieu', 'procurement-viewer']].forEach(([id, role]) => {
  const u = USERS.find((x) => x.id === id);
  if (u) u.access = { ...u.access, procurement: role };
});
// Documents: department heads run their department's documents and approve reviews
['u-minh', 'ava', 'u-han', 'u-trang', 'u-mai', 'u-thinh', 'u-bao', 'u-vy', 'u-khoa'].forEach((id) => {
  const u = USERS.find((x) => x.id === id);
  if (u) u.access = { ...u.access, docs: 'docs-manager' };
});
// Assets: IT and operations run the register, the warehouse lead keeps it, accountants close the periods,
// department heads approve their people's requests
[['u-long', 'assets-admin'], ['u-thinh', 'assets-admin'], ['u-quan', 'assets-manager'], ['u-trang', 'assets-accountant'], ['u-hieu', 'assets-accountant'],
 ['u-minh', 'assets-lead'], ['ava', 'assets-lead'], ['marcus', 'assets-lead'], ['lena', 'assets-lead'], ['u-khoa', 'assets-lead'], ['u-vy', 'assets-lead'], ['u-bao', 'assets-lead'], ['u-mai', 'assets-lead'], ['u-han', 'assets-lead']].forEach(([id, role]) => {
  const u = USERS.find((x) => x.id === id);
  if (u) u.access = { ...u.access, assets: role };
});
// people who see stock levels across the company
['ava', 'marcus', 'u-minh', 'u-trang'].forEach((id) => {
  const u = USERS.find((x) => x.id === id);
  if (u && !u.access.inventory) u.access = { ...u.access, inventory: 'inventory-viewer' };
});

grantExtra(USERS);

export const SECURITY = {
  sso: { enabled: true, provider: 'google', domain: 'vanvatso.vn', enforce: false, autoProvision: true, defaultRoles: { hr: 'hr-self', docs: 'docs-member' } },
  mfa: { policy: 'admins' }, // optional | admins | all
  password: { minLength: 12, requireNumber: true, requireSymbol: true, rotationDays: 0, reuseHistory: 5 },
  session: { idleMinutes: 60, maxHours: 12 },
  ip: { enabled: false, ranges: ['203.0.113.0/24', '198.51.100.24/32'] },
};

const A = (h, actor, action, target, module, meta = '') => ({ id: `a${Math.round(h * 100)}${action}`, at: D(h), actor, action, target, module, meta, ip: actor === 'system' ? '—' : `203.0.113.${(target || '').length * 7 % 250 || 12}` });

// action codes are rendered by the audit page; keep them stable
export const AUDIT = [
  A(0.1, 'u-long', 'auth.login', 'u-long', 'admin', 'Google SSO · Chrome on macOS'),
  A(0.4, 'ava', 'deal.moved', 'Vertex Labs · Product analytics', 'crm', 'Proposal → Won'),
  A(1.2, 'ava', 'channel.connected', 'Messenger', 'crm', 'Page: Vạn Vật Số'),
  A(2.5, 'u-han', 'user.invited', 'u-son', 'admin', 'Finance & Accounting'),
  A(3.0, 'u-han', 'user.access', 'u-son', 'admin', 'CRM → Viewer'),
  A(5.5, 'u-long', 'security.updated', 'MFA policy', 'admin', 'Optional → Required for admins'),
  A(8.0, 'marcus', 'deal.created', 'Granite Construction · Project hub', 'crm', '$41K'),
  A(20, 'u-han', 'user.invited', 'u-qanh', 'admin', 'Sales · Hanoi'),
  A(26, 'u-long', 'role.updated', 'Team lead', 'admin', 'Inbox: + assign'),
  A(30, 'system', 'auth.failed', 'u-quan', 'admin', '3 failed sign-ins from 198.51.100.77'),
  A(49, 'ava', 'contact.exported', '24 contacts', 'crm', 'CSV'),
  A(72, 'u-long', 'module.updated', 'Purchasing', 'admin', 'Disabled'),
  A(24 * 19, 'u-han', 'user.suspended', 'u-huy', 'admin', 'Left the company · deals reassigned to Marcus Chen'),
  A(24 * 20, 'u-long', 'sso.updated', 'Google Workspace', 'admin', 'Domain vanvatso.vn verified'),
];

export const SESSION = { userId: 'ava', viewAs: null };
