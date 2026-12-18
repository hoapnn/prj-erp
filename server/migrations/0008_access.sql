-- Phân quyền theo vai trò và phạm vi (Q21 = B, sẵn đường cho C), nhiều phòng ban (Q22), quy tắc phê duyệt (Q23).
-- DB Plan v3, Phần D dòng 0008. Nguyên tắc:
--   · Danh mục module và quyền là dữ liệu (module, permission), nạp từ src/platform/data/erp.js (PERMISSIONS) để
--     frontend và CSDL dùng chung một danh sách; gõ sai tên module/quyền là lỗi khoá ngoại, không mất quyền âm thầm (Report P1).
--   · Mỗi người một vai trò mỗi module (user_module_role). Vai trò có sẵn (tenant_id null): viewer/member/manager/admin
--     cho từng module; tenant tự tạo vai trò riêng. Mọi vai trò có `level` để API cũ (need(ctx, module, level)) vẫn chạy.
--   · Phạm vi dữ liệu: role.scope (own/team/department/all) + role_scope (chi nhánh/kho/dự án) để mở rộng không đổi schema.
--   · user_access (0001) thành VIEW chỉ đọc trên user_module_role, giữ tương thích.
-- Mã lỗi mới: VV015 vai trò có sẵn/không hợp lệ · VV016 uỷ quyền phê duyệt chưa bật

CREATE TABLE module (
  id text PRIMARY KEY CHECK (id ~ '^[a-z][a-z0-9_]{1,30}$'),
  name text NOT NULL
);
INSERT INTO module (id, name) VALUES
  ('crm', 'CRM'),
  ('admin', 'Administration'),
  ('sales', 'Sales'),
  ('hr', 'People & HR'),
  ('finance', 'Finance'),
  ('inventory', 'Inventory'),
  ('procurement', 'Purchasing'),
  ('projects', 'Projects'),
  ('docs', 'Documents'),
  ('assets', 'Assets');

CREATE TABLE permission (
  id text PRIMARY KEY,                       -- 'sales.orders.create'
  module_id text NOT NULL REFERENCES module(id),
  resource text NOT NULL,
  action text NOT NULL,
  UNIQUE (module_id, resource, action),
  CHECK (id = module_id || '.' || resource || '.' || action)
);
INSERT INTO permission (id, module_id, resource, action) VALUES
  ('crm.dashboard.view', 'crm', 'dashboard', 'view'), ('crm.contacts.view', 'crm', 'contacts', 'view'), ('crm.contacts.create', 'crm', 'contacts', 'create'), ('crm.contacts.edit', 'crm', 'contacts', 'edit'), ('crm.contacts.delete', 'crm', 'contacts', 'delete'), ('crm.contacts.export', 'crm', 'contacts', 'export'),
  ('crm.companies.view', 'crm', 'companies', 'view'), ('crm.companies.create', 'crm', 'companies', 'create'), ('crm.companies.edit', 'crm', 'companies', 'edit'), ('crm.deals.view', 'crm', 'deals', 'view'), ('crm.deals.create', 'crm', 'deals', 'create'), ('crm.deals.edit', 'crm', 'deals', 'edit'),
  ('crm.deals.delete', 'crm', 'deals', 'delete'), ('crm.deals.export', 'crm', 'deals', 'export'), ('crm.deals.approve', 'crm', 'deals', 'approve'), ('crm.quotes.view', 'crm', 'quotes', 'view'), ('crm.quotes.create', 'crm', 'quotes', 'create'), ('crm.quotes.edit', 'crm', 'quotes', 'edit'),
  ('crm.quotes.delete', 'crm', 'quotes', 'delete'), ('crm.quotes.export', 'crm', 'quotes', 'export'), ('crm.tasks.view', 'crm', 'tasks', 'view'), ('crm.tasks.create', 'crm', 'tasks', 'create'), ('crm.tasks.edit', 'crm', 'tasks', 'edit'), ('crm.tasks.delete', 'crm', 'tasks', 'delete'),
  ('crm.inbox.view', 'crm', 'inbox', 'view'), ('crm.inbox.reply', 'crm', 'inbox', 'reply'), ('crm.inbox.assign', 'crm', 'inbox', 'assign'), ('crm.inbox.close', 'crm', 'inbox', 'close'), ('crm.calendar.view', 'crm', 'calendar', 'view'), ('crm.reports.view', 'crm', 'reports', 'view'),
  ('crm.reports.export', 'crm', 'reports', 'export'), ('crm.channels.view', 'crm', 'channels', 'view'), ('crm.channels.manage', 'crm', 'channels', 'manage'), ('crm.settings.view', 'crm', 'settings', 'view'), ('crm.settings.manage', 'crm', 'settings', 'manage'), ('admin.users.view', 'admin', 'users', 'view'),
  ('admin.users.invite', 'admin', 'users', 'invite'), ('admin.users.edit', 'admin', 'users', 'edit'), ('admin.users.suspend', 'admin', 'users', 'suspend'), ('admin.users.delete', 'admin', 'users', 'delete'), ('admin.users.impersonate', 'admin', 'users', 'impersonate'), ('admin.org.view', 'admin', 'org', 'view'),
  ('admin.org.edit', 'admin', 'org', 'edit'), ('admin.roles.view', 'admin', 'roles', 'view'), ('admin.roles.edit', 'admin', 'roles', 'edit'), ('admin.modules.view', 'admin', 'modules', 'view'), ('admin.modules.manage', 'admin', 'modules', 'manage'), ('admin.security.view', 'admin', 'security', 'view'),
  ('admin.security.manage', 'admin', 'security', 'manage'), ('admin.audit.view', 'admin', 'audit', 'view'), ('admin.audit.export', 'admin', 'audit', 'export'), ('sales.dashboard.view', 'sales', 'dashboard', 'view'), ('sales.orders.view', 'sales', 'orders', 'view'), ('sales.orders.create', 'sales', 'orders', 'create'),
  ('sales.orders.edit', 'sales', 'orders', 'edit'), ('sales.orders.delete', 'sales', 'orders', 'delete'), ('sales.orders.export', 'sales', 'orders', 'export'), ('sales.deliveries.view', 'sales', 'deliveries', 'view'), ('sales.deliveries.create', 'sales', 'deliveries', 'create'), ('sales.deliveries.edit', 'sales', 'deliveries', 'edit'),
  ('sales.products.view', 'sales', 'products', 'view'), ('sales.products.edit', 'sales', 'products', 'edit'), ('sales.customers.view', 'sales', 'customers', 'view'), ('hr.dashboard.view', 'hr', 'dashboard', 'view'), ('hr.employees.view', 'hr', 'employees', 'view'), ('hr.employees.create', 'hr', 'employees', 'create'),
  ('hr.employees.edit', 'hr', 'employees', 'edit'), ('hr.employees.delete', 'hr', 'employees', 'delete'), ('hr.leave.view', 'hr', 'leave', 'view'), ('hr.leave.create', 'hr', 'leave', 'create'), ('hr.leave.approve', 'hr', 'leave', 'approve'), ('hr.attendance.view', 'hr', 'attendance', 'view'),
  ('hr.attendance.create', 'hr', 'attendance', 'create'), ('hr.attendance.edit', 'hr', 'attendance', 'edit'), ('hr.payroll.view', 'hr', 'payroll', 'view'), ('hr.payroll.edit', 'hr', 'payroll', 'edit'), ('hr.payroll.approve', 'hr', 'payroll', 'approve'), ('finance.dashboard.view', 'finance', 'dashboard', 'view'),
  ('finance.invoices.view', 'finance', 'invoices', 'view'), ('finance.invoices.create', 'finance', 'invoices', 'create'), ('finance.invoices.edit', 'finance', 'invoices', 'edit'), ('finance.invoices.delete', 'finance', 'invoices', 'delete'), ('finance.payments.view', 'finance', 'payments', 'view'), ('finance.payments.create', 'finance', 'payments', 'create'),
  ('finance.payments.delete', 'finance', 'payments', 'delete'), ('finance.receivables.view', 'finance', 'receivables', 'view'), ('finance.receivables.export', 'finance', 'receivables', 'export'), ('finance.payables.view', 'finance', 'payables', 'view'), ('finance.payables.create', 'finance', 'payables', 'create'), ('finance.payables.export', 'finance', 'payables', 'export'),
  ('inventory.dashboard.view', 'inventory', 'dashboard', 'view'), ('inventory.items.view', 'inventory', 'items', 'view'), ('inventory.items.create', 'inventory', 'items', 'create'), ('inventory.items.edit', 'inventory', 'items', 'edit'), ('inventory.items.delete', 'inventory', 'items', 'delete'), ('inventory.stock.view', 'inventory', 'stock', 'view'),
  ('inventory.stock.create', 'inventory', 'stock', 'create'), ('inventory.stock.approve', 'inventory', 'stock', 'approve'), ('inventory.warehouses.view', 'inventory', 'warehouses', 'view'), ('inventory.warehouses.edit', 'inventory', 'warehouses', 'edit'), ('procurement.dashboard.view', 'procurement', 'dashboard', 'view'), ('procurement.requests.view', 'procurement', 'requests', 'view'),
  ('procurement.requests.create', 'procurement', 'requests', 'create'), ('procurement.requests.approve', 'procurement', 'requests', 'approve'), ('procurement.orders.view', 'procurement', 'orders', 'view'), ('procurement.orders.create', 'procurement', 'orders', 'create'), ('procurement.orders.edit', 'procurement', 'orders', 'edit'), ('procurement.orders.approve', 'procurement', 'orders', 'approve'),
  ('procurement.receipts.view', 'procurement', 'receipts', 'view'), ('procurement.receipts.create', 'procurement', 'receipts', 'create'), ('procurement.bills.view', 'procurement', 'bills', 'view'), ('procurement.bills.create', 'procurement', 'bills', 'create'), ('procurement.vendors.view', 'procurement', 'vendors', 'view'), ('procurement.vendors.create', 'procurement', 'vendors', 'create'),
  ('procurement.vendors.edit', 'procurement', 'vendors', 'edit'), ('procurement.settings.view', 'procurement', 'settings', 'view'), ('procurement.settings.manage', 'procurement', 'settings', 'manage'), ('projects.dashboard.view', 'projects', 'dashboard', 'view'), ('projects.projects.view', 'projects', 'projects', 'view'), ('projects.projects.create', 'projects', 'projects', 'create'),
  ('projects.projects.edit', 'projects', 'projects', 'edit'), ('projects.projects.delete', 'projects', 'projects', 'delete'), ('projects.tasks.view', 'projects', 'tasks', 'view'), ('projects.tasks.create', 'projects', 'tasks', 'create'), ('projects.tasks.edit', 'projects', 'tasks', 'edit'), ('projects.tasks.delete', 'projects', 'tasks', 'delete'),
  ('projects.timesheets.view', 'projects', 'timesheets', 'view'), ('projects.timesheets.create', 'projects', 'timesheets', 'create'), ('projects.timesheets.approve', 'projects', 'timesheets', 'approve'), ('projects.budget.view', 'projects', 'budget', 'view'), ('projects.budget.edit', 'projects', 'budget', 'edit'), ('projects.settings.view', 'projects', 'settings', 'view'),
  ('projects.settings.manage', 'projects', 'settings', 'manage'), ('docs.dashboard.view', 'docs', 'dashboard', 'view'), ('docs.documents.view', 'docs', 'documents', 'view'), ('docs.documents.create', 'docs', 'documents', 'create'), ('docs.documents.edit', 'docs', 'documents', 'edit'), ('docs.documents.delete', 'docs', 'documents', 'delete'),
  ('docs.documents.share', 'docs', 'documents', 'share'), ('docs.folders.view', 'docs', 'folders', 'view'), ('docs.folders.manage', 'docs', 'folders', 'manage'), ('docs.approvals.view', 'docs', 'approvals', 'view'), ('docs.approvals.create', 'docs', 'approvals', 'create'), ('docs.approvals.approve', 'docs', 'approvals', 'approve'),
  ('assets.dashboard.view', 'assets', 'dashboard', 'view'), ('assets.assets.view', 'assets', 'assets', 'view'), ('assets.assets.create', 'assets', 'assets', 'create'), ('assets.assets.edit', 'assets', 'assets', 'edit'), ('assets.assets.delete', 'assets', 'assets', 'delete'), ('assets.assets.assign', 'assets', 'assets', 'assign'),
  ('assets.assets.export', 'assets', 'assets', 'export'), ('assets.subscriptions.view', 'assets', 'subscriptions', 'view'), ('assets.subscriptions.create', 'assets', 'subscriptions', 'create'), ('assets.subscriptions.edit', 'assets', 'subscriptions', 'edit'), ('assets.subscriptions.delete', 'assets', 'subscriptions', 'delete'), ('assets.subscriptions.assign', 'assets', 'subscriptions', 'assign'),
  ('assets.requests.view', 'assets', 'requests', 'view'), ('assets.requests.create', 'assets', 'requests', 'create'), ('assets.requests.approve', 'assets', 'requests', 'approve'), ('assets.maintenance.view', 'assets', 'maintenance', 'view'), ('assets.maintenance.create', 'assets', 'maintenance', 'create'), ('assets.maintenance.edit', 'assets', 'maintenance', 'edit'),
  ('assets.counts.view', 'assets', 'counts', 'view'), ('assets.counts.create', 'assets', 'counts', 'create'), ('assets.counts.approve', 'assets', 'counts', 'approve'), ('assets.disposals.view', 'assets', 'disposals', 'view'), ('assets.disposals.create', 'assets', 'disposals', 'create'), ('assets.disposals.approve', 'assets', 'disposals', 'approve'),
  ('assets.depreciation.view', 'assets', 'depreciation', 'view'), ('assets.depreciation.manage', 'assets', 'depreciation', 'manage'), ('assets.reports.view', 'assets', 'reports', 'view'), ('assets.reports.export', 'assets', 'reports', 'export'), ('assets.settings.view', 'assets', 'settings', 'view'), ('assets.settings.manage', 'assets', 'settings', 'manage');
-- Hành động ở server chưa có trên ma trận frontend: phát hành/huỷ hoá đơn, đảo phiếu thu, khoá/mở kỳ
INSERT INTO permission (id, module_id, resource, action) VALUES
  ('finance.invoices.issue', 'finance', 'invoices', 'issue'), ('finance.invoices.void', 'finance', 'invoices', 'void'),
  ('finance.payments.reverse', 'finance', 'payments', 'reverse'),
  ('finance.periods.view', 'finance', 'periods', 'view'), ('finance.periods.close', 'finance', 'periods', 'close'), ('finance.periods.reopen', 'finance', 'periods', 'reopen'),
  ('finance.settings.view', 'finance', 'settings', 'view'), ('finance.settings.manage', 'finance', 'settings', 'manage');

CREATE TABLE role (
  tenant_id uuid REFERENCES tenant(id),      -- null = vai trò có sẵn, dùng chung mọi tenant
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id text NOT NULL REFERENCES module(id),
  code text NOT NULL CHECK (code ~ '^[a-z0-9][a-z0-9_-]{1,40}$'),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  level text NOT NULL CHECK (level IN ('viewer', 'member', 'manager', 'admin')),
  scope text NOT NULL DEFAULT 'all' CHECK (scope IN ('own', 'team', 'department', 'all')),
  active boolean NOT NULL DEFAULT true,
  version int NOT NULL DEFAULT 1,
  UNIQUE NULLS NOT DISTINCT (tenant_id, module_id, code)
);

CREATE TABLE role_permission (
  role_id uuid NOT NULL REFERENCES role(id),
  permission_id text NOT NULL REFERENCES permission(id),
  tenant_id uuid,                            -- chép từ role (để RLS), trigger giữ khớp
  PRIMARY KEY (role_id, permission_id)
);

-- Q21: phạm vi thêm theo chi nhánh/kho/dự án; ref_id trỏ mềm (bảng kho, dự án chưa có ở server)
CREATE TABLE role_scope (
  role_id uuid NOT NULL REFERENCES role(id),
  scope_kind text NOT NULL CHECK (scope_kind IN ('branch', 'warehouse', 'project', 'department')),
  ref_id uuid NOT NULL,
  tenant_id uuid NOT NULL,
  PRIMARY KEY (role_id, scope_kind, ref_id)
);

/** Quyền của vai trò có sẵn theo cấp: viewer xem; member thêm tạo/sửa/làm việc hằng ngày; manager thêm duyệt, xoá, phát hành; admin mọi thứ */
CREATE FUNCTION level_allows(p_level text, p_action text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_level
    WHEN 'viewer' THEN p_action = 'view'
    WHEN 'member' THEN p_action IN ('view', 'create', 'edit', 'export', 'reply', 'assign', 'close', 'share')
    WHEN 'manager' THEN p_action NOT IN ('manage', 'impersonate', 'reopen', 'suspend')
    ELSE true END
$$;

-- Vai trò có sẵn cho mọi module: <module>-viewer/member/manager/admin
INSERT INTO role (module_id, code, name, level, scope)
SELECT m.id, l.code, l.name, l.code, 'all'
FROM module m CROSS JOIN (VALUES ('viewer', 'Chỉ xem'), ('member', 'Thành viên'), ('manager', 'Quản lý'), ('admin', 'Quản trị')) AS l(code, name);
INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p ON p.module_id = r.module_id
WHERE r.tenant_id IS NULL AND level_allows(r.level, p.action);

/** Vai trò có sẵn không sửa, không xoá; vai trò tenant: đổi phạm vi/tên được, không đổi module; mỗi lần sửa tăng version */
CREATE FUNCTION guard_role() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Vai trò không xoá, chỉ ngừng dùng (active = false)' USING ERRCODE = 'VV005'; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.tenant_id IS NULL THEN RAISE EXCEPTION 'Vai trò có sẵn không sửa được' USING ERRCODE = 'VV015'; END IF;
    IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Vai trò đã bị người khác sửa' USING ERRCODE = 'VV006'; END IF;
    IF (NEW.tenant_id, NEW.module_id, NEW.code) IS DISTINCT FROM (OLD.tenant_id, OLD.module_id, OLD.code) THEN
      RAISE EXCEPTION 'Không đổi module hoặc mã của vai trò' USING ERRCODE = 'VV001';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER role_guard BEFORE UPDATE OR DELETE ON role FOR EACH ROW EXECUTE FUNCTION guard_role();

/** Quyền gán cho vai trò phải cùng module; không sửa quyền của vai trò có sẵn; tenant_id chép từ vai trò */
CREATE FUNCTION guard_role_child() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r role;
BEGIN
  SELECT * INTO r FROM role WHERE id = coalesce(NEW.role_id, OLD.role_id);
  IF r.tenant_id IS NULL AND current_setting('app.tenant_id', true) IS NOT NULL AND current_setting('app.tenant_id', true) <> '' THEN
    RAISE EXCEPTION 'Quyền của vai trò có sẵn không sửa được' USING ERRCODE = 'VV015';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  NEW.tenant_id := r.tenant_id;
  IF TG_TABLE_NAME = 'role_permission' AND NOT EXISTS (SELECT 1 FROM permission p WHERE p.id = to_jsonb(NEW) ->> 'permission_id' AND p.module_id = r.module_id) THEN
    RAISE EXCEPTION 'Quyền % không thuộc module % của vai trò', to_jsonb(NEW) ->> 'permission_id', r.module_id USING ERRCODE = 'VV015';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER role_permission_guard BEFORE INSERT OR DELETE ON role_permission FOR EACH ROW EXECUTE FUNCTION guard_role_child();
CREATE TRIGGER role_scope_guard BEFORE INSERT OR DELETE ON role_scope FOR EACH ROW EXECUTE FUNCTION guard_role_child();

/** Quyền "view" là điều kiện cho mọi quyền khác trên cùng tài nguyên (cùng quy tắc với ma trận ở frontend, perm.js) */
CREATE FUNCTION check_role_view() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE bad text;
BEGIN
  SELECT p.id INTO bad FROM role_permission rp JOIN permission p ON p.id = rp.permission_id
   WHERE rp.role_id = coalesce(NEW.role_id, OLD.role_id) AND p.action <> 'view'
     AND NOT EXISTS (SELECT 1 FROM role_permission v JOIN permission pv ON pv.id = v.permission_id
                      WHERE v.role_id = rp.role_id AND pv.module_id = p.module_id AND pv.resource = p.resource AND pv.action = 'view')
   LIMIT 1;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'Quyền % cần quyền xem cùng tài nguyên', bad USING ERRCODE = 'VV015'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER role_permission_view AFTER INSERT OR DELETE ON role_permission DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_role_view();

-- ───────────────────────── Phòng ban (Q22) ─────────────────────────
CREATE TABLE department (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  code text NOT NULL,
  name text NOT NULL,
  parent_id uuid,
  head_id uuid,
  branch_id uuid,
  active boolean NOT NULL DEFAULT true,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, code),
  FOREIGN KEY (tenant_id, parent_id) REFERENCES department(tenant_id, id),
  FOREIGN KEY (tenant_id, head_id) REFERENCES app_user(tenant_id, id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branch(tenant_id, id),
  CHECK (parent_id IS DISTINCT FROM id)
);
CREATE FUNCTION guard_department() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.parent_id IS NOT NULL AND EXISTS (
    WITH RECURSIVE up AS (
      SELECT d.id, d.parent_id FROM department d WHERE d.tenant_id = NEW.tenant_id AND d.id = NEW.parent_id
      UNION ALL SELECT d.id, d.parent_id FROM department d JOIN up ON d.tenant_id = NEW.tenant_id AND d.id = up.parent_id)
    SELECT 1 FROM up WHERE up.id = NEW.id) THEN
    RAISE EXCEPTION 'Phòng ban không được là cấp trên của chính nó' USING ERRCODE = 'VV001';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER department_guard BEFORE INSERT OR UPDATE OF parent_id ON department FOR EACH ROW EXECUTE FUNCTION guard_department();

CREATE TABLE user_department (
  tenant_id uuid NOT NULL,
  user_id uuid NOT NULL,
  department_id uuid NOT NULL,
  is_primary boolean NOT NULL DEFAULT false,
  PRIMARY KEY (tenant_id, user_id, department_id),
  FOREIGN KEY (tenant_id, user_id) REFERENCES app_user(tenant_id, id),
  FOREIGN KEY (tenant_id, department_id) REFERENCES department(tenant_id, id)
);
CREATE UNIQUE INDEX user_department_one_primary ON user_department (tenant_id, user_id) WHERE is_primary;
ALTER TABLE app_user ADD COLUMN manager_id uuid, ADD CONSTRAINT app_user_manager_fk FOREIGN KEY (tenant_id, manager_id) REFERENCES app_user(tenant_id, id);

-- ───────────────────────── Vai trò của người dùng theo module (thay user_access) ─────────────────────────
CREATE TABLE user_module_role (
  tenant_id uuid NOT NULL,
  user_id uuid NOT NULL,
  module_id text NOT NULL REFERENCES module(id),
  role_id uuid NOT NULL REFERENCES role(id),
  granted_at timestamptz NOT NULL DEFAULT now(),
  granted_by uuid,
  PRIMARY KEY (tenant_id, user_id, module_id),
  FOREIGN KEY (tenant_id, user_id) REFERENCES app_user(tenant_id, id)
);
CREATE INDEX user_module_role_role ON user_module_role (role_id);

/** Vai trò phải cùng module, có sẵn hoặc của chính tenant, đang dùng */
CREATE FUNCTION guard_user_module_role() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r role;
BEGIN
  SELECT * INTO r FROM role WHERE id = NEW.role_id;
  IF r.module_id <> NEW.module_id OR (r.tenant_id IS NOT NULL AND r.tenant_id <> NEW.tenant_id) OR NOT r.active THEN
    RAISE EXCEPTION 'Vai trò không dùng được cho module % của tenant này', NEW.module_id USING ERRCODE = 'VV015';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER user_module_role_guard BEFORE INSERT OR UPDATE ON user_module_role FOR EACH ROW EXECUTE FUNCTION guard_user_module_role();

INSERT INTO user_module_role (tenant_id, user_id, module_id, role_id)
SELECT a.tenant_id, a.user_id, a.module, r.id FROM user_access a JOIN role r ON r.tenant_id IS NULL AND r.module_id = a.module AND r.code = a.role;
DROP TABLE user_access;
-- Tương thích: module → cấp (viewer/member/manager/admin) của vai trò
CREATE VIEW user_access WITH (security_invoker = true) AS
SELECT u.tenant_id, u.user_id, u.module_id AS module, r.level AS role FROM user_module_role u JOIN role r ON r.id = u.role_id;

/** Gán vai trò có sẵn theo cấp (seed, script cấp tenant) */
CREATE FUNCTION grant_module_level(p_tenant uuid, p_user uuid, p_module text, p_level text) RETURNS void LANGUAGE sql AS $$
  INSERT INTO user_module_role (tenant_id, user_id, module_id, role_id)
  SELECT p_tenant, p_user, p_module, id FROM role WHERE tenant_id IS NULL AND module_id = p_module AND code = p_level
  ON CONFLICT (tenant_id, user_id, module_id) DO UPDATE SET role_id = EXCLUDED.role_id
$$;

-- Đăng nhập: thêm danh sách quyền và phạm vi theo module
DROP FUNCTION resolve_session(text, text);
CREATE FUNCTION resolve_session(p_tenant_code text, p_user_code text)
RETURNS TABLE (tenant_id uuid, user_id uuid, access jsonb, perms jsonb, scopes jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
BEGIN
  IF coalesce((SELECT s.value = 'true'::jsonb FROM system_setting s WHERE s.key = 'dev_login'), false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Đăng nhập bằng mã (dev) đang tắt trên CSDL này' USING ERRCODE = 'VV010';
  END IF;
  RETURN QUERY
  SELECT t.id, u.id,
    coalesce((SELECT jsonb_object_agg(m.module_id, r.level) FROM user_module_role m JOIN role r ON r.id = m.role_id WHERE m.tenant_id = t.id AND m.user_id = u.id AND r.active), '{}'::jsonb),
    coalesce((SELECT jsonb_agg(DISTINCT rp.permission_id ORDER BY rp.permission_id) FROM user_module_role m JOIN role r ON r.id = m.role_id JOIN role_permission rp ON rp.role_id = r.id
               WHERE m.tenant_id = t.id AND m.user_id = u.id AND r.active), '[]'::jsonb),
    coalesce((SELECT jsonb_object_agg(m.module_id, r.scope) FROM user_module_role m JOIN role r ON r.id = m.role_id WHERE m.tenant_id = t.id AND m.user_id = u.id AND r.active), '{}'::jsonb)
  FROM tenant t JOIN app_user u ON u.tenant_id = t.id
  WHERE t.code = p_tenant_code AND u.code = p_user_code AND u.status = 'active';
END $$;
REVOKE ALL ON FUNCTION resolve_session(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_session(text, text) TO erp_app;

-- ───────────────────────── Quy tắc phê duyệt (Q23 = B, sẵn cho C) ─────────────────────────
CREATE TABLE approval_rule (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  doc_type text NOT NULL CHECK (doc_type ~ '^[a-z_]+$'),            -- 'sales_order', 'purchase_order', 'credit_limit'…
  name text NOT NULL,
  min_amount numeric(18,2) NOT NULL DEFAULT 0 CHECK (min_amount >= 0),  -- theo tiền hạch toán (*_base)
  branch_id uuid,
  department_id uuid,
  priority int NOT NULL DEFAULT 100,
  active boolean NOT NULL DEFAULT true,
  version int NOT NULL DEFAULT 1,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branch(tenant_id, id),
  FOREIGN KEY (tenant_id, department_id) REFERENCES department(tenant_id, id)
);
CREATE INDEX approval_rule_doc ON approval_rule (tenant_id, doc_type, min_amount DESC) WHERE active;

CREATE TABLE approval_step (
  tenant_id uuid NOT NULL,
  rule_id uuid NOT NULL,
  seq int NOT NULL CHECK (seq BETWEEN 1 AND 20),
  approver_kind text NOT NULL CHECK (approver_kind IN ('user', 'role', 'department_head', 'manager')),
  approver_ref uuid,                         -- user_id / role_id; null với department_head, manager
  quorum int NOT NULL DEFAULT 1 CHECK (quorum >= 1),
  PRIMARY KEY (tenant_id, rule_id, seq),
  FOREIGN KEY (tenant_id, rule_id) REFERENCES approval_rule(tenant_id, id),
  CHECK ((approver_kind IN ('user', 'role')) = (approver_ref IS NOT NULL))
);

-- Uỷ quyền phê duyệt: bảng có sẵn, chỉ ghi được khi tenant bật (quyết định cũ "không chuyển người duyệt" giữ nguyên)
ALTER TABLE business_settings ADD COLUMN approval_delegation boolean NOT NULL DEFAULT false;
GRANT UPDATE (approval_delegation) ON business_settings TO erp_app;
CREATE TABLE approval_delegation (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  from_user uuid NOT NULL,
  to_user uuid NOT NULL,
  from_date date NOT NULL,
  to_date date NOT NULL,
  doc_type text,                             -- null = mọi loại
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, from_user) REFERENCES app_user(tenant_id, id),
  FOREIGN KEY (tenant_id, to_user) REFERENCES app_user(tenant_id, id),
  CHECK (from_user <> to_user AND to_date >= from_date)
);

/** Kiểm người duyệt của bước, và uỷ quyền chỉ khi tenant bật */
CREATE FUNCTION guard_approval_setup() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ok boolean;
BEGIN
  IF TG_TABLE_NAME = 'approval_delegation' THEN
    SELECT approval_delegation INTO ok FROM business_settings WHERE tenant_id = NEW.tenant_id;
    IF NOT coalesce(ok, false) THEN RAISE EXCEPTION 'Uỷ quyền phê duyệt chưa bật cho tenant' USING ERRCODE = 'VV016'; END IF;
  ELSIF NEW.approver_kind = 'user' AND NEW.approver_ref IS NOT NULL AND NOT EXISTS (SELECT 1 FROM app_user WHERE tenant_id = NEW.tenant_id AND id = NEW.approver_ref) THEN
    RAISE EXCEPTION 'Người duyệt không thuộc tenant' USING ERRCODE = 'VV015';
  ELSIF NEW.approver_kind = 'role' AND NEW.approver_ref IS NOT NULL AND NOT EXISTS (SELECT 1 FROM role WHERE id = NEW.approver_ref AND (tenant_id IS NULL OR tenant_id = NEW.tenant_id)) THEN
    RAISE EXCEPTION 'Vai trò duyệt không tồn tại' USING ERRCODE = 'VV015';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER approval_step_guard BEFORE INSERT OR UPDATE ON approval_step FOR EACH ROW EXECUTE FUNCTION guard_approval_setup();
CREATE TRIGGER approval_delegation_guard BEFORE INSERT OR UPDATE ON approval_delegation FOR EACH ROW EXECUTE FUNCTION guard_approval_setup();

/**
 * Quy tắc áp dụng cho chứng từ: khớp loại, số tiền ≥ ngưỡng, chi nhánh/phòng ban (null = mọi nơi); chọn quy tắc cụ thể
 * nhất (có chi nhánh, có phòng ban), rồi ngưỡng cao nhất, rồi priority. Không quy tắc nào khớp = không cần duyệt.
 */
CREATE FUNCTION approval_rule_for(p_doc_type text, p_amount numeric, p_branch uuid DEFAULT NULL, p_department uuid DEFAULT NULL) RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT id FROM approval_rule
   WHERE active AND doc_type = p_doc_type AND p_amount >= min_amount
     AND (branch_id IS NULL OR branch_id = p_branch) AND (department_id IS NULL OR department_id = p_department)
   ORDER BY (branch_id IS NOT NULL) DESC, (department_id IS NOT NULL) DESC, min_amount DESC, priority
   LIMIT 1
$$;

-- ───────────────────────── RLS và quyền ─────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['department', 'user_department', 'user_module_role', 'approval_rule', 'approval_step', 'approval_delegation', 'role_scope'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
  END LOOP;
  -- vai trò và quyền của vai trò: thấy vai trò có sẵn + của mình; ghi chỉ của mình
  FOREACH t IN ARRAY ARRAY['role', 'role_permission'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_read ON %I FOR SELECT USING (tenant_id IS NULL OR tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
    EXECUTE format($p$CREATE POLICY tenant_insert ON %I FOR INSERT WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
    EXECUTE format($p$CREATE POLICY tenant_update ON %I FOR UPDATE USING (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
    EXECUTE format($p$CREATE POLICY tenant_delete ON %I FOR DELETE USING (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
  END LOOP;
END $$;
-- role_permission.tenant_id do trigger điền trước khi kiểm WITH CHECK (BEFORE trigger chạy trước RLS kiểm dòng mới)

GRANT SELECT ON module, permission TO erp_app, erp_readonly;
GRANT SELECT, INSERT ON role TO erp_app;
GRANT UPDATE (name, description, level, scope, active, version) ON role TO erp_app;
GRANT SELECT, INSERT, DELETE ON role_permission, role_scope TO erp_app;
GRANT SELECT, INSERT ON department TO erp_app;
GRANT UPDATE (name, parent_id, head_id, branch_id, active) ON department TO erp_app;
GRANT SELECT, INSERT, DELETE ON user_department TO erp_app;
GRANT UPDATE (is_primary) ON user_department TO erp_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON user_module_role TO erp_app;
GRANT SELECT ON user_access TO erp_app, erp_readonly;
GRANT UPDATE (manager_id) ON app_user TO erp_app;
GRANT SELECT, INSERT ON approval_rule, approval_step, approval_delegation TO erp_app;
GRANT UPDATE (name, min_amount, branch_id, department_id, priority, active, version) ON approval_rule TO erp_app;
GRANT UPDATE (approver_kind, approver_ref, quorum) ON approval_step TO erp_app;
GRANT DELETE ON approval_step, approval_delegation TO erp_app;
GRANT EXECUTE ON FUNCTION approval_rule_for(text, numeric, uuid, uuid) TO erp_app;
GRANT SELECT ON role, role_permission, role_scope, department, user_department, user_module_role, approval_rule, approval_step, approval_delegation TO erp_readonly;
