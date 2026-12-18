// Sample assets for each organization. Vạn Vật Số (USD books) has a full register: fixed assets with straight-line
// depreciation, tools whose cost is spread over 24 months, subscriptions paid monthly or yearly with seats, handover
// records, maintenance, a stock count, employee requests and the period closes January–October 2026.
// Other organizations start with the categories and settings only. People are users of the organization's
// directory; vendors are suppliers of the shared partner directory (ids <tenant>-s1…) or a name.
import { periodLines } from '../logic';

// ---- categories: kind, asset account (Circular 200), default months ----
const CATEGORIES = [
  { id: 'c-it', code: 'IT', name: 'IT equipment', kind: 'fixed', account: '2114', months: 36 },
  { id: 'c-server', code: 'SRV', name: 'Servers & network', kind: 'fixed', account: '2112', months: 60 },
  { id: 'c-vehicle', code: 'VEH', name: 'Vehicles', kind: 'fixed', account: '2113', months: 96 },
  { id: 'c-office', code: 'OFF', name: 'Office fit-out & buildings', kind: 'fixed', account: '2111', months: 120 },
  { id: 'c-software', code: 'SWL', name: 'Software licences (perpetual)', kind: 'fixed', account: '2135', months: 36 },
  { id: 't-it', code: 'TIT', name: 'Small IT (monitors, docks, phones)', kind: 'tool', account: '242', months: 24 },
  { id: 't-furniture', code: 'FUR', name: 'Furniture', kind: 'tool', account: '242', months: 24 },
  { id: 't-tools', code: 'TLS', name: 'Tools & equipment', kind: 'tool', account: '242', months: 12 },
  { id: 's-saas', code: 'SAAS', name: 'Software as a service', kind: 'subscription', account: '242', months: 12 },
  { id: 's-cloud', code: 'CLD', name: 'Cloud & hosting', kind: 'subscription', account: '242', months: 12 },
  { id: 's-telecom', code: 'TEL', name: 'Internet & telecom', kind: 'subscription', account: '331', months: 1 },
  { id: 's-domain', code: 'DOM', name: 'Domains & certificates', kind: 'subscription', account: '242', months: 12 },
];

const SETTINGS = {
  vvs: { threshold: 1200, locations: ['Ho Chi Minh City · HQ', 'Ho Chi Minh City · Server room', 'Hanoi office', 'Binh Duong warehouse'], sellingDepts: ['d-sales'] },
  anphu: { threshold: 30000000, locations: ['Ho Chi Minh City office', 'Long An warehouse'], sellingDepts: ['ap-sales'] },
};
const DEFAULTS = { threshold: 30000000, locations: ['Head office'], sellingDepts: [], notice: { yearly: 30, monthly: 7 }, warrantyDays: 30, leaverDays: 30, maintDays: 7, postedThrough: null };

const H = (at, by, action, meta = '') => ({ at, by, action, meta });
const plan = (start, months, residual = 0) => ({ start, months, residual });

/** A fixed asset or a tool */
const A = (o) => ({
  kind: 'fixed', brand: '', model: '', serial: '', vendor: null, vendorName: '', po: '', bill: '', purchaseDate: o.inServiceDate, condition: 'good', location: '', dept: null, holder: null, since: null,
  warranty: null, notes: '', disposal: null, createdAt: o.inServiceDate, history: o.history || [H(o.inServiceDate, o.by || 'u-quan', 'registered', o.code)], ...o,
});

const VVS_ASSETS = [
  A({ id: 'vvs-a1', code: 'TS-00001', name: 'Dell PowerEdge R650 server', category: 'c-server', brand: 'Dell', model: 'PowerEdge R650', serial: 'DL-R650-7Q2K9', vendor: 'vvs-s3', vendorName: 'Phong Vũ Computer', bill: 'PV-24-00311', inServiceDate: '2024-03-15', cost: 8400, plan: plan('2024-03', 60), status: 'in_use', location: 'Ho Chi Minh City · Server room', dept: 'd-it', warranty: { until: '2027-03-14', provider: 'Dell ProSupport', terms: '3 years next business day' } }),
  A({ id: 'vvs-a2', code: 'TS-00002', name: 'Fortinet FortiGate 100F firewall', category: 'c-server', brand: 'Fortinet', model: 'FG-100F', serial: 'FG100FTK2390114', vendor: 'vvs-s2', vendorName: 'FPT Telecom', inServiceDate: '2024-08-01', cost: 4100, plan: plan('2024-08', 60), status: 'in_use', location: 'Ho Chi Minh City · Server room', dept: 'd-it', warranty: { until: '2026-12-15', provider: 'FPT Telecom', terms: 'Hardware + FortiCare 24×7' } }),
  A({ id: 'vvs-a3', code: 'TS-00003', name: 'MacBook Pro 16" M3 Max', category: 'c-it', brand: 'Apple', model: 'MacBook Pro 16 (2023)', serial: 'C02FX3M1Q6L4', vendor: 'vvs-s3', vendorName: 'Phong Vũ Computer', inServiceDate: '2024-02-01', cost: 3499, plan: plan('2024-02', 36), status: 'assigned', holder: 'u-bao', since: '2024-02-01', dept: 'd-eng', location: 'Ho Chi Minh City · HQ', warranty: { until: '2027-01-31', provider: 'AppleCare+', terms: '3 years' } }),
  A({ id: 'vvs-a4', code: 'TS-00004', name: 'MacBook Pro 14" M4 Pro', category: 'c-it', brand: 'Apple', model: 'MacBook Pro 14 (2024)', serial: 'H4K2N7QX19', vendor: 'vvs-s3', vendorName: 'Phong Vũ Computer', inServiceDate: '2025-01-08', cost: 2399, plan: plan('2025-01', 36), status: 'assigned', holder: 'u-nam', since: '2025-01-08', dept: 'd-eng', location: 'Ho Chi Minh City · HQ', condition: 'new', warranty: { until: '2026-12-08', provider: 'Apple', terms: '1 year + 1 year reseller' } }),
  A({ id: 'vvs-a5', code: 'TS-00005', name: 'Lenovo ThinkPad X1 Carbon Gen 11', category: 'c-it', brand: 'Lenovo', model: 'X1 Carbon G11', serial: 'PF4T2K8M', vendor: 'vvs-s3', vendorName: 'Phong Vũ Computer', inServiceDate: '2023-06-01', cost: 1890, plan: plan('2023-06', 36), status: 'assigned', holder: 'ava', since: '2023-06-01', dept: 'd-sales', location: 'Ho Chi Minh City · HQ', condition: 'fair', warranty: { until: '2026-05-31', provider: 'Lenovo Premier', terms: '3 years' } }),
  A({ id: 'vvs-a6', code: 'TS-00006', name: 'Lenovo ThinkPad X1 Carbon Gen 11', category: 'c-it', brand: 'Lenovo', model: 'X1 Carbon G11', serial: 'PF4T2L1Z', vendor: 'vvs-s3', vendorName: 'Phong Vũ Computer', inServiceDate: '2023-10-03', cost: 1890, plan: plan('2023-10', 36), status: 'assigned', holder: 'u-huy', since: '2023-10-03', dept: 'd-sales-hcm', location: 'Ho Chi Minh City · HQ', warranty: { until: '2026-10-02', provider: 'Lenovo Premier', terms: '3 years' } }),
  A({ id: 'vvs-a7', code: 'TS-00007', name: 'Dell Latitude 7440', category: 'c-it', brand: 'Dell', model: 'Latitude 7440', serial: '8HXK2Y3', vendor: 'vvs-s3', vendorName: 'Phong Vũ Computer', inServiceDate: '2024-09-09', cost: 1450, plan: plan('2024-09', 36), status: 'assigned', holder: 'u-thu', since: '2024-09-09', dept: 'd-hr', location: 'Ho Chi Minh City · HQ', warranty: { until: '2027-09-08', provider: 'Dell ProSupport', terms: '3 years' } }),
  A({ id: 'vvs-a8', code: 'TS-00008', name: 'Dell Latitude 7440', category: 'c-it', brand: 'Dell', model: 'Latitude 7440', serial: '8HXK2Y9', vendor: 'vvs-s3', vendorName: 'Phong Vũ Computer', inServiceDate: '2024-04-02', cost: 1450, plan: plan('2024-04', 36), status: 'assigned', holder: 'marcus', since: '2024-04-02', dept: 'd-sales-hcm', location: 'Ho Chi Minh City · HQ', warranty: { until: '2027-04-01', provider: 'Dell ProSupport', terms: '3 years' } }),
  A({ id: 'vvs-a9', code: 'TS-00009', name: 'Dell Latitude 7450', category: 'c-it', brand: 'Dell', model: 'Latitude 7450', serial: '9JQ4T21', vendor: 'vvs-s3', vendorName: 'Phong Vũ Computer', po: 'PO-2026-0002', inServiceDate: '2026-11-02', cost: 1520, plan: plan('2026-11', 36), status: 'in_stock', location: 'Binh Duong warehouse', dept: 'd-ops', condition: 'new', warranty: { until: '2029-11-01', provider: 'Dell ProSupport', terms: '3 years' } }),
  A({ id: 'vvs-a10', code: 'TS-00010', name: 'Toyota Innova Cross company car', category: 'c-vehicle', brand: 'Toyota', model: 'Innova Cross 2.0V', serial: '61A-725.18', inServiceDate: '2022-07-01', cost: 32000, plan: plan('2022-07', 96, 2000), status: 'assigned', holder: 'u-thinh', since: '2022-07-01', dept: 'd-ops', location: 'Binh Duong warehouse', vendorName: 'Toyota Bình Dương', warranty: { until: '2027-06-30', provider: 'Toyota Việt Nam', terms: '5 years or 150,000 km' }, notes: 'Plate 61A-725.18 · registration renews every 12 months' }),
  A({ id: 'vvs-a11', code: 'TS-00011', name: 'Office fit-out, HQ floor 12', category: 'c-office', inServiceDate: '2023-01-01', cost: 45000, plan: plan('2023-01', 120), status: 'in_use', location: 'Ho Chi Minh City · HQ', dept: 'd-exec', vendorName: 'Nội Thất Hòa Phát', notes: 'Partitions, wiring, meeting rooms' }),
  A({ id: 'vvs-a12', code: 'TS-00012', name: 'Poly Studio X50 video bar', category: 'c-it', brand: 'Poly', model: 'Studio X50', serial: 'PLX50-88213', vendor: 'vvs-s3', vendorName: 'Phong Vũ Computer', inServiceDate: '2025-05-20', cost: 3200, plan: plan('2025-05', 60), status: 'repair', location: 'Hanoi office', dept: 'd-product', condition: 'broken', warranty: { until: '2027-05-19', provider: 'Phong Vũ Computer', terms: '2 years, carry-in' } }),
  A({ id: 'vvs-a13', code: 'TS-00013', name: 'Microsoft SQL Server 2022 Standard (perpetual)', category: 'c-software', brand: 'Microsoft', model: 'SQL Server 2022 Std · 8 cores', serial: 'MS-SQL-2022-STD-4410', vendorName: 'Microsoft (CSP)', inServiceDate: '2025-02-01', cost: 3945, plan: plan('2025-02', 36), status: 'in_use', location: 'Ho Chi Minh City · Server room', dept: 'd-it' }),
  A({ id: 'vvs-a14', code: 'TS-00014', name: 'HP ProLiant DL380 Gen9 server', category: 'c-server', brand: 'HP', model: 'DL380 Gen9', serial: 'CZJ7140A3M', inServiceDate: '2018-07-01', cost: 6000, plan: plan('2018-07', 60), status: 'disposed', location: '', dept: 'd-it', condition: 'poor',
    disposal: { id: 'vvs-dp1', number: 'TLTS-2026-0001', status: 'posted', method: 'sale', date: '2026-06-30', proceeds: 300, costs: 0, buyer: 'Thu mua thiết bị Minh Phát', reason: 'Replaced by the R650; end of life', requester: 'u-long', approvedBy: 'u-thinh', accumulated: 6000, nbv: 0, gain: 300 },
    history: [H('2018-07-01', 'u-long', 'registered', 'TS-00014'), H('2026-06-30', 'u-thinh', 'disposed', 'TLTS-2026-0001 · sold for $300')] }),
  A({ id: 'vvs-a15', code: 'TS-00015', name: 'Dell XPS 13 (2021)', category: 'c-it', brand: 'Dell', model: 'XPS 13 9310', serial: '4TQ9H33', inServiceDate: '2021-09-01', cost: 1600, plan: plan('2021-09', 36), status: 'pending_disposal', location: 'Binh Duong warehouse', dept: 'd-ops', condition: 'broken',
    disposal: { id: 'vvs-dp2', number: 'TLTS-2026-0002', status: 'pending', method: 'scrap', date: '2026-11-23', proceeds: 0, costs: 0, buyer: '', reason: 'Mainboard failure; repair costs more than a new laptop', requester: 'u-thinh' } }),
  // tools (CCDC): cost spread over 24 months (TK 242)
  ...[['vvs-t1', 'TS-00016', 'u-bao', 'd-eng', '2025-03-03'], ['vvs-t2', 'TS-00017', 'u-nam', 'd-eng', '2025-03-03'], ['vvs-t3', 'TS-00018', 'u-mai', 'd-product', '2025-03-03'], ['vvs-t4', 'TS-00019', null, 'd-ops', '2025-03-03']].map(([id, code, holder, dept, d], i) =>
    A({ id, code, kind: 'tool', name: 'Dell UltraSharp 27" monitor', category: 't-it', brand: 'Dell', model: 'U2723QE', serial: `CN0U2723QE${410 + i}`, vendor: 'vvs-s3', vendorName: 'Phong Vũ Computer', inServiceDate: d, cost: 289, plan: plan('2025-03', 24), status: holder ? 'assigned' : 'in_stock', holder, since: holder ? d : null, dept, location: holder ? 'Ho Chi Minh City · HQ' : 'Binh Duong warehouse', warranty: { until: '2028-03-02', provider: 'Dell', terms: '3 years advanced exchange' } }),
  ),
  A({ id: 'vvs-t5', code: 'TS-00020', kind: 'tool', name: 'iPhone 15 test device', category: 't-it', brand: 'Apple', model: 'iPhone 15 128GB', serial: 'F2LXK8QJ1P', vendor: 'vvs-s3', vendorName: 'Phong Vũ Computer', inServiceDate: '2025-10-01', cost: 799, plan: plan('2025-10', 24), status: 'assigned', holder: 'u-linh', since: '2025-10-01', dept: 'd-cs', location: 'Ho Chi Minh City · HQ' }),
  A({ id: 'vvs-t6', code: 'TS-00021', kind: 'tool', name: 'iPhone 15 test device', category: 't-it', brand: 'Apple', model: 'iPhone 15 128GB', serial: 'F2LXK8QJ2R', vendor: 'vvs-s3', vendorName: 'Phong Vũ Computer', inServiceDate: '2025-10-01', cost: 799, plan: plan('2025-10', 24), status: 'assigned', holder: 'u-huy', since: '2025-10-01', dept: 'd-sales-hcm', location: 'Ho Chi Minh City · HQ' }),
  A({ id: 'vvs-t7', code: 'TS-00022', kind: 'tool', name: 'USB-C dock', category: 't-it', brand: 'Dell', model: 'WD19S', serial: 'WD19S-55102', vendor: 'vvs-s3', vendorName: 'Phong Vũ Computer', inServiceDate: '2025-06-02', cost: 62, plan: plan('2025-06', 24), status: 'lost', dept: 'd-ops', location: 'Binh Duong warehouse', condition: 'fair', history: [H('2025-06-02', 'u-quan', 'registered', 'TS-00022'), H('2026-06-30', 'u-quan', 'lost', 'Not found in count KKTS-2026-0001')] }),
  ...[['vvs-t8', 'TS-00023'], ['vvs-t9', 'TS-00024'], ['vvs-t10', 'TS-00025'], ['vvs-t11', 'TS-00026']].map(([id, code], i) =>
    A({ id, code, kind: 'tool', name: 'Ergonomic office chair', category: 't-furniture', brand: 'Hòa Phát', model: 'Ergo Pro GL-305', serial: `HP-GL305-${2201 + i}`, vendorName: 'Nội Thất Hòa Phát', inServiceDate: '2026-04-06', cost: 420, plan: plan('2026-04', 24), status: 'in_use', dept: 'd-eng', location: 'Ho Chi Minh City · HQ', condition: 'new' }),
  ),
  A({ id: 'vvs-t12', code: 'TS-00027', kind: 'tool', name: 'Bosch cordless drill set', category: 't-tools', brand: 'Bosch', model: 'GSR 18V-50', serial: 'BSH-18V-7731', vendorName: 'Bosch Việt Nam', inServiceDate: '2026-02-02', cost: 180, plan: plan('2026-02', 12), status: 'in_stock', dept: 'd-ops', location: 'Binh Duong warehouse' }),
];
// handover records (biên bản bàn giao): each assignment above has one, plus a return
const HO = (number, type, date, user, codes, by, o = {}) => ({ id: `vvs-ho-${number}`, number, type, date, user, from: null, assets: codes, by, note: '', confirmed: { at: date }, ...o });
const VVS_HANDOVERS = [
  HO('BBBG-2022-0001', 'issue', '2022-07-01', 'u-thinh', ['vvs-a10'], 'u-quan', { note: 'Car keys ×2, registration, insurance card' }),
  HO('BBBG-2023-0001', 'issue', '2023-06-01', 'ava', ['vvs-a5'], 'u-quan'),
  HO('BBBG-2023-0002', 'issue', '2023-10-03', 'u-huy', ['vvs-a6'], 'u-quan'),
  HO('BBBG-2024-0001', 'issue', '2024-02-01', 'u-bao', ['vvs-a3'], 'u-quan'),
  HO('BBBG-2024-0002', 'issue', '2024-04-02', 'marcus', ['vvs-a8'], 'u-quan'),
  HO('BBBG-2024-0003', 'issue', '2024-09-09', 'u-thu', ['vvs-a7'], 'u-quan'),
  HO('BBBG-2025-0001', 'issue', '2025-01-08', 'u-nam', ['vvs-a4'], 'u-quan'),
  HO('BBBG-2025-0002', 'issue', '2025-03-03', 'u-bao', ['vvs-t1'], 'u-quan'),
  HO('BBBG-2025-0003', 'issue', '2025-03-03', 'u-nam', ['vvs-t2'], 'u-quan'),
  HO('BBBG-2025-0004', 'issue', '2025-03-03', 'u-mai', ['vvs-t3'], 'u-quan'),
  HO('BBBG-2025-0005', 'issue', '2025-10-01', 'u-linh', ['vvs-t5'], 'u-quan'),
  HO('BBBG-2025-0006', 'issue', '2025-10-01', 'u-huy', ['vvs-t6'], 'u-quan'),
  HO('BBTH-2025-0001', 'return', '2025-06-30', 'u-tuan', ['vvs-t7'], 'u-quan', { note: 'Dock back to the warehouse after the move' }),
];

// subscriptions
const R = (id, from, to, amount, seats = null, by = 'u-long') => ({ id, date: from, from, to, amount, seats, auto: !by, by });
const S = (o) => ({ kind: 'subscription', vendor: null, vendorName: '', plan: '', billing: 'flat', seats: null, assigned: [], autoRenew: true, notice: o.cycle === 'yearly' ? 30 : 7, status: 'active', owner: 'u-long', dept: 'd-it', url: '', notes: '', po: '', bill: '', renewals: [], history: [], ...o });
const SEATS = (ids, from = '2025-03-01') => ids.map((user) => ({ user, from }));
const VVS_SUBS = [
  S({ id: 'vvs-s-gws', code: 'TB-0001', name: 'Google Workspace', category: 's-saas', vendorName: 'Google Cloud (reseller: Gimasys)', plan: 'Business Standard', cycle: 'yearly', billing: 'per_seat', price: 144, seats: 25, start: '2023-03-01', renewal: '2027-03-01', url: 'https://admin.google.com', dept: 'd-exec',
    assigned: SEATS(['u-minh', 'ava', 'marcus', 'lena', 'diego', 'u-huy', 'u-khoa', 'u-linh', 'u-tuan', 'u-vy', 'u-ngoc', 'u-bao', 'u-long', 'u-nam', 'u-mai', 'u-trang', 'u-hieu', 'u-han', 'u-thu', 'u-thinh', 'u-quan']),
    renewals: [R('gws-2026', '2026-03-01', '2027-02-28', 3600, 25), R('gws-2025', '2025-03-01', '2026-02-28', 3360, 24)] }),
  S({ id: 'vvs-s-slack', code: 'TB-0002', name: 'Slack', category: 's-saas', vendorName: 'Slack Technologies', plan: 'Pro', cycle: 'monthly', billing: 'per_seat', price: 8.75, seats: 22, start: '2024-01-01', renewal: '2026-12-01', notice: 10, dept: 'd-exec',
    assigned: SEATS(['u-minh', 'ava', 'marcus', 'lena', 'diego', 'u-huy', 'u-khoa', 'u-linh', 'u-tuan', 'u-vy', 'u-ngoc', 'u-bao', 'u-long', 'u-nam', 'u-mai', 'u-trang', 'u-han', 'u-thinh'], '2024-01-01'),
    renewals: [R('slack-2611', '2026-11-01', '2026-11-30', 192.5, 22, null), R('slack-2610', '2026-10-01', '2026-10-31', 192.5, 22, null), R('slack-2609', '2026-09-01', '2026-09-30', 183.75, 21, null)] }),
  S({ id: 'vvs-s-figma', code: 'TB-0003', name: 'Figma', category: 's-saas', vendorName: 'Figma, Inc.', plan: 'Professional', cycle: 'yearly', billing: 'per_seat', price: 180, seats: 4, start: '2024-12-10', renewal: '2026-12-10', autoRenew: false, owner: 'u-mai', dept: 'd-product',
    assigned: SEATS(['u-mai', 'u-vy', 'u-ngoc'], '2024-12-10'), renewals: [R('figma-2025', '2025-12-10', '2026-12-09', 720, 4, 'u-mai')] }),
  S({ id: 'vvs-s-idc', code: 'TB-0004', name: 'Viettel IDC cloud servers', category: 's-cloud', vendor: 'vvs-s1', vendorName: 'Viettel IDC', plan: '2 × 8 vCPU / 32 GB', cycle: 'monthly', price: 600, start: '2026-10-10', renewal: '2026-12-10', owner: 'u-long', po: 'PO-2026-0001', bill: 'HDM-2026-0001', notes: 'ERP demo environment, Q4',
    renewals: [R('idc-2611', '2026-11-10', '2026-12-09', 600, null, null), R('idc-2610', '2026-10-10', '2026-11-09', 600)] }),
  S({ id: 'vvs-s-fpt', code: 'TB-0005', name: 'FPT leased line 300 Mbps', category: 's-telecom', vendor: 'vvs-s2', vendorName: 'FPT Telecom', plan: 'Business 300 Mbps, static IP', cycle: 'monthly', price: 180, start: '2022-01-05', renewal: '2026-12-05', dept: 'd-it',
    renewals: [R('fpt-2611', '2026-11-05', '2026-12-04', 180, null, null), R('fpt-2610', '2026-10-05', '2026-11-04', 180, null, null)] }),
  S({ id: 'vvs-s-domain', code: 'TB-0006', name: 'vanvatso.vn domain', category: 's-domain', vendorName: 'Mắt Bão', plan: '.vn domain', cycle: 'yearly', price: 35, start: '2019-12-20', renewal: '2026-12-20', autoRenew: false, notice: 45,
    renewals: [R('dom-2025', '2025-12-20', '2026-12-19', 35)] }),
  S({ id: 'vvs-s-github', code: 'TB-0007', name: 'GitHub', category: 's-saas', vendorName: 'GitHub, Inc.', plan: 'Team', cycle: 'monthly', billing: 'per_seat', price: 4, seats: 6, start: '2024-02-03', renewal: '2026-12-03', owner: 'u-bao', dept: 'd-eng',
    assigned: SEATS(['u-bao', 'u-long', 'u-nam'], '2024-02-03'), renewals: [R('gh-2611', '2026-11-03', '2026-12-02', 24, 6, null), R('gh-2610', '2026-10-03', '2026-11-02', 24, 6, null)] }),
  S({ id: 'vvs-s-adobe', code: 'TB-0008', name: 'Adobe Creative Cloud', category: 's-saas', vendorName: 'Adobe', plan: 'All Apps for teams', cycle: 'yearly', billing: 'per_seat', price: 1080, seats: 2, start: '2024-12-15', renewal: '2026-12-15', status: 'cancel_pending', owner: 'u-vy', dept: 'd-marketing', notes: 'Moving to Figma + Canva; cancelled at the end of the term',
    assigned: SEATS(['u-vy', 'u-ngoc'], '2024-12-15'), renewals: [R('adobe-2025', '2025-12-15', '2026-12-14', 2160, 2, 'u-vy')], history: [H('2026-11-05', 'u-vy', 'cancelled', 'ends 2026-12-15')] }),
  S({ id: 'vvs-s-zoom', code: 'TB-0009', name: 'Zoom Workplace', category: 's-saas', vendorName: 'Zoom', plan: 'Pro', cycle: 'monthly', billing: 'per_seat', price: 15, seats: 3, start: '2023-05-01', renewal: '2026-09-01', status: 'cancelled', endedOn: '2026-09-01', owner: 'u-long', history: [H('2026-08-12', 'u-long', 'cancelled', 'replaced by Google Meet')], renewals: [R('zoom-2608', '2026-08-01', '2026-08-31', 45, 3, null)] }),
  S({ id: 'vvs-s-kas', code: 'TB-0010', name: 'Kaspersky Endpoint Security', category: 's-saas', vendorName: 'Kaspersky (reseller: Nhất Nam)', plan: 'Select · 20 devices', cycle: 'yearly', price: 520, start: '2024-11-01', renewal: '2026-11-01', autoRenew: false, notice: 30, owner: 'u-long', renewals: [R('kas-2025', '2025-11-01', '2026-10-31', 520)] }),
];

const MAINT = (o) => ({ vendor: null, vendorName: '', cost: 0, note: '', next: null, by: 'u-quan', done: null, ...o });
const VVS_MAINT = [
  MAINT({ id: 'vvs-m1', number: 'BTTS-2026-0001', asset: 'vvs-a12', type: 'warranty', status: 'in_progress', date: '2026-11-18', vendorName: 'Phong Vũ Computer', note: 'No video after firmware update; sent in under warranty (ticket PV-WR-88213)' }),
  MAINT({ id: 'vvs-m2', number: 'BTTS-2026-0002', asset: 'vvs-a10', type: 'preventive', status: 'done', date: '2026-10-12', done: '2026-10-12', vendorName: 'Toyota Bình Dương', cost: 210, note: '30,000 km service', next: '2027-01-12' }),
  MAINT({ id: 'vvs-m3', number: 'BTTS-2026-0003', asset: 'vvs-a10', type: 'inspection', status: 'scheduled', date: '2026-11-28', vendorName: 'Trung tâm đăng kiểm 61-03S', cost: 0, note: 'Yearly road-worthiness inspection (đăng kiểm)' }),
  MAINT({ id: 'vvs-m4', number: 'BTTS-2026-0004', asset: 'vvs-a1', type: 'preventive', status: 'scheduled', date: '2026-12-15', vendor: 'vvs-s3', vendorName: 'Phong Vũ Computer', note: 'Quarterly check: firmware, disks, fans, UPS test', by: 'u-long' }),
  MAINT({ id: 'vvs-m5', number: 'BTTS-2026-0005', asset: 'vvs-a2', type: 'preventive', status: 'done', date: '2026-09-20', done: '2026-09-20', vendorName: 'FPT Telecom', cost: 0, note: 'FortiOS 7.4.5 upgrade', by: 'u-long', next: '2026-12-20' }),
];

const VVS_COUNTS = [
  { id: 'vvs-c1', number: 'KKTS-2026-0001', title: 'Half-year count · Binh Duong warehouse', location: 'Binh Duong warehouse', date: '2026-06-30', status: 'closed', by: 'u-quan', closedBy: 'u-thinh', closedAt: '2026-06-30',
    lines: [{ asset: 'vvs-a15', found: true, condition: 'broken', note: '' }, { asset: 'vvs-t7', found: false, condition: null, note: 'Not on the shelf; last seen after the office move' }] },
  { id: 'vvs-c2', number: 'KKTS-2026-0002', title: 'Year-end count · Ho Chi Minh City HQ', location: 'Ho Chi Minh City · HQ', date: '2026-11-20', status: 'open', by: 'u-quan', closedBy: null, closedAt: null, lines: [] },
];

const VVS_REQUESTS = [
  { id: 'vvs-rq1', number: 'YCTS-2026-0001', requester: 'u-linh', kind: 'tool', category: 't-it', item: 'Second monitor for support desk', reason: 'Two queues open at once (inbox + CRM)', neededBy: '2026-11-30', status: 'approved', approvers: ['u-khoa'], decidedBy: 'u-khoa', decidedAt: '2026-11-20', note: '', subscription: null, fulfilled: null, createdAt: '2026-11-19' },
  { id: 'vvs-rq2', number: 'YCTS-2026-0002', requester: 'u-nam', kind: 'subscription', category: 's-saas', item: 'Figma seat', reason: 'Front-end work on the website relaunch needs the design files', neededBy: '2026-12-01', status: 'pending', approvers: ['u-bao'], subscription: 'vvs-s-figma', fulfilled: null, createdAt: '2026-11-22' },
  { id: 'vvs-rq3', number: 'YCTS-2026-0003', requester: 'diego', kind: 'fixed', category: 'c-it', item: 'Laptop replacement', reason: 'Battery lasts under an hour', neededBy: '2026-12-15', status: 'rejected', approvers: ['marcus'], decidedBy: 'marcus', decidedAt: '2026-11-10', note: 'New battery first; IT will swap it', subscription: null, fulfilled: null, createdAt: '2026-11-08' },
];

const clone = (x) => JSON.parse(JSON.stringify(x));
/** Period closes January–October 2026, worked out with the same rules as a real close */
function seedRuns(assets, subs, categories, settings) {
  const runs = [];
  const selling = (d) => !!d && settings.sellingDepts.some((x) => d === x || String(d).startsWith(`${x}-`));
  for (let m = 1; m <= 10; m++) {
    const period = `2026-${String(m).padStart(2, '0')}`;
    const r = periodLines({ assets, subs, categories, period, cur: 'USD', selling });
    runs.push({ id: `vvs-run-${period}`, number: `KHTS-2026-${String(m).padStart(4, '0')}`, period, at: `${period}-28`, by: 'u-trang', ...r });
  }
  return runs.reverse();
}

/** Everything a fresh organization starts with */
export function seedAssets(tenantId) {
  const settings = { ...DEFAULTS, ...(SETTINGS[tenantId] || {}) };
  const categories = clone(CATEGORIES);
  if (tenantId !== 'vvs') return { categories, settings, assets: [], subs: [], handovers: [], maintenance: [], counts: [], requests: [], runs: [], ext: { bills: [], contracts: [], docs: [], at: 0 }, handled: [], capitalized: [], last: {} };
  const assets = clone(VVS_ASSETS);
  const subs = clone(VVS_SUBS);
  settings.postedThrough = '2026-10';
  return {
    categories, settings, assets, subs, handovers: clone(VVS_HANDOVERS), maintenance: clone(VVS_MAINT), counts: clone(VVS_COUNTS), requests: clone(VVS_REQUESTS),
    runs: seedRuns(assets, subs, categories, settings), ext: { bills: [], contracts: [], docs: [], at: 0 }, handled: [], capitalized: ['vvs-bill1:vvs-po1-l1'], last: {},
  };
}

/** Next document numbers for a fresh organization */
export const COUNTERS = {
  vvs: { asset: 28, 'asset-sub': 11, 'asset-handover': 1, 'asset-return': 1, 'asset-request': 4, 'asset-disposal': 3, 'asset-count': 3, 'asset-maint': 6, 'asset-dep': 11 },
};
