// Dữ liệu mẫu CRM, Nhân sự, Dự án, Tài liệu (0032-0033) cho tenant vvs (khớp dữ liệu mẫu của giao diện, nên giao diện đọc từ API
// thấy đúng những gì đang thấy ở chế độ trình duyệt) và một bộ tiếng Việt cho anphu (app mobile, demo).
// Vai trò của vvs lấy từ ma trận vai trò của giao diện (src/platform/data/erp.js) để quyền ở server và ở giao diện là một.
import type { Ctx, Db } from './db';
import { inTenant } from './db';
import * as crm from './modules/crm';
import * as docs from './modules/docs';
import * as hr from './modules/hr';
import * as projects from './modules/projects';
import { createRec, type Coll, type Rec } from './platform/records';
import { ROLES, USERS } from '../../src/platform/data/erp.js';
import { CONTACTS, DEALS } from '../../src/modules/crm/data/seed.js';
import { SEED_QUOTES } from '../../src/modules/crm/data/quotes.js';
import { HOLIDAYS, RULES, computeRun } from '../../src/modules/hr/data/calc.js';
import { seedAttendance, seedHr } from '../../src/modules/hr/data/seed.js';
import { seedProjects } from '../../src/modules/projects/data/seed.js';
import { seedDocs } from '../../src/modules/docs/data/seed.js';
import { MOD_COLLECTIONS } from '../../src/platform/sync/modCollections.js';
import { seedProduction } from '../../src/modules/production/data/seed.js';
import { seedQuality } from '../../src/modules/quality/data/seed.js';
import { seedMaintenance } from '../../src/modules/maintenance/data/seed.js';
import { seedService } from '../../src/modules/service/data/seed.js';
import { seedLogistics } from '../../src/modules/logistics/data/seed.js';
import { seedMarketing } from '../../src/modules/marketing/data/seed.js';
import { seedInsight } from '../../src/modules/insight/data/seed.js';
import { seedControlling } from '../../src/modules/controlling/data/seed.js';
import { collOf, MODULES as OPS } from './modules/mods';

const MODULES = ['crm', 'hr', 'projects', 'docs'] as const;
const OPS_SEED: Record<string, (t: string) => Record<string, unknown>> = { production: seedProduction, quality: seedQuality, maintenance: seedMaintenance, service: seedService, logistics: seedLogistics, marketing: seedMarketing, insight: seedInsight, controlling: seedControlling };
const TODAY = '2026-11-23';

type FrontRole = { id: string; module: string; name: string; description: string; scope: string; permissions: Record<string, string[]> };

/** Cấp độ gần nhất của một vai trò giao diện (cột level của bảng role, dùng khi không có danh sách quyền chi tiết) */
const levelOf = (r: FrontRole) => {
  const acts = new Set(Object.values(r.permissions).flat());
  if (r.id.endsWith('admin') || acts.has('manage')) return 'admin';
  if (acts.has('approve') || acts.has('delete')) return 'manager';
  if (acts.has('create') || acts.has('edit')) return 'member';
  return 'viewer';
};

/** Tạo vai trò riêng của tenant theo ma trận giao diện và gán cho người dùng (theo USERS[].access) */
export async function mirrorRoles(db: Db, tenantId: string, users: Record<string, string>) {
  const known = new Set((await db.query('SELECT id FROM permission')).rows.map((r) => r.id as string));
  const ids: Record<string, string> = {};
  for (const r of (ROLES as FrontRole[]).filter((x) => (MODULES as readonly string[]).includes(x.module))) {
    ids[r.id] = (await db.query(
      'INSERT INTO role (tenant_id, module_id, code, name, description, level, scope) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
      [tenantId, r.module, r.id, r.name, r.description ?? '', levelOf(r), r.scope ?? 'all'])).rows[0].id;
    for (const [res, acts] of Object.entries(r.permissions)) {
      for (const a of acts) if (known.has(`${r.module}.${res}.${a}`)) await db.query('INSERT INTO role_permission (role_id, permission_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [ids[r.id], `${r.module}.${res}.${a}`]);
    }
  }
  let n = 0;
  for (const u of USERS as Array<{ id: string; status: string; access?: Record<string, string> }>) {
    if (!users[u.id] || u.status === 'suspended') continue;
    for (const m of MODULES) {
      const role = u.access?.[m];
      if (!role || !ids[role]) continue;
      await db.query('INSERT INTO user_module_role (tenant_id, user_id, module_id, role_id) VALUES ($1, $2, $3, $4) ON CONFLICT (tenant_id, user_id, module_id) DO UPDATE SET role_id = EXCLUDED.role_id', [tenantId, users[u.id], m, ids[role]]);
      n++;
    }
  }
  return n;
}

const adminCtx = (tenantId: string, userId: string): Ctx => ({ tenantId, userId, access: { crm: 'admin', hr: 'admin', projects: 'admin', docs: 'admin', ...Object.fromEntries(OPS.map((m) => [m, 'admin'])) }, today: TODAY });

async function load(db: Db, ctx: Ctx, c: Coll, list: Rec[]) {
  await inTenant(db, ctx, async (tx) => {
    for (const r of list) await createRec(tx, ctx, c, r);
  });
  return list.length;
}

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

/** 8 phân hệ vận hành: người dùng giữ vai trò có sẵn <module>-<cấp> theo đúng cấp của vai trò giao diện (hậu tố của mã vai trò) */
async function seedOps(db: Db, tenantId: string, users: Record<string, string>, ctx: Ctx) {
  let n = 0;
  for (const u of USERS as Array<{ id: string; status: string; access?: Record<string, string> }>) {
    if (!users[u.id] || u.status === 'suspended') continue;
    for (const m of OPS) {
      const level = u.access?.[m]?.split('-').pop();
      if (!level) continue;
      const r = await db.query('SELECT id FROM role WHERE tenant_id IS NULL AND module_id = $1 AND code = $2', [m, level]);
      if (!r.rows[0]) continue;
      await db.query('INSERT INTO user_module_role (tenant_id, user_id, module_id, role_id) VALUES ($1, $2, $3, $4) ON CONFLICT (tenant_id, user_id, module_id) DO UPDATE SET role_id = EXCLUDED.role_id', [tenantId, users[u.id], m, r.rows[0].id]);
      n++;
    }
  }
  return { opsRoles: n, opsRows: await loadOpsData(db, ctx) };
}

const own = (o: Record<string, string>, k: string) => (Object.hasOwn(o, k) ? o[k] : undefined);

/** Nạp dữ liệu mẫu của 8 phân hệ vận hành; remap đổi mã người dùng của bộ mẫu sang người của tenant */
async function loadOpsData(db: Db, ctx: Ctx, remap?: Record<string, string>) {
  let rows = 0;
  for (const m of OPS) {
    // thay đúng nguyên giá trị chuỗi (mã người dùng, tên mặt hàng, công đoạn) ở mọi cấp; không đụng khoá hay chuỗi dài hơn
    const walk = (x: unknown): unknown => (typeof x === 'string' ? (remap ? (own(remap, x) ?? own(VI_NAMES, x) ?? x) : x)
      : Array.isArray(x) ? x.map(walk) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, walk(v)])) : x);
    const state = walk(clone(OPS_SEED[m]('vvs'))) as Record<string, unknown>;
    const lists = new Set((MOD_COLLECTIONS as Record<string, string[]>)[m]);
    for (const [k, v] of Object.entries(state)) {
      if (lists.has(k)) rows += await load(db, ctx, collOf(m, k), v as Rec[]);
      else rows += await load(db, ctx, collOf(m, 'kv'), [{ id: k, value: v }]);
    }
  }
  return rows;
}

/** Tên tiếng Việt cho tên mặt hàng, công đoạn và trung tâm máy trong bộ dữ liệu vận hành mẫu (khớp nguyên giá trị) */
const VI_NAMES: Record<string, string> = {
  'VVS Gateway G1': 'Cổng IoT G1', 'VVS Gateway G2': 'Cổng IoT G2', 'Sensor node S2': 'Nút cảm biến S2',
  'Gateway mainboard (SMT)': 'Mạch chính cổng IoT (SMT)', 'Sensor board (SMT)': 'Mạch cảm biến (SMT)', 'MCU ARM Cortex-M4': 'Vi điều khiển ARM Cortex-M4',
  'LTE Cat-1 module': 'Mô-đun LTE Cat-1', 'Gateway enclosure': 'Vỏ cổng IoT', 'Sensor enclosure': 'Vỏ cảm biến', '12 V power supply': 'Nguồn 12 V',
  'Antenna 4G': 'Ăng-ten 4G', 'Temperature / humidity chip': 'Chip nhiệt độ / độ ẩm', 'Battery 3.6 V 2.6 Ah': 'Pin 3,6 V 2,6 Ah',
  'Passive components kit': 'Bộ linh kiện thụ động', 'Screw M2.5': 'Vít M2.5',
  'SMT placement and reflow': 'Gắn linh kiện SMT và hàn nhiệt', 'Final assembly': 'Lắp ráp hoàn thiện', 'Functional test and burn-in': 'Kiểm tra chức năng và chạy thử tải',
  'Calibration': 'Hiệu chuẩn', 'Pack and label': 'Đóng gói và dán nhãn', 'SMT line': 'Dây chuyền SMT', 'Assembly': 'Lắp ráp', 'Test & burn-in': 'Kiểm tra và chạy thử tải', 'Packing': 'Đóng gói',
};

/** anphu: người dùng tiếng Việt giữ các vai trò vận hành; bộ dữ liệu vận hành của vvs dùng lại với người của anphu */
const ANPHU_OPS_ROLES: Record<string, string> = { 'u-owner': 'admin', 'u-acct': 'manager', 'u-sales': 'member', 'u-team': 'member', 'u-guest': 'viewer', 'u-view': 'viewer', 'u-cashier': 'viewer' };
const ANPHU_OPS_USERS: Record<string, string> = { 'u-bao': 'u-team', 'u-quan': 'u-team', 'u-long': 'u-team', 'u-nam': 'u-sales', 'u-hieu': 'u-acct', 'u-trang': 'u-acct', 'u-thinh': 'u-owner' }; // kỹ thuật viên (long, nam, hieu) phải sang ba người khác nhau
export async function seedOpsVietnam(db: Db, tenantId: string, users: Record<string, string>) {
  let n = 0;
  for (const [code, level] of Object.entries(ANPHU_OPS_ROLES)) {
    for (const m of OPS) {
      const r = await db.query('SELECT id FROM role WHERE tenant_id IS NULL AND module_id = $1 AND code = $2', [m, level]);
      if (!r.rows[0] || !users[code]) continue;
      await db.query('INSERT INTO user_module_role (tenant_id, user_id, module_id, role_id) VALUES ($1, $2, $3, $4) ON CONFLICT (tenant_id, user_id, module_id) DO UPDATE SET role_id = EXCLUDED.role_id', [tenantId, users[code], m, r.rows[0].id]);
      n++;
    }
  }
  return { opsRoles: n, opsRows: await loadOpsData(db, adminCtx(tenantId, users['u-owner']), ANPHU_OPS_USERS) };
}


/** vvs: dữ liệu mẫu của giao diện */
export async function seedRecordsVvs(db: Db, tenantId: string, users: Record<string, string>) {
  const roles = await mirrorRoles(db, tenantId, users);
  const ctx = adminCtx(tenantId, users.ava);
  const out: Record<string, number> = { roles };
  out.contacts = await load(db, ctx, crm.contacts, clone(CONTACTS) as Rec[]);
  out.deals = await load(db, ctx, crm.deals, clone(DEALS) as Rec[]);
  out.quotes = await load(db, ctx, crm.quotes, clone(SEED_QUOTES) as Rec[]);
  const { profiles, leave } = seedHr('vvs');
  out.profiles = await load(db, ctx, hr.profiles, Object.entries(profiles).map(([id, p]) => ({ id, ...(p as object) })));
  out.leave = await load(db, ctx, hr.leave, leave as Rec[]);
  const att = seedAttendance(USERS, leave, '2026-11-02', '2026-11-20') as Record<string, [string, string]>;
  out.attendance = await load(db, ctx, hr.attendance, Object.entries(att).map(([k, v]) => { const [user, day] = k.split('|'); return { id: `${user}:${day}`, user, day, in: v[0], out: v[1] }; }));
  out.settings = await load(db, ctx, hr.settings, [{ id: 'rules', ...RULES }, { id: 'holidays', dates: HOLIDAYS }]);
  const slips = computeRun(USERS, profiles, leave, '2026-10', RULES, HOLIDAYS);
  out.runs = await load(db, ctx, hr.payrollRuns, Object.keys(slips).length ? [{ id: 'run-2026-10', month: '2026-10', status: 'paid', slips, createdBy: 'u-han', createdAt: '2026-10-28', paidAt: '2026-11-05' }] : []);
  const p = seedProjects('vvs') as unknown as Record<string, Rec[]>;
  out.projects = await load(db, ctx, projects.projects, p.projects);
  out.milestones = await load(db, ctx, projects.milestones, p.milestones);
  out.tasks = await load(db, ctx, projects.tasks, p.tasks);
  out.time = await load(db, ctx, projects.time, p.time);
  out.sheets = await load(db, ctx, projects.sheets, p.sheets);
  out.expenses = await load(db, ctx, projects.expenses, p.expenses);
  const d = seedDocs('vvs') as unknown as Record<string, Rec[]>;
  out.folders = await load(db, ctx, docs.folders, d.folders);
  out.documents = await load(db, ctx, docs.documents, d.docs.map(({ updatedAt, ...r }: any) => ({ ...r, editedOn: updatedAt })));
  Object.assign(out, await seedOps(db, tenantId, users, ctx));
  return out;
}

/** anphu: bộ dữ liệu tiếng Việt cho app mobile và demo (người dùng u-owner, u-sales, u-acct, u-team…) */
export async function seedRecordsVietnam(db: Db, tenantId: string, users: Record<string, string>) {
  const ctx = adminCtx(tenantId, users['u-owner']);
  const out: Record<string, number> = {};
  const line = (id: string, name: string, unit: string, qty: number, price: number, vat: string) => ({ id, name, unit, qty, price, discount: 0, vat });
  out.contacts = await load(db, ctx, crm.contacts, [
    { id: 'ap-c1', name: 'Lê Thị Hạnh', title: 'Trưởng phòng mua hàng', company: 'Công ty TNHH Hưng Thịnh', email: 'hanh.le@hungthinh.vn', phone: '0903 112 233', source: 'referral', status: 'customer', owner: 'u-sales', lastContact: '2026-11-20', created: '2026-03-02' },
    { id: 'ap-c2', name: 'Phạm Quốc Việt', title: 'Giám đốc', company: 'Công ty CP Xây dựng Đông Á', email: 'viet.pham@donga.vn', phone: '0912 445 566', source: 'events', status: 'prospect', owner: 'u-sales', lastContact: '2026-11-18', created: '2026-09-14' },
    { id: 'ap-c3', name: 'Nguyễn Hoài Nam', title: 'Kế toán trưởng', company: 'Công ty CP Xây dựng Đông Á', email: 'nam.nguyen@donga.vn', phone: '0938 778 899', source: 'referral', status: 'prospect', owner: 'u-team', lastContact: '2026-11-12', created: '2026-09-14' },
    { id: 'ap-c4', name: 'Võ Thanh Tùng', title: 'Chủ cửa hàng', company: 'Cửa hàng Tùng Phát', email: 'tung@tungphat.vn', phone: '0977 120 340', source: 'organic', status: 'lead', owner: 'u-team', lastContact: '2026-11-21', created: '2026-11-10' },
    { id: 'ap-c5', name: 'Đặng Mai Phương', title: 'Phó giám đốc', company: 'Siêu thị Bình Minh', email: 'phuong.dang@binhminh.vn', phone: '0905 667 788', source: 'outbound', status: 'prospect', owner: 'u-sales', lastContact: '2026-11-19', created: '2026-10-05' },
    { id: 'ap-c6', name: 'Trần Văn Lộc', title: 'Quản lý kho', company: 'Công ty TNHH Hưng Thịnh', email: 'loc.tran@hungthinh.vn', phone: '0933 909 010', source: 'referral', status: 'customer', owner: 'u-sales', lastContact: '2026-11-05', created: '2026-03-02' },
  ]);
  out.deals = await load(db, ctx, crm.deals, [
    { id: 'ap-d1', name: 'Gia hạn bản quyền ERP năm 2027', company: 'Công ty TNHH Hưng Thịnh', contact: 'ap-c1', owner: 'u-sales', value: 72000000, stage: 'negotiation', close: '2026-12-05' },
    { id: 'ap-d2', name: 'Triển khai ERP giai đoạn 1', company: 'Công ty CP Xây dựng Đông Á', contact: 'ap-c2', owner: 'u-sales', value: 380000000, stage: 'proposal', close: '2026-12-20' },
    { id: 'ap-d3', name: 'Máy chủ Dell PowerEdge x2', company: 'Siêu thị Bình Minh', contact: 'ap-c5', owner: 'u-sales', value: 179000000, stage: 'qualified', close: '2027-01-15' },
    { id: 'ap-d4', name: 'Đào tạo nhân sự kế toán', company: 'Công ty CP Xây dựng Đông Á', contact: 'ap-c3', owner: 'u-team', value: 26000000, stage: 'lead', close: '2027-01-30' },
    { id: 'ap-d5', name: 'Phần mềm bán hàng cho cửa hàng', company: 'Cửa hàng Tùng Phát', contact: 'ap-c4', owner: 'u-team', value: 36000000, stage: 'lead', close: '2027-02-10' },
    { id: 'ap-d6', name: 'Bảo trì hệ thống 12 tháng', company: 'Công ty TNHH Hưng Thịnh', contact: 'ap-c6', owner: 'u-sales', value: 48000000, stage: 'won', close: '2026-11-10' },
  ]);
  out.quotes = await load(db, ctx, crm.quotes, [
    { id: 'ap-q1', deal: 'ap-d1', company: 'Công ty TNHH Hưng Thịnh', contact: 'ap-c1', currency: 'VND', status: 'sent', createdBy: 'u-sales', createdAt: '2026-11-15', validUntil: '2026-12-15', lines: [line('l1', 'Phần mềm ERP bản quyền năm', 'Gói', 2, 36000000, 'exempt')] },
    { id: 'ap-q2', deal: 'ap-d2', company: 'Công ty CP Xây dựng Đông Á', contact: 'ap-c2', currency: 'VND', status: 'draft', createdBy: 'u-sales', createdAt: '2026-11-19', validUntil: '2026-12-19', lines: [line('l1', 'Phần mềm ERP bản quyền năm', 'Gói', 5, 36000000, 'exempt'), line('l2', 'Triển khai và đào tạo', 'Giờ', 200, 650000, '8')] },
  ]);
  out.tasks = await load(db, ctx, crm.tasks, [
    { id: 'ap-t1', title: 'Gọi lại chị Hạnh chốt gia hạn', kind: 'call', due: '2026-11-24', owner: 'u-sales', contact: 'ap-c1', deal: 'ap-d1', priority: 'high' },
    { id: 'ap-t2', title: 'Gửi báo giá bản cập nhật cho Đông Á', kind: 'email', due: '2026-11-25', owner: 'u-sales', contact: 'ap-c2', deal: 'ap-d2', priority: 'high' },
    { id: 'ap-t3', title: 'Hẹn demo tại cửa hàng Tùng Phát', kind: 'meeting', due: '2026-11-27', owner: 'u-team', contact: 'ap-c4', deal: 'ap-d5', priority: 'medium' },
    { id: 'ap-t4', title: 'Cập nhật thông tin liên hệ Bình Minh', kind: 'task', due: '2026-11-20', owner: 'u-team', done: true, priority: 'low' },
  ]);

  const staff: Array<[string, number, number, string]> = [['u-owner', 60000000, 5000000, '2021-01-04'], ['u-sales', 25000000, 2000000, '2022-03-14'], ['u-acct', 30000000, 2000000, '2021-08-02'], ['u-cashier', 14000000, 0, '2024-02-19'], ['u-team', 18000000, 1000000, '2025-06-01'], ['u-guest', 12000000, 0, '2025-09-15']];
  const profiles = Object.fromEntries(staff.map(([id, salary, allowance]) => [id, { salary, allowance, contract: 'indefinite', contractEnd: '', dependents: id === 'u-owner' ? 2 : 0, bank: 'Vietcombank', taxCode: '' }]));
  out.profiles = await load(db, ctx, hr.profiles, Object.entries(profiles).map(([id, p]) => ({ id, ...p })));
  out.leave = await load(db, ctx, hr.leave, [
    { id: 'ap-l1', user: 'u-sales', type: 'annual', from: '2026-11-10', to: '2026-11-11', reason: 'Việc gia đình', status: 'approved', createdAt: '2026-11-03', decidedBy: 'u-owner' },
    { id: 'ap-l2', user: 'u-team', type: 'annual', from: '2026-12-07', to: '2026-12-09', reason: 'Về quê', status: 'pending', createdAt: '2026-11-20' },
    { id: 'ap-l3', user: 'u-cashier', type: 'sick', from: '2026-11-18', to: '2026-11-18', reason: 'Sốt', status: 'approved', createdAt: '2026-11-18', decidedBy: 'u-acct' },
  ]);
  const att: Rec[] = [];
  for (const user of ['u-sales', 'u-team', 'u-acct']) for (const day of ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20']) att.push({ id: `${user}:${day}`, user, day, in: '08:4' + (user.length % 9), out: '17:3' + (day.length % 7) });
  out.attendance = await load(db, ctx, hr.attendance, att);
  out.settings = await load(db, ctx, hr.settings, [{ id: 'rules', ...RULES }, { id: 'holidays', dates: HOLIDAYS }]);
  const slips = computeRun(staff.map(([id, , , joined]) => ({ id, status: 'active', joined })), profiles, [], '2026-10', RULES, HOLIDAYS);
  out.runs = await load(db, ctx, hr.payrollRuns, [{ id: 'run-2026-10', month: '2026-10', status: 'paid', slips, createdBy: 'u-acct', createdAt: '2026-10-28', paidAt: '2026-11-05' }]);

  out.projects = await load(db, ctx, projects.projects, [
    { id: 'ap-pj1', code: 'ERPDA', name: 'Triển khai ERP cho Đông Á', client: 'Công ty CP Xây dựng Đông Á', manager: 'u-team', status: 'active', start: '2026-11-02', end: '2027-02-26', budget: 380000000, members: [{ user: 'u-team', rate: 450000 }, { user: 'u-sales', rate: null }], description: 'Triển khai bán hàng, kho và kế toán cho công ty xây dựng.' },
    { id: 'ap-pj2', code: 'HTBT', name: 'Bảo trì hệ thống Hưng Thịnh', client: 'Công ty TNHH Hưng Thịnh', manager: 'u-sales', status: 'active', start: '2026-11-10', end: '2027-11-09', budget: 48000000, members: [{ user: 'u-sales', rate: null }, { user: 'u-team', rate: 450000 }], description: 'Hỗ trợ và bảo trì 12 tháng.' },
  ]);
  out.milestones = await load(db, ctx, projects.milestones, [
    { id: 'ap-m1', project: 'ap-pj1', name: 'Khảo sát và thiết kế', due: '2026-11-27', done: true },
    { id: 'ap-m2', project: 'ap-pj1', name: 'Nhập dữ liệu cũ', due: '2026-12-18', done: false },
    { id: 'ap-m3', project: 'ap-pj1', name: 'Chạy thử và đào tạo', due: '2027-01-29', done: false },
  ]);
  out.tasks = await load(db, ctx, projects.tasks, [
    { id: 'ap-tk1', project: 'ap-pj1', title: 'Khảo sát quy trình bán hàng', status: 'done', assignee: 'u-team', due: '2026-11-13', estimate: 16, milestone: 'ap-m1', priority: 'high' },
    { id: 'ap-tk2', project: 'ap-pj1', title: 'Thiết kế danh mục hàng hoá', status: 'done', assignee: 'u-team', due: '2026-11-20', estimate: 12, milestone: 'ap-m1', priority: 'medium' },
    { id: 'ap-tk3', project: 'ap-pj1', title: 'Làm sạch dữ liệu khách hàng', status: 'doing', assignee: 'u-sales', due: '2026-12-04', estimate: 24, milestone: 'ap-m2', priority: 'high' },
    { id: 'ap-tk4', project: 'ap-pj1', title: 'Nhập tồn kho đầu kỳ', status: 'todo', assignee: 'u-team', due: '2026-12-11', estimate: 20, milestone: 'ap-m2', priority: 'medium' },
    { id: 'ap-tk5', project: 'ap-pj2', title: 'Cài đặt bản cập nhật quý 4', status: 'review', assignee: 'u-team', due: '2026-11-26', estimate: 6, priority: 'medium' },
    { id: 'ap-tk6', project: 'ap-pj2', title: 'Tập huấn lại thu ngân', status: 'todo', assignee: 'u-sales', due: '2026-12-02', estimate: 4, priority: 'low' },
  ]);
  out.time = await load(db, ctx, projects.time, [
    { id: 'ap-te1', project: 'ap-pj1', task: 'ap-tk1', user: 'u-team', date: '2026-11-11', hours: 8, note: 'Phỏng vấn bộ phận bán hàng', status: 'approved', sheet: 'ap-ts1' },
    { id: 'ap-te2', project: 'ap-pj1', task: 'ap-tk2', user: 'u-team', date: '2026-11-12', hours: 6, note: '', status: 'approved', sheet: 'ap-ts1' },
    { id: 'ap-te3', project: 'ap-pj1', task: 'ap-tk3', user: 'u-sales', date: '2026-11-18', hours: 5, note: 'Rà trùng khách hàng', status: 'draft', sheet: null },
    { id: 'ap-te4', project: 'ap-pj2', task: 'ap-tk5', user: 'u-team', date: '2026-11-19', hours: 3, note: '', status: 'draft', sheet: null },
  ]);
  out.sheets = await load(db, ctx, projects.sheets, [{ id: 'ap-ts1', project: 'ap-pj1', user: 'u-team', week: '2026-11-09', status: 'approved', submittedAt: '2026-11-13', decidedBy: 'auto', note: '' }]);
  out.expenses = await load(db, ctx, projects.expenses, [{ id: 'ap-px1', project: 'ap-pj1', date: '2026-11-12', description: 'Đi lại khảo sát tại công trình', amount: 1850000, category: 'travel' }]);

  const V = (v: number, file: string, size: number, by: string, at: string, note = '') => ({ v, file, size, by, at, note });
  out.folders = await load(db, ctx, docs.folders, [{ id: 'ap-f1', name: 'Hợp đồng' }, { id: 'ap-f2', name: 'Chính sách nội bộ' }, { id: 'ap-f3', name: 'Dự án', parent: undefined }]);
  out.documents = await load(db, ctx, docs.documents, [
    { id: 'ap-doc1', name: 'Hợp đồng ERP Đông Á (bản nháp)', folder: 'ap-f1', category: 'contract', owner: 'u-sales', status: 'draft', tags: ['hợp đồng', 'erp'], versions: [V(1, 'hop-dong-erp-dong-a.docx', 180000, 'u-sales', '2026-11-19')], share: [], links: [{ type: 'deal', id: 'ap-d2', label: 'Triển khai ERP giai đoạn 1' }] },
    { id: 'ap-doc2', name: 'Hợp đồng bảo trì Hưng Thịnh 2026-2027', folder: 'ap-f1', category: 'contract', owner: 'u-sales', status: 'approved', approvedVersion: 1, expires: '2027-11-09', tags: ['hợp đồng', 'bảo trì'], versions: [V(1, 'hop-dong-bao-tri-hung-thinh.pdf', 540000, 'u-sales', '2026-11-08', 'Đã ký')], share: [] },
    { id: 'ap-doc3', name: 'Quy chế làm việc từ xa', folder: 'ap-f2', category: 'policy', owner: 'u-acct', status: 'draft', tags: ['chính sách'], versions: [V(1, 'quy-che-lam-viec-tu-xa.docx', 64000, 'u-acct', '2026-11-17')], share: [] },
    { id: 'ap-doc4', name: 'Biên bản khảo sát quy trình bán hàng', folder: 'ap-f3', category: 'report', owner: 'u-team', status: 'draft', tags: ['khảo sát'], versions: [V(1, 'bien-ban-khao-sat.pdf', 320000, 'u-team', '2026-11-14')], share: [], links: [{ type: 'project', id: 'ap-pj1', label: 'ERPDA · Triển khai ERP cho Đông Á' }] },
  ]);
  return out;
}
