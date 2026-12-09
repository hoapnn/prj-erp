-- 0019: tài sản cố định và công cụ dụng cụ trên server — danh mục nhóm, sổ tài sản, chạy khấu hao/phân bổ theo kỳ, thanh lý, ra bút toán.
-- Lát đầu: phần có định khoản (TSCĐ, công cụ). Chưa có đăng ký thuê bao, cấp phát, bảo trì, yêu cầu (vẫn ở giao diện).
-- Quy tắc tính là hàm thuần src/platform/assets/depreciation.js. Khấu hao chạy tuần tự từng tháng, mỗi tháng một lần; tài sản đăng ký
-- phải bắt đầu khấu hao sau tháng đã chạy gần nhất (chưa hỗ trợ khấu hao hao mòn đầu kỳ). Chi phí luôn vào chi phí quản lý (chưa tách chi phí bán hàng 641x).

ALTER TABLE gl_posting_rule DROP CONSTRAINT gl_posting_rule_role_check;
ALTER TABLE gl_posting_rule ADD CONSTRAINT gl_posting_rule_role_check CHECK (role IN
  ('receivable', 'revenue', 'vat_out', 'cash', 'bank', 'cash_fx', 'bank_fx', 'fx_gain', 'fx_loss', 'fx_reval', 'inventory', 'cogs', 'stock_offset', 'stock_gain', 'stock_loss',
   'payable', 'vat_in', 'purchase_expense',
   'dep_expense_fixed', 'dep_expense_tool', 'accum_dep', 'accum_dep_intangible', 'prepaid_expense', 'disposal_expense', 'other_income'));
INSERT INTO gl_posting_rule (chart_id, role, account_code) VALUES
  ('tt99', 'dep_expense_fixed', '6424'), ('tt200', 'dep_expense_fixed', '6424'), ('tt133', 'dep_expense_fixed', '6422'),
  ('tt99', 'dep_expense_tool', '6423'), ('tt200', 'dep_expense_tool', '6423'), ('tt133', 'dep_expense_tool', '6422'),
  ('tt99', 'accum_dep', '2141'), ('tt200', 'accum_dep', '2141'), ('tt133', 'accum_dep', '2141'),
  ('tt99', 'accum_dep_intangible', '2143'), ('tt200', 'accum_dep_intangible', '2143'), ('tt133', 'accum_dep_intangible', '2143'),
  ('tt99', 'prepaid_expense', '242'), ('tt200', 'prepaid_expense', '242'), ('tt133', 'prepaid_expense', '242'),
  ('tt99', 'disposal_expense', '811'), ('tt200', 'disposal_expense', '811'), ('tt133', 'disposal_expense', '811'),
  ('tt99', 'other_income', '711'), ('tt200', 'other_income', '711'), ('tt133', 'other_income', '711')
ON CONFLICT DO NOTHING;
ALTER TABLE journal_entry DROP CONSTRAINT journal_entry_source_type_check;
ALTER TABLE journal_entry ADD CONSTRAINT journal_entry_source_type_check CHECK (source_type IN
  ('invoice', 'receipt', 'manual', 'fx_revaluation', 'import', 'stock_move', 'vendor_bill', 'vendor_payment', 'asset_run', 'asset_disposal'));

CREATE TABLE asset_category (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  code text NOT NULL CHECK (length(btrim(code)) > 0),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  kind text NOT NULL CHECK (kind IN ('fixed', 'tool')),
  asset_account text NOT NULL,           -- tài khoản nguyên giá (211x, 213x) hoặc 242 cho công cụ
  default_months int NOT NULL CHECK (default_months BETWEEN 1 AND 600),
  active boolean NOT NULL DEFAULT true,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, code),
  CHECK (kind <> 'tool' OR asset_account = '242')
);
CREATE TRIGGER asset_category_guard BEFORE UPDATE OR DELETE ON asset_category FOR EACH ROW EXECUTE FUNCTION guard_master_row();

CREATE TABLE fixed_asset (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  code text NOT NULL CHECK (length(btrim(code)) > 0),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  category_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('fixed', 'tool')),
  asset_account text NOT NULL,
  cost numeric(18,2) NOT NULL CHECK (cost > 0),
  residual numeric(18,2) NOT NULL DEFAULT 0 CHECK (residual >= 0 AND residual < cost),
  acquired_on date NOT NULL,
  start_period text NOT NULL CHECK (start_period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  months int NOT NULL CHECK (months BETWEEN 1 AND 600),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disposed')),
  serial text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, code),
  FOREIGN KEY (tenant_id, category_id) REFERENCES asset_category(tenant_id, id)
);
CREATE FUNCTION guard_fixed_asset() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Tài sản không xoá: thanh lý' USING ERRCODE = 'VV005'; END IF;
  IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Mỗi lần sửa tài sản phải tăng version đúng 1' USING ERRCODE = 'VV006'; END IF;
  IF (NEW.kind, NEW.asset_account, NEW.cost, NEW.residual, NEW.start_period, NEW.months, NEW.category_id, NEW.code)
     IS DISTINCT FROM (OLD.kind, OLD.asset_account, OLD.cost, OLD.residual, OLD.start_period, OLD.months, OLD.category_id, OLD.code) THEN
    RAISE EXCEPTION 'Không đổi nguyên giá, kế hoạch khấu hao hoặc nhóm của tài sản đã đăng ký' USING ERRCODE = 'VV028';
  END IF;
  IF OLD.status = 'disposed' THEN RAISE EXCEPTION 'Tài sản đã thanh lý' USING ERRCODE = 'VV028'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER fixed_asset_guard BEFORE UPDATE OR DELETE ON fixed_asset FOR EACH ROW EXECUTE FUNCTION guard_fixed_asset();

CREATE TABLE asset_run (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  period text NOT NULL CHECK (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  date date NOT NULL,
  total numeric(18,2) NOT NULL CHECK (total >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, period)
);
CREATE TABLE asset_run_line (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  run_id uuid NOT NULL,
  asset_id uuid NOT NULL,
  period text NOT NULL,
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  PRIMARY KEY (tenant_id, run_id, asset_id),
  UNIQUE (tenant_id, asset_id, period),   -- một tài sản chỉ khấu hao một lần mỗi tháng
  FOREIGN KEY (tenant_id, run_id) REFERENCES asset_run(tenant_id, id),
  FOREIGN KEY (tenant_id, asset_id) REFERENCES fixed_asset(tenant_id, id)
);
CREATE TABLE asset_disposal (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL,
  date date NOT NULL,
  method text NOT NULL CHECK (method IN ('sale', 'scrap', 'donation', 'write_off')),
  accumulated numeric(18,2) NOT NULL CHECK (accumulated >= 0),
  nbv numeric(18,2) NOT NULL CHECK (nbv >= 0),
  proceeds numeric(18,2) NOT NULL DEFAULT 0 CHECK (proceeds >= 0),
  costs numeric(18,2) NOT NULL DEFAULT 0 CHECK (costs >= 0),
  gain numeric(18,2) NOT NULL,
  posted_total numeric(18,2) NOT NULL CHECK (posted_total >= 0),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, asset_id),
  FOREIGN KEY (tenant_id, asset_id) REFERENCES fixed_asset(tenant_id, id)
);

CREATE FUNCTION guard_asset_doc() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION '% chỉ thêm, không sửa hoặc xoá', TG_TABLE_NAME USING ERRCODE = 'VV005'; END IF;
  IF TG_TABLE_NAME IN ('asset_run', 'asset_disposal') THEN PERFORM assert_period_open(NEW.tenant_id, NEW.date, CASE TG_TABLE_NAME WHEN 'asset_run' THEN 'Chạy khấu hao' ELSE 'Thanh lý tài sản' END); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER asset_run_frozen BEFORE INSERT OR UPDATE OR DELETE ON asset_run FOR EACH ROW EXECUTE FUNCTION guard_asset_doc();
CREATE TRIGGER asset_run_line_frozen BEFORE INSERT OR UPDATE OR DELETE ON asset_run_line FOR EACH ROW EXECUTE FUNCTION guard_asset_doc();
CREATE TRIGGER asset_disposal_frozen BEFORE INSERT OR UPDATE OR DELETE ON asset_disposal FOR EACH ROW EXECUTE FUNCTION guard_asset_doc();

/** Chạy khấu hao và thanh lý phải có bút toán, tổng Nợ khớp (lúc COMMIT) */
CREATE FUNCTION check_asset_posted() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE dr bigint; want bigint;
BEGIN
  IF TG_TABLE_NAME = 'asset_run' THEN want := base_minor(NEW.tenant_id, NEW.total); ELSE want := base_minor(NEW.tenant_id, NEW.posted_total); END IF;
  IF want = 0 THEN RETURN NULL; END IF;
  SELECT sum(l.debit) INTO dr FROM journal_entry e JOIN journal_line l ON l.tenant_id = e.tenant_id AND l.entry_id = e.id
   WHERE e.tenant_id = NEW.tenant_id AND e.source_type = TG_TABLE_NAME AND e.source_id = NEW.id AND e.kind = 'auto';
  IF dr IS NULL THEN RAISE EXCEPTION '% chưa có bút toán', TG_TABLE_NAME USING ERRCODE = 'VV017'; END IF;
  IF dr <> want THEN RAISE EXCEPTION '%: bút toán Nợ % khác số tiền %', TG_TABLE_NAME, dr, want USING ERRCODE = 'VV017'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER asset_run_posted AFTER INSERT ON asset_run DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_asset_posted();
CREATE CONSTRAINT TRIGGER asset_disposal_posted AFTER INSERT ON asset_disposal DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_asset_posted();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['asset_category', 'fixed_asset', 'asset_run', 'asset_run_line', 'asset_disposal'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
    EXECUTE format('GRANT SELECT ON %I TO erp_app, erp_readonly', t);
  END LOOP;
END $$;
GRANT INSERT ON asset_category, fixed_asset, asset_run, asset_run_line, asset_disposal TO erp_app;
GRANT UPDATE (name, active, default_months, version, updated_at, updated_by) ON asset_category TO erp_app;
GRANT UPDATE (name, status, serial, note, version, updated_at, updated_by) ON fixed_asset TO erp_app;
