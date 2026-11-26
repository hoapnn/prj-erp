// Sample projects for each organization. Clients are customers of the shared partner directory (vvs-k6 Northwind
// Studio …), deals and orders point at the CRM and Sales sample data by id (d16, so1 …). People are users of the
// organization's directory. Today in the demo is Monday 23 Nov 2026, so the current week starts on 2026-11-23.

const T = (id, project, key, title, status, extra = {}) => ({ id, project, key, title, status, priority: 'medium', assignee: null, due: null, estimate: 0, milestone: null, description: '', createdAt: '2026-11-01', doneAt: status === 'done' ? '2026-11-20' : null, ...extra });
const M = (id, project, name, due, done = false) => ({ id, project, name, due, done, doneAt: done ? due : null });
const E = (id, project, task, user, date, hours, status, sheet = null, note = '') => ({ id, project, task, user, date, hours, note, status, sheet });

const PROJECTS = {
  vvs: [
    {
      id: 'vvs-pj1', number: 'DA-2026-0001', code: 'NWS', name: 'Northwind Studio rollout', client: 'vvs-k6', clientName: 'Northwind Studio', deal: 'd16', dealName: 'Studio workspace', orders: ['so1'], bills: [],
      manager: 'u-mai', members: [{ user: 'u-mai', rate: 45 }, { user: 'u-nam', rate: 35 }, { user: 'u-khoa', rate: null }, { user: 'ava', rate: null }],
      status: 'active', start: '2026-10-15', end: '2026-12-18', budget: 18000, description: 'ERP platform for 600 seats: set-up, data migration, training and go-live support.', taskSeq: 9, createdAt: '2026-10-14',
    },
    {
      id: 'vvs-pj2', number: 'DA-2026-0002', code: 'ATL', name: 'Atlas Retail store ops', client: 'vvs-k7', clientName: 'Atlas Retail', deal: 'd18', dealName: 'Store ops rollout', orders: ['so3'], bills: [],
      manager: 'u-mai', members: [{ user: 'u-mai', rate: 45 }, { user: 'u-nam', rate: 35 }, { user: 'u-khoa', rate: null }],
      status: 'active', start: '2026-11-19', end: '2027-01-29', budget: 12000, description: 'CRM add-on for 80 stores, Zalo OA and Messenger integration, migration from the old POS CRM.', taskSeq: 6, createdAt: '2026-11-18',
    },
    {
      id: 'vvs-pj3', number: 'DA-2026-0003', code: 'WEB', name: 'Website relaunch 2027', client: null, clientName: '', deal: null, dealName: '', orders: [], bills: [],
      manager: 'u-vy', members: [{ user: 'u-vy', rate: null }, { user: 'u-ngoc', rate: null }, { user: 'u-nam', rate: 35 }],
      status: 'active', start: '2026-11-02', end: '2026-12-31', budget: 6000, description: 'New vanvatso.vn: positioning, case studies, Vietnamese and English pages.', taskSeq: 6, createdAt: '2026-11-01',
    },
    {
      id: 'vvs-pj4', number: 'DA-2026-0004', code: 'SUM', name: 'Summit Partners onboarding', client: 'vvs-k11', clientName: 'Summit Partners', deal: 'd17', dealName: 'Portfolio CRM', orders: ['so2'], bills: [],
      manager: 'u-mai', members: [{ user: 'u-mai', rate: 45 }, { user: 'u-khoa', rate: null }],
      status: 'done', start: '2026-11-04', end: '2026-11-20', budget: 5000, description: 'Portfolio CRM for 1,200 seats with three days of on-site training.', taskSeq: 4, createdAt: '2026-11-03', doneAt: '2026-11-20',
    },
  ],
  anphu: [
    {
      id: 'anphu-pj1', number: 'DA-2026-0001', code: 'TET', name: 'Tết 2027 gift boxes for Co.opmart', client: 'anphu-k2', clientName: 'Co.opmart', deal: null, dealName: '', orders: [], bills: [],
      manager: 'ap-quang', members: [{ user: 'ap-quang', rate: null }, { user: 'ap-dung', rate: null }, { user: 'ap-tai', rate: 150000 }],
      status: 'active', start: '2026-11-10', end: '2027-01-15', budget: 150000000, description: 'Design, sampling and packing of 4,000 coconut candy and dried mango gift boxes for the Tết shelves.', taskSeq: 5, createdAt: '2026-11-09',
    },
  ],
};

const TASKS = {
  vvs: [
    T('vvs-t1', 'vvs-pj1', 'NWS-1', 'Kick-off workshop with Northwind', 'done', { assignee: 'u-mai', due: '2026-10-20', estimate: 6, milestone: 'vvs-m1', priority: 'high', doneAt: '2026-10-20' }),
    T('vvs-t2', 'vvs-pj1', 'NWS-2', 'Tenant set-up and SSO', 'done', { assignee: 'u-nam', due: '2026-10-30', estimate: 16, milestone: 'vvs-m1', doneAt: '2026-10-29' }),
    T('vvs-t3', 'vvs-pj1', 'NWS-3', 'Migrate 2019–2026 customer data', 'doing', { assignee: 'u-nam', due: '2026-11-27', estimate: 40, milestone: 'vvs-m2', priority: 'high', description: 'Old CRM export is in the shared drive; check duplicates by tax code before the import.' }),
    T('vvs-t4', 'vvs-pj1', 'NWS-4', 'Configure approval rules and roles', 'review', { assignee: 'u-mai', due: '2026-11-24', estimate: 8, milestone: 'vvs-m2' }),
    T('vvs-t5', 'vvs-pj1', 'NWS-5', 'Train the studio managers (2 sessions)', 'todo', { assignee: 'u-khoa', due: '2026-12-04', estimate: 12, milestone: 'vvs-m3' }),
    T('vvs-t6', 'vvs-pj1', 'NWS-6', 'Go-live checklist', 'todo', { assignee: 'u-mai', due: '2026-12-11', estimate: 4, milestone: 'vvs-m3' }),
    T('vvs-t7', 'vvs-pj1', 'NWS-7', 'Invoice template with the studio logo', 'todo', { assignee: 'ava', due: '2026-11-20', estimate: 2, priority: 'low' }),
    T('vvs-t8', 'vvs-pj1', 'NWS-8', 'Hypercare: first two weeks', 'todo', { assignee: 'u-khoa', due: '2026-12-18', estimate: 20, milestone: 'vvs-m3' }),
    T('vvs-t9', 'vvs-pj2', 'ATL-1', 'Store list and POS export', 'done', { assignee: 'u-khoa', due: '2026-11-21', estimate: 6, milestone: 'vvs-m4', doneAt: '2026-11-21' }),
    T('vvs-t10', 'vvs-pj2', 'ATL-2', 'Zalo OA verification', 'doing', { assignee: 'u-nam', due: '2026-11-26', estimate: 6, milestone: 'vvs-m4', priority: 'high' }),
    T('vvs-t11', 'vvs-pj2', 'ATL-3', 'Messenger page connection', 'todo', { assignee: 'u-nam', due: '2026-12-02', estimate: 4, milestone: 'vvs-m4' }),
    T('vvs-t12', 'vvs-pj2', 'ATL-4', 'Data migration dry run', 'todo', { assignee: 'u-nam', due: '2026-12-15', estimate: 24, milestone: 'vvs-m5' }),
    T('vvs-t13', 'vvs-pj2', 'ATL-5', 'Pilot in five stores', 'todo', { assignee: 'u-khoa', due: '2027-01-08', estimate: 16, milestone: 'vvs-m5' }),
    T('vvs-t14', 'vvs-pj2', 'ATL-6', 'Rollout plan for the other 75 stores', 'todo', { assignee: 'u-mai', due: '2027-01-22', estimate: 8 }),
    T('vvs-t15', 'vvs-pj3', 'WEB-1', 'Positioning and sitemap', 'done', { assignee: 'u-vy', due: '2026-11-10', estimate: 8, milestone: 'vvs-m6', doneAt: '2026-11-10' }),
    T('vvs-t16', 'vvs-pj3', 'WEB-2', 'Three customer case studies', 'doing', { assignee: 'u-ngoc', due: '2026-11-20', estimate: 18, milestone: 'vvs-m6', priority: 'high' }),
    T('vvs-t17', 'vvs-pj3', 'WEB-3', 'Page designs (desktop and phone)', 'review', { assignee: 'u-vy', due: '2026-11-25', estimate: 16, milestone: 'vvs-m7' }),
    T('vvs-t18', 'vvs-pj3', 'WEB-4', 'Build pages and forms', 'todo', { assignee: 'u-nam', due: '2026-12-16', estimate: 30, milestone: 'vvs-m7' }),
    T('vvs-t19', 'vvs-pj3', 'WEB-5', 'Vietnamese translation', 'todo', { assignee: 'u-ngoc', due: '2026-12-18', estimate: 10, milestone: 'vvs-m7' }),
    T('vvs-t20', 'vvs-pj3', 'WEB-6', 'Launch announcement', 'todo', { assignee: 'u-vy', due: '2026-12-30', estimate: 3, priority: 'low' }),
    T('vvs-t21', 'vvs-pj4', 'SUM-1', 'Import portfolio companies', 'done', { assignee: 'u-khoa', due: '2026-11-08', estimate: 8, doneAt: '2026-11-08' }),
    T('vvs-t22', 'vvs-pj4', 'SUM-2', 'On-site training, three days', 'done', { assignee: 'u-khoa', due: '2026-11-13', estimate: 24, doneAt: '2026-11-13' }),
    T('vvs-t23', 'vvs-pj4', 'SUM-3', 'Reporting pack for partners', 'done', { assignee: 'u-mai', due: '2026-11-18', estimate: 6, doneAt: '2026-11-18' }),
    T('vvs-t24', 'vvs-pj4', 'SUM-4', 'Sign-off meeting', 'done', { assignee: 'u-mai', due: '2026-11-20', estimate: 2, doneAt: '2026-11-20' }),
  ],
  anphu: [
    T('anphu-t1', 'anphu-pj1', 'TET-1', 'Gift box design approved by Co.opmart', 'done', { assignee: 'ap-dung', due: '2026-11-18', estimate: 10, milestone: 'anphu-m1', doneAt: '2026-11-18' }),
    T('anphu-t2', 'anphu-pj1', 'TET-2', 'Order printed boxes from Tân Tiến', 'doing', { assignee: 'ap-tai', due: '2026-11-27', estimate: 4, milestone: 'anphu-m2' }),
    T('anphu-t3', 'anphu-pj1', 'TET-3', 'Sample run: 50 boxes', 'todo', { assignee: 'ap-tai', due: '2026-12-05', estimate: 12, milestone: 'anphu-m2' }),
    T('anphu-t4', 'anphu-pj1', 'TET-4', 'Pack 4,000 boxes', 'todo', { assignee: 'ap-tai', due: '2026-12-28', estimate: 80, milestone: 'anphu-m3', priority: 'high' }),
    T('anphu-t5', 'anphu-pj1', 'TET-5', 'Delivery slots with Co.opmart DCs', 'todo', { assignee: 'ap-dung', due: '2027-01-05', estimate: 6, milestone: 'anphu-m3' }),
  ],
};

const MILESTONES = {
  vvs: [
    M('vvs-m1', 'vvs-pj1', 'Platform ready', '2026-10-30', true),
    M('vvs-m2', 'vvs-pj1', 'Data migrated', '2026-11-27'),
    M('vvs-m3', 'vvs-pj1', 'Go-live', '2026-12-11'),
    M('vvs-m4', 'vvs-pj2', 'Channels connected', '2026-12-02'),
    M('vvs-m5', 'vvs-pj2', 'Pilot stores live', '2027-01-08'),
    M('vvs-m6', 'vvs-pj3', 'Content ready', '2026-11-20'),
    M('vvs-m7', 'vvs-pj3', 'Site launched', '2026-12-30'),
  ],
  anphu: [M('anphu-m1', 'anphu-pj1', 'Design signed off', '2026-11-18', true), M('anphu-m2', 'anphu-pj1', 'Sample approved', '2026-12-05'), M('anphu-m3', 'anphu-pj1', 'Delivered to DCs', '2027-01-08')],
};

// Timesheets: weeks start on Monday. Earlier weeks are approved; Khoa's week of 16 Nov waits for Mai.
const SHEETS = {
  vvs: [
    { id: 'vvs-ts1', project: 'vvs-pj1', user: 'u-nam', week: '2026-11-09', status: 'approved', submittedAt: '2026-11-14', decidedBy: 'u-mai' },
    { id: 'vvs-ts2', project: 'vvs-pj1', user: 'u-nam', week: '2026-11-16', status: 'approved', submittedAt: '2026-11-21', decidedBy: 'u-mai' },
    { id: 'vvs-ts3', project: 'vvs-pj1', user: 'u-khoa', week: '2026-11-16', status: 'submitted', submittedAt: '2026-11-21', decidedBy: null },
    { id: 'vvs-ts4', project: 'vvs-pj3', user: 'u-ngoc', week: '2026-11-16', status: 'approved', submittedAt: '2026-11-20', decidedBy: 'u-vy' },
    { id: 'vvs-ts5', project: 'vvs-pj4', user: 'u-khoa', week: '2026-11-09', status: 'approved', submittedAt: '2026-11-14', decidedBy: 'u-mai' },
  ],
  anphu: [],
};

const TIME = {
  vvs: [
    E('vvs-e1', 'vvs-pj1', 'vvs-t2', 'u-nam', '2026-10-27', 8, 'approved'),
    E('vvs-e2', 'vvs-pj1', 'vvs-t2', 'u-nam', '2026-10-28', 7, 'approved'),
    E('vvs-e3', 'vvs-pj1', 'vvs-t1', 'u-mai', '2026-10-20', 6, 'approved'),
    E('vvs-e4', 'vvs-pj1', 'vvs-t3', 'u-nam', '2026-11-10', 8, 'approved', 'vvs-ts1'),
    E('vvs-e5', 'vvs-pj1', 'vvs-t3', 'u-nam', '2026-11-12', 6, 'approved', 'vvs-ts1'),
    E('vvs-e6', 'vvs-pj1', 'vvs-t3', 'u-nam', '2026-11-17', 8, 'approved', 'vvs-ts2'),
    E('vvs-e7', 'vvs-pj1', 'vvs-t3', 'u-nam', '2026-11-19', 4, 'approved', 'vvs-ts2'),
    E('vvs-e8', 'vvs-pj1', 'vvs-t4', 'u-mai', '2026-11-18', 5, 'approved'),
    E('vvs-e9', 'vvs-pj1', 'vvs-t5', 'u-khoa', '2026-11-17', 3, 'submitted', 'vvs-ts3', 'Training material'),
    E('vvs-e10', 'vvs-pj1', null, 'u-khoa', '2026-11-19', 2, 'submitted', 'vvs-ts3', 'Weekly status call'),
    E('vvs-e11', 'vvs-pj1', 'vvs-t3', 'u-nam', '2026-11-23', 5, 'draft'),
    E('vvs-e12', 'vvs-pj2', 'vvs-t10', 'u-nam', '2026-11-23', 2, 'draft'),
    E('vvs-e13', 'vvs-pj2', 'vvs-t9', 'u-khoa', '2026-11-20', 6, 'approved'),
    E('vvs-e14', 'vvs-pj3', 'vvs-t15', 'u-vy', '2026-11-09', 8, 'approved'),
    E('vvs-e15', 'vvs-pj3', 'vvs-t16', 'u-ngoc', '2026-11-16', 7, 'approved', 'vvs-ts4'),
    E('vvs-e16', 'vvs-pj3', 'vvs-t16', 'u-ngoc', '2026-11-18', 8, 'approved', 'vvs-ts4'),
    E('vvs-e17', 'vvs-pj3', 'vvs-t17', 'u-vy', '2026-11-20', 6, 'approved'),
    E('vvs-e18', 'vvs-pj4', 'vvs-t21', 'u-khoa', '2026-11-06', 8, 'approved'),
    E('vvs-e19', 'vvs-pj4', 'vvs-t22', 'u-khoa', '2026-11-11', 24, 'approved', 'vvs-ts5'),
    E('vvs-e20', 'vvs-pj4', 'vvs-t23', 'u-mai', '2026-11-18', 6, 'approved'),
  ],
  anphu: [E('anphu-e1', 'anphu-pj1', 'anphu-t1', 'ap-dung', '2026-11-16', 6, 'approved'), E('anphu-e2', 'anphu-pj1', 'anphu-t2', 'ap-tai', '2026-11-20', 3, 'approved')],
};

// Other costs booked on a project (organization currency). Vendor bills from Purchasing are linked separately.
const EXPENSES = {
  vvs: [
    { id: 'vvs-x1', project: 'vvs-pj1', date: '2026-10-20', description: 'Travel to the client’s studio, kick-off', amount: 420, by: 'u-mai' },
    { id: 'vvs-x2', project: 'vvs-pj4', date: '2026-11-11', description: 'Training room and catering, 3 days', amount: 960, by: 'u-mai' },
  ],
  anphu: [{ id: 'anphu-x1', project: 'anphu-pj1', date: '2026-11-17', description: 'Design agency: gift box artwork', amount: 12000000, by: 'ap-quang' }],
};

/** Default hourly cost of a person's time (organization currency), when the project gives no rate */
export const RATES = { vvs: 30, anphu: 120000 };
export const DEFAULT_RATE = 150000;

const clone = (x) => JSON.parse(JSON.stringify(x));
/** Everything a fresh organization starts with */
export function seedProjects(tenantId) {
  return {
    projects: clone(PROJECTS[tenantId] || []),
    tasks: clone(TASKS[tenantId] || []),
    milestones: clone(MILESTONES[tenantId] || []),
    time: clone(TIME[tenantId] || []),
    sheets: clone(SHEETS[tenantId] || []),
    expenses: clone(EXPENSES[tenantId] || []),
    settings: { defaultRate: RATES[tenantId] ?? DEFAULT_RATE },
    links: { deals: [], orders: [], bills: [], at: 0 },
    handled: [],
    last: null,
  };
}

/** Next document numbers for a fresh organization */
export const COUNTERS = { vvs: { project: 5 }, anphu: { project: 2 } };
