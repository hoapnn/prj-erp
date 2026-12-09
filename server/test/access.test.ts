// 0008 access: danh mục module/quyền, vai trò có sẵn và vai trò riêng, phạm vi, phòng ban, quy tắc phê duyệt (Q21–Q23)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { type Ctx, type Db, type Tx, inTenant } from '../src/db';
import { TODAY, freshDb } from './setup';

let db: Db;
let ids: Awaited<ReturnType<typeof freshDb>>['ids'];
const ctxOf = (tenant: string): Ctx => ({ tenantId: ids[tenant].id, userId: ids[tenant].users['u-owner'], access: {}, today: TODAY });
const sql = (tenant: string, text: string, params: unknown[] = []) => inTenant(db, ctxOf(tenant), (tx: Tx) => tx.query(text, params));
const session = async (tenant: string, user: string) => (await db.query('SELECT * FROM resolve_session($1, $2)', [tenant, user])).rows[0];

beforeAll(async () => {
  ({ db, ids } = await freshDb());
});
afterAll(() => db.end());

describe('danh mục và vai trò có sẵn', () => {
  it('quyền nạp từ ma trận frontend; mỗi module có 4 vai trò có sẵn', async () => {
    expect((await db.query("SELECT count(*)::int AS n FROM permission WHERE module_id = 'crm'")).rows[0].n).toBeGreaterThan(30);
    expect((await db.query('SELECT count(*)::int AS n FROM role WHERE tenant_id IS NULL')).rows[0].n).toBe(40);
    await expect(db.query("INSERT INTO permission (id, module_id, resource, action) VALUES ('kho.items.view', 'kho', 'items', 'view')")).rejects.toMatchObject({ code: '23503' });
  });
  it('đăng nhập trả cấp, quyền chi tiết và phạm vi; vai trò cũ giữ nguyên (user_access là view)', async () => {
    const s = await session('anphu', 'u-acct');
    expect(s.access).toEqual({ sales: 'viewer', finance: 'manager', procurement: 'manager', assets: 'manager' });
    expect(s.perms).toContain('finance.invoices.issue');
    expect(s.perms).not.toContain('finance.periods.reopen');
    expect(s.perms).not.toContain('sales.orders.create');
    expect(s.scopes).toEqual({ sales: 'all', finance: 'all', procurement: 'all', assets: 'all' });
    expect((await sql('anphu', "SELECT role FROM user_access WHERE module = 'finance' AND user_id = $1", [ids.anphu.users['u-acct']])).rows).toEqual([{ role: 'manager' }]);
    expect((await session('anphu', 'u-owner')).perms).toContain('finance.periods.reopen');
  });
  it('tenant không sửa, không thêm quyền cho vai trò có sẵn; không gán vai trò khác module', async () => {
    const viewer = (await sql('anphu', "SELECT id FROM role WHERE tenant_id IS NULL AND module_id = 'finance' AND code = 'viewer'")).rows[0].id;
    await expect(sql('anphu', "UPDATE role SET name = 'x', version = version + 1 WHERE id = $1", [viewer])).resolves.toMatchObject({ rowCount: 0 });
    await expect(sql('anphu', "INSERT INTO role_permission (role_id, permission_id) VALUES ($1, 'finance.invoices.issue')", [viewer])).rejects.toMatchObject({ code: 'VV015' });
    await expect(db.query("UPDATE role SET name = 'x' WHERE id = $1", [viewer])).rejects.toMatchObject({ code: 'VV015' });
    const salesViewer = (await sql('anphu', "SELECT id FROM role WHERE tenant_id IS NULL AND module_id = 'sales' AND code = 'viewer'")).rows[0].id;
    await expect(sql('anphu', "INSERT INTO user_module_role (tenant_id, user_id, module_id, role_id) VALUES ($1, $2, 'finance', $3)", [ids.anphu.id, ids.anphu.users['u-view'], salesViewer]))
      .rejects.toMatchObject({ code: 'VV015' });
  });
});

describe('vai trò riêng của tenant (Q21)', () => {
  let roleId: string;
  it('kế toán công nợ: xem hoá đơn, thu tiền, không phát hành; quyền khác cần quyền xem cùng tài nguyên', async () => {
    roleId = (await sql('anphu', "INSERT INTO role (tenant_id, module_id, code, name, level, scope) VALUES ($1, 'finance', 'ar-clerk', 'Kế toán công nợ', 'member', 'department') RETURNING id", [ids.anphu.id])).rows[0].id;
    await expect(sql('anphu', "INSERT INTO role_permission (role_id, permission_id) VALUES ($1, 'finance.payments.create')", [roleId])).rejects.toMatchObject({ code: 'VV015' });
    await sql('anphu', "INSERT INTO role_permission (role_id, permission_id) VALUES ($1, 'finance.invoices.view'), ($1, 'finance.payments.view'), ($1, 'finance.payments.create')", [roleId]);
    await expect(sql('anphu', "INSERT INTO role_permission (role_id, permission_id) VALUES ($1, 'sales.orders.view')", [roleId])).rejects.toMatchObject({ code: 'VV015' });
    await sql('anphu', "UPDATE user_module_role SET role_id = $1 WHERE user_id = $2 AND module_id = 'finance'", [roleId, ids.anphu.users['u-cashier']]);
    const s = await session('anphu', 'u-cashier');
    expect(s.perms).toEqual(['finance.invoices.view', 'finance.payments.create', 'finance.payments.view']);
    expect(s.scopes).toEqual({ finance: 'department' });
    // tenant khác không thấy vai trò này
    expect((await sql('minhlong', 'SELECT count(*)::int AS n FROM role WHERE id = $1', [roleId])).rows[0].n).toBe(0);
  });
  it('API xét quyền chi tiết: vai trò không có finance.invoices.issue thì 403 dù cấp là member', async () => {
    const app = buildApp({ db, today: TODAY });
    const r = await app.inject({ method: 'POST', url: '/api/v1/finance/invoices/00000000-0000-0000-0000-000000000000/issue', headers: { 'x-tenant': 'anphu', 'x-user': 'u-cashier' }, payload: { version: 1 } });
    expect(r.statusCode).toBe(403);
    expect(r.json().message).toContain('finance.invoices.issue');
    await app.close();
  });
  it('vai trò không xoá (ngừng dùng), sửa phải tăng version; phạm vi thêm theo chi nhánh', async () => {
    await expect(sql('anphu', 'DELETE FROM role WHERE id = $1', [roleId])).rejects.toMatchObject({ code: '42501' });
    await expect(sql('anphu', "UPDATE role SET scope = 'all' WHERE id = $1", [roleId])).rejects.toMatchObject({ code: 'VV006' });
    const hq = (await sql('anphu', "SELECT id FROM branch WHERE code = 'HO'")).rows[0].id;
    await sql('anphu', "INSERT INTO role_scope (role_id, scope_kind, ref_id) VALUES ($1, 'branch', $2)", [roleId, hq]);
    expect((await sql('anphu', 'SELECT tenant_id FROM role_scope WHERE role_id = $1', [roleId])).rows[0].tenant_id).toBe(ids.anphu.id);
  });
});

describe('phòng ban (Q22) và phê duyệt (Q23)', () => {
  it('nhiều phòng ban, một phòng chính; cây phòng ban không vòng', async () => {
    const d = async (code: string, parent: string | null = null) => (await sql('anphu', 'INSERT INTO department (tenant_id, code, name, parent_id) VALUES ($1, $2, $2, $3) RETURNING id', [ids.anphu.id, code, parent])).rows[0].id;
    const kd = await d('KD');
    const kd1 = await d('KD1', kd);
    const kt = await d('KT');
    await expect(sql('anphu', 'UPDATE department SET parent_id = $1 WHERE id = $2', [kd1, kd])).rejects.toMatchObject({ code: 'VV001' });
    const u = ids.anphu.users['u-sales'];
    await sql('anphu', 'INSERT INTO user_department (tenant_id, user_id, department_id, is_primary) VALUES ($1, $2, $3, true), ($1, $2, $4, false)', [ids.anphu.id, u, kd1, kt]);
    await expect(sql('anphu', 'UPDATE user_department SET is_primary = true WHERE department_id = $1', [kt])).rejects.toMatchObject({ code: '23505' });
  });
  it('chọn quy tắc cụ thể nhất theo ngưỡng và chi nhánh; bước duyệt phải trỏ người/vai trò hợp lệ', async () => {
    const hq = (await sql('anphu', "SELECT id FROM branch WHERE code = 'HO'")).rows[0].id;
    const rule = async (name: string, min: number, branch: string | null = null) => (await sql('anphu', "INSERT INTO approval_rule (tenant_id, doc_type, name, min_amount, branch_id) VALUES ($1, 'sales_order', $2, $3, $4) RETURNING id", [ids.anphu.id, name, min, branch])).rows[0].id;
    const small = await rule('Từ 50 triệu', 50e6);
    const big = await rule('Từ 500 triệu', 500e6);
    const hqBig = await rule('Trụ sở từ 500 triệu', 500e6, hq);
    const pick = async (amount: number, branch: string | null = null) => (await sql('anphu', "SELECT approval_rule_for('sales_order', $1, $2) AS id", [amount, branch])).rows[0].id;
    expect(await pick(10e6)).toBeNull();
    expect(await pick(60e6)).toBe(small);
    expect(await pick(600e6)).toBe(big);
    expect(await pick(600e6, hq)).toBe(hqBig);
    await sql('anphu', "INSERT INTO approval_step (tenant_id, rule_id, seq, approver_kind) VALUES ($1, $2, 1, 'department_head')", [ids.anphu.id, big]);
    await sql('anphu', "INSERT INTO approval_step (tenant_id, rule_id, seq, approver_kind, approver_ref) VALUES ($1, $2, 2, 'user', $3)", [ids.anphu.id, big, ids.anphu.users['u-owner']]);
    await expect(sql('anphu', "INSERT INTO approval_step (tenant_id, rule_id, seq, approver_kind, approver_ref) VALUES ($1, $2, 3, 'user', $3)", [ids.anphu.id, big, ids.minhlong.users['u-owner']])).rejects.toMatchObject({ code: 'VV015' });
    await expect(sql('anphu', "INSERT INTO approval_step (tenant_id, rule_id, seq, approver_kind) VALUES ($1, $2, 3, 'user')", [ids.anphu.id, big])).rejects.toMatchObject({ code: '23514' });
  });
  it('uỷ quyền phê duyệt chưa bật thì không ghi được; bật rồi mới ghi', async () => {
    const ins = () => sql('anphu', "INSERT INTO approval_delegation (tenant_id, from_user, to_user, from_date, to_date) VALUES ($1, $2, $3, '2026-12-01', '2026-12-10')", [ids.anphu.id, ids.anphu.users['u-owner'], ids.anphu.users['u-acct']]);
    await expect(ins()).rejects.toMatchObject({ code: 'VV016' });
    await sql('anphu', 'UPDATE business_settings SET approval_delegation = true, version = version + 1');
    await expect(ins()).resolves.toMatchObject({ rowCount: 1 });
  });
});

