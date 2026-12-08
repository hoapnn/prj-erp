-- Tổ chức: pháp nhân, chi nhánh, cờ nghiệp vụ theo tenant (DB Plan v3, Phần D dòng 0006; Q1, Q2, Q3, Q6, Q9, Q10, Q13, Q20, Q25, Q28).
-- Nguyên tắc (Plan v3 Phần B):
--   · Schema là tập lớn nhất, tenant chọn bằng cờ trong business_settings; cờ chỉ đổi theo hướng mở rộng khi đã có chứng từ.
--   · Cột nullable thêm ngay trước khi có dữ liệu thật: legal_entity_id/branch_id null = pháp nhân mặc định / trụ sở.
--   · Tenant mới phải có đủ: pháp nhân mặc định, business_settings, ít nhất một năm tài chính (điểm E5) — kiểm lúc COMMIT.
-- Mã lỗi mới: VV008 cờ tenant chỉ đổi theo hướng mở rộng · VV009 tenant thiếu cấu hình bắt buộc

-- ───────────────────────── Pháp nhân (Q1 = C) ─────────────────────────
CREATE TABLE legal_entity (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  code text NOT NULL,
  name text NOT NULL,
  tax_code text CHECK (tax_code IS NULL OR tax_code ~ '^(\d{10}|\d{12})$'),
  address jsonb NOT NULL DEFAULT '{}',
  is_default boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, code),
  CHECK (NOT is_default OR active)
);
CREATE UNIQUE INDEX legal_entity_tax ON legal_entity (tenant_id, tax_code) WHERE tax_code IS NOT NULL;
CREATE UNIQUE INDEX legal_entity_one_default ON legal_entity (tenant_id) WHERE is_default;

-- ───────────────────────── Chi nhánh / đơn vị phụ thuộc (Q2 = B) ─────────────────────────
CREATE TABLE branch (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  legal_entity_id uuid NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  -- MST đơn vị phụ thuộc: 10 số của pháp nhân + '-NNN'; trụ sở dùng MST pháp nhân (null ở đây)
  tax_code text CHECK (tax_code IS NULL OR tax_code ~ '^\d{10}-\d{3}$'),
  address jsonb NOT NULL DEFAULT '{}',
  is_head boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, code),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entity(tenant_id, id)
);
CREATE UNIQUE INDEX branch_tax ON branch (tenant_id, tax_code) WHERE tax_code IS NOT NULL;
CREATE UNIQUE INDEX branch_one_head ON branch (tenant_id, legal_entity_id) WHERE is_head;

/** MST chi nhánh phải bắt đầu bằng MST pháp nhân của nó */
CREATE FUNCTION guard_branch() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE le_tax text;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.tenant_id, NEW.id, NEW.legal_entity_id) IS DISTINCT FROM (OLD.tenant_id, OLD.id, OLD.legal_entity_id) THEN
    RAISE EXCEPTION 'Không chuyển chi nhánh sang pháp nhân khác' USING ERRCODE = 'VV001';
  END IF;
  IF NEW.tax_code IS NOT NULL THEN
    SELECT tax_code INTO le_tax FROM legal_entity WHERE tenant_id = NEW.tenant_id AND id = NEW.legal_entity_id;
    IF le_tax IS NULL OR left(NEW.tax_code, 10) <> le_tax THEN
      RAISE EXCEPTION 'MST chi nhánh % không thuộc MST pháp nhân %', NEW.tax_code, coalesce(le_tax, '(chưa có)') USING ERRCODE = 'VV001';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER branch_guard BEFORE INSERT OR UPDATE ON branch FOR EACH ROW EXECUTE FUNCTION guard_branch();

-- ───────────────────────── Cờ nghiệp vụ theo tenant (Plan v3 Phần B.1) ─────────────────────────
CREATE TABLE business_settings (
  tenant_id uuid PRIMARY KEY REFERENCES tenant(id),
  -- Q6: chế độ kế toán chọn một lần; E1 (2026-12-08): tenant mới mặc định TT99/2025
  accounting_regime text NOT NULL DEFAULT 'tt99' CHECK (accounting_regime IN ('tt99', 'tt200', 'tt133')),
  -- Q3: vnd_only → multi → multi_reval (chỉ đi lên khi đã có chứng từ ngoại tệ)
  fx_mode text NOT NULL DEFAULT 'vnd_only' CHECK (fx_mode IN ('vnd_only', 'multi', 'multi_reval')),
  -- Q13: một đơn một hoá đơn / nhiều–nhiều / bán lẻ (máy tính tiền)
  invoice_order_mode text NOT NULL DEFAULT 'one_per_order' CHECK (invoice_order_mode IN ('one_per_order', 'many_to_many', 'pos')),
  -- E3: gộp hoá đơn cuối ngày cho khách lẻ không lấy hoá đơn; tắt mặc định, chỉ bật sau tư vấn thuế (NĐ 70/2025)
  pos_daily_summary boolean NOT NULL DEFAULT false,
  -- Q10
  costing_method text NOT NULL DEFAULT 'moving_avg' CHECK (costing_method IN ('moving_avg', 'periodic_avg')),
  -- Q20: vượt hạn mức nợ thì cảnh báo hay chặn (chặn = đi phê duyệt)
  credit_policy text NOT NULL DEFAULT 'warn' CHECK (credit_policy IN ('warn', 'block')),
  -- Q4 / E2: loại tỷ giá VCB mặc định cho công nợ phải thu / phải trả
  fx_kind_receivable text NOT NULL DEFAULT 'buy_transfer' CHECK (fx_kind_receivable IN ('buy_cash', 'buy_transfer', 'sell')),
  fx_kind_payable text NOT NULL DEFAULT 'sell' CHECK (fx_kind_payable IN ('buy_cash', 'buy_transfer', 'sell')),
  version int NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  CHECK (NOT pos_daily_summary OR invoice_order_mode = 'pos')
);

/**
 * Tenant đã có chứng từ kế toán chưa (rời nháp). 0009 thay hàm này để xét thêm bút toán sổ cái.
 * Dùng để khoá các cờ làm đổi cách hạch toán.
 */
CREATE FUNCTION tenant_has_posted_docs(p_tenant uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM invoice WHERE tenant_id = p_tenant AND status NOT IN ('draft', 'cancelled'))
      OR EXISTS (SELECT 1 FROM sales_order WHERE tenant_id = p_tenant AND status <> 'draft')
$$;

/** Có chứng từ ngoại tệ (khác tiền hạch toán của tenant) đã rời nháp không */
CREATE FUNCTION tenant_has_foreign_docs(p_tenant uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM invoice i JOIN tenant t ON t.id = i.tenant_id WHERE i.tenant_id = p_tenant AND i.currency <> t.currency AND i.status NOT IN ('draft', 'cancelled'))
      OR EXISTS (SELECT 1 FROM sales_order o JOIN tenant t ON t.id = o.tenant_id WHERE o.tenant_id = p_tenant AND o.currency <> t.currency AND o.status <> 'draft')
$$;

CREATE FUNCTION guard_business_settings() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE posted boolean;
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Không xoá cấu hình nghiệp vụ của tenant' USING ERRCODE = 'VV005'; END IF;
  IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Cấu hình đã bị người khác sửa' USING ERRCODE = 'VV006'; END IF;
  IF NEW.tenant_id <> OLD.tenant_id THEN RAISE EXCEPTION 'Không đổi tenant' USING ERRCODE = 'VV001'; END IF;
  posted := tenant_has_posted_docs(NEW.tenant_id);
  -- Q6: chế độ kế toán khoá khi đã có chứng từ (đổi bằng công cụ chuyển đổi, không sửa cờ)
  IF NEW.accounting_regime <> OLD.accounting_regime AND posted THEN
    RAISE EXCEPTION 'Đã có chứng từ: không đổi được chế độ kế toán % → %', OLD.accounting_regime, NEW.accounting_regime USING ERRCODE = 'VV008';
  END IF;
  -- Q3: chỉ đi lên vnd_only < multi < multi_reval khi đã có chứng từ ngoại tệ
  IF array_position(ARRAY['vnd_only', 'multi', 'multi_reval'], NEW.fx_mode) < array_position(ARRAY['vnd_only', 'multi', 'multi_reval'], OLD.fx_mode)
     AND tenant_has_foreign_docs(NEW.tenant_id) THEN
    RAISE EXCEPTION 'Đã có chứng từ ngoại tệ: chế độ tiền tệ chỉ đổi theo hướng mở rộng (% → % bị chặn)', OLD.fx_mode, NEW.fx_mode USING ERRCODE = 'VV008';
  END IF;
  -- Q13: một đơn một hoá đơn → mở rộng được; đã mở rộng thì không quay về khi đã có chứng từ
  IF NEW.invoice_order_mode <> OLD.invoice_order_mode AND OLD.invoice_order_mode <> 'one_per_order' AND posted THEN
    RAISE EXCEPTION 'Đã có chứng từ: quan hệ đơn – hoá đơn không đổi từ % sang %', OLD.invoice_order_mode, NEW.invoice_order_mode USING ERRCODE = 'VV008';
  END IF;
  -- Q10: đổi phương pháp giá vốn là đổi chính sách kế toán: chỉ trước khi có chứng từ
  IF NEW.costing_method <> OLD.costing_method AND posted THEN
    RAISE EXCEPTION 'Đã có chứng từ: không đổi phương pháp giá vốn giữa chừng' USING ERRCODE = 'VV008';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER business_settings_guard BEFORE UPDATE OR DELETE ON business_settings FOR EACH ROW EXECUTE FUNCTION guard_business_settings();

-- ───────────────────────── Tenant phải đủ cấu hình bắt buộc (E5) ─────────────────────────
/** Lúc COMMIT: tenant có đúng một pháp nhân mặc định, có business_settings, có ít nhất một năm tài chính */
CREATE FUNCTION check_tenant_setup() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE t uuid;
BEGIN
  IF TG_TABLE_NAME = 'tenant' THEN t := NEW.id; ELSE t := NEW.tenant_id; END IF;
  IF NOT EXISTS (SELECT 1 FROM tenant WHERE id = t) THEN RETURN NULL; END IF;
  IF NOT EXISTS (SELECT 1 FROM legal_entity WHERE tenant_id = t AND is_default) THEN
    RAISE EXCEPTION 'Tenant thiếu pháp nhân mặc định' USING ERRCODE = 'VV009';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM business_settings WHERE tenant_id = t) THEN
    RAISE EXCEPTION 'Tenant thiếu cấu hình nghiệp vụ (business_settings)' USING ERRCODE = 'VV009';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM fiscal_year WHERE tenant_id = t) THEN
    RAISE EXCEPTION 'Tenant phải khai báo năm tài chính khi khởi tạo' USING ERRCODE = 'VV009';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER tenant_setup AFTER INSERT ON tenant DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_tenant_setup();
CREATE CONSTRAINT TRIGGER legal_entity_setup AFTER UPDATE ON legal_entity DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_tenant_setup();

/**
 * Khởi tạo tenant trong một giao dịch: tenant + pháp nhân mặc định + trụ sở + cờ nghiệp vụ + năm tài chính đầu tiên.
 * Dành cho portal VVS / script cấp tenant (chủ CSDL), không cấp cho erp_app.
 */
CREATE FUNCTION create_tenant(
  p_code text, p_name text, p_fy_start date,
  p_currency char(3) DEFAULT 'VND', p_tax_code text DEFAULT NULL, p_fy_months int DEFAULT 12,
  p_regime text DEFAULT 'tt99', p_fy_code text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE t uuid; le uuid;
BEGIN
  INSERT INTO tenant (code, name, currency) VALUES (p_code, p_name, p_currency) RETURNING id INTO t;
  INSERT INTO legal_entity (tenant_id, code, name, tax_code, is_default) VALUES (t, 'LE-01', p_name, p_tax_code, true) RETURNING id INTO le;
  INSERT INTO branch (tenant_id, legal_entity_id, code, name, is_head) VALUES (t, le, 'HO', 'Trụ sở chính', true);
  INSERT INTO business_settings (tenant_id, accounting_regime) VALUES (t, p_regime);
  PERFORM create_fiscal_year(t, coalesce(p_fy_code, 'FY' || extract(year FROM p_fy_start)::text), p_fy_start, p_fy_months);
  RETURN t;
END $$;
REVOKE ALL ON FUNCTION create_tenant(text, text, date, char, text, int, text, text) FROM PUBLIC;

-- Tenant đã tồn tại trước 0006 (dữ liệu dev): bổ sung pháp nhân mặc định, trụ sở, cờ (giữ chế độ cũ TT200), năm tài chính hiện hành
DO $$
DECLARE r record; le uuid;
BEGIN
  FOR r IN SELECT id, name FROM tenant LOOP
    INSERT INTO legal_entity (tenant_id, code, name, is_default) VALUES (r.id, 'LE-01', r.name, true) RETURNING id INTO le;
    INSERT INTO branch (tenant_id, legal_entity_id, code, name, is_head) VALUES (r.id, le, 'HO', 'Trụ sở chính', true);
    INSERT INTO business_settings (tenant_id, accounting_regime) VALUES (r.id, 'tt200');
    IF NOT EXISTS (SELECT 1 FROM fiscal_year WHERE tenant_id = r.id) THEN
      PERFORM create_fiscal_year(r.id, 'FY' || extract(year FROM current_date)::text, date_trunc('year', current_date)::date, 12);
    END IF;
  END LOOP;
END $$;

-- E5: mọi tenant đều có năm tài chính nên khoá kỳ luôn áp dụng (bỏ ngoại lệ "chưa khai năm" của 0005)
CREATE OR REPLACE FUNCTION assert_period_open(p_tenant uuid, p_date date, p_what text) RETURNS void
LANGUAGE plpgsql STABLE AS $$
DECLARE st text;
BEGIN
  IF p_date IS NULL THEN RETURN; END IF;
  SELECT status INTO st FROM fiscal_period WHERE tenant_id = p_tenant AND p_date BETWEEN start_date AND end_date;
  IF st IS NULL THEN
    RAISE EXCEPTION '% ngày % nằm ngoài các năm tài chính đã khai báo', p_what, p_date USING ERRCODE = 'VV004';
  ELSIF st <> 'open' THEN
    RAISE EXCEPTION '% ngày % thuộc kỳ kế toán đã khoá', p_what, p_date USING ERRCODE = 'VV004';
  END IF;
END $$;

-- ───────────────────────── Cột tổ chức, external_ref (Q25), custom (Q28) trên chứng từ ─────────────────────────
-- legal_entity_id/branch_id null = pháp nhân mặc định / trụ sở. Ghi lúc tạo, sau đó không đổi (erp_app không có quyền UPDATE cột).
-- MỞ RỘNG (Q27): external_ref là điểm gắn cho đồng bộ ngoài (sàn TMĐT, phần mềm cũ) khi có; hiện chỉ import (Q25) dùng.
ALTER TABLE sales_order ADD COLUMN legal_entity_id uuid, ADD COLUMN branch_id uuid, ADD COLUMN external_ref text, ADD COLUMN custom jsonb NOT NULL DEFAULT '{}';
ALTER TABLE invoice     ADD COLUMN legal_entity_id uuid, ADD COLUMN branch_id uuid, ADD COLUMN external_ref text, ADD COLUMN custom jsonb NOT NULL DEFAULT '{}';
ALTER TABLE delivery    ADD COLUMN legal_entity_id uuid, ADD COLUMN branch_id uuid, ADD COLUMN external_ref text, ADD COLUMN custom jsonb NOT NULL DEFAULT '{}';
ALTER TABLE receipt     ADD COLUMN legal_entity_id uuid, ADD COLUMN branch_id uuid, ADD COLUMN external_ref text, ADD COLUMN custom jsonb NOT NULL DEFAULT '{}';
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['sales_order', 'invoice', 'delivery', 'receipt'] LOOP
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entity(tenant_id, id)', t, t || '_legal_entity_fk');
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (tenant_id, branch_id) REFERENCES branch(tenant_id, id)', t, t || '_branch_fk');
    EXECUTE format('CREATE UNIQUE INDEX %I ON %I (tenant_id, external_ref) WHERE external_ref IS NOT NULL', t || '_external_ref', t);
    EXECUTE format('CREATE INDEX %I ON %I (tenant_id, branch_id) WHERE branch_id IS NOT NULL', t || '_branch', t);
    EXECUTE format('CREATE INDEX %I ON %I USING gin (custom)', t || '_custom', t);
  END LOOP;
END $$;

-- Danh mục: external_ref (Q25), custom (Q28), tên đa ngôn ngữ cho hàng hoá (Q28 = C), hạn mức nợ (Q20)
ALTER TABLE partner
  ADD COLUMN external_ref text,
  ADD COLUMN custom jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN credit_limit numeric(18,2) CHECK (credit_limit IS NULL OR credit_limit >= 0),
  ADD COLUMN active boolean NOT NULL DEFAULT true,
  ADD CONSTRAINT partner_roles_valid CHECK (roles <@ ARRAY['customer', 'supplier', 'employee', 'other']::text[] AND cardinality(roles) > 0);
ALTER TABLE product
  ADD COLUMN external_ref text,
  ADD COLUMN custom jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN name_i18n jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN active boolean NOT NULL DEFAULT true;
CREATE UNIQUE INDEX partner_external_ref ON partner (tenant_id, external_ref) WHERE external_ref IS NOT NULL;
CREATE UNIQUE INDEX product_external_ref ON product (tenant_id, external_ref) WHERE external_ref IS NOT NULL;
CREATE INDEX partner_custom ON partner USING gin (custom);
CREATE INDEX product_custom ON product USING gin (custom);

-- Q28: định nghĩa trường tuỳ chỉnh (giao diện đọc để vẽ form; CSDL kiểm kiểu và bắt buộc)
CREATE TABLE custom_field_def (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  table_name text NOT NULL CHECK (table_name IN ('partner', 'product', 'sales_order', 'invoice', 'delivery', 'receipt')),
  key text NOT NULL CHECK (key ~ '^[a-z][a-z0-9_]{0,39}$'),
  label text NOT NULL,
  type text NOT NULL CHECK (type IN ('text', 'number', 'date', 'boolean', 'select')),
  options jsonb NOT NULL DEFAULT '[]',
  required boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  PRIMARY KEY (tenant_id, table_name, key)
);

/** Kiểm custom theo custom_field_def: kiểu đúng, trường bắt buộc có mặt, không có khoá lạ */
CREATE FUNCTION check_custom_fields() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE d record; v jsonb; k text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.custom IS NOT DISTINCT FROM OLD.custom THEN RETURN NEW; END IF;
  IF jsonb_typeof(NEW.custom) <> 'object' THEN RAISE EXCEPTION 'custom phải là object' USING ERRCODE = '23514'; END IF;
  FOR k IN SELECT jsonb_object_keys(NEW.custom) LOOP
    IF NOT EXISTS (SELECT 1 FROM custom_field_def WHERE tenant_id = NEW.tenant_id AND table_name = TG_TABLE_NAME AND key = k AND active) THEN
      RAISE EXCEPTION 'Trường tuỳ chỉnh "%" chưa khai báo cho %', k, TG_TABLE_NAME USING ERRCODE = '23514';
    END IF;
  END LOOP;
  FOR d IN SELECT * FROM custom_field_def WHERE tenant_id = NEW.tenant_id AND table_name = TG_TABLE_NAME AND active LOOP
    v := NEW.custom -> d.key;
    IF v IS NULL OR v = 'null'::jsonb THEN
      IF d.required THEN RAISE EXCEPTION 'Thiếu trường tuỳ chỉnh bắt buộc "%"', d.label USING ERRCODE = '23514'; END IF;
      CONTINUE;
    END IF;
    IF (d.type IN ('text', 'date', 'select') AND jsonb_typeof(v) <> 'string')
       OR (d.type = 'number' AND jsonb_typeof(v) <> 'number')
       OR (d.type = 'boolean' AND jsonb_typeof(v) <> 'boolean')
       OR (d.type = 'date' AND (v #>> '{}') !~ '^\d{4}-\d{2}-\d{2}$')
       OR (d.type = 'select' AND NOT d.options ? (v #>> '{}')) THEN
      RAISE EXCEPTION 'Trường tuỳ chỉnh "%" sai kiểu (%)', d.label, d.type USING ERRCODE = '23514';
    END IF;
  END LOOP;
  RETURN NEW;
END $$;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['partner', 'product', 'sales_order', 'invoice', 'delivery', 'receipt'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE OF custom ON %I FOR EACH ROW EXECUTE FUNCTION check_custom_fields()', t || '_custom_check', t);
  END LOOP;
END $$;

/**
 * Chứng từ con thừa hưởng pháp nhân/chi nhánh từ chứng từ nguồn (hoá đơn ← đơn, phiếu giao ← đơn, phiếu thu ← hoá đơn);
 * chi nhánh và pháp nhân phải khớp nhau. Chạy trước các trigger khoá chặt (tên bắt đầu bằng 'a_').
 */
CREATE FUNCTION fill_org_columns() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s_le uuid; s_br uuid; le uuid;
BEGIN
  IF NEW.branch_id IS NULL AND NEW.legal_entity_id IS NULL THEN
    -- to_jsonb: cột nguồn khác nhau theo bảng (order_id / invoice_id), PL/pgSQL không cho tham chiếu cột không có
    IF TG_TABLE_NAME IN ('invoice', 'delivery') AND to_jsonb(NEW) ->> 'order_id' IS NOT NULL THEN
      SELECT legal_entity_id, branch_id INTO s_le, s_br FROM sales_order WHERE tenant_id = NEW.tenant_id AND id = (to_jsonb(NEW) ->> 'order_id')::uuid;
    ELSIF TG_TABLE_NAME = 'receipt' THEN
      SELECT legal_entity_id, branch_id INTO s_le, s_br FROM invoice WHERE tenant_id = NEW.tenant_id AND id = (to_jsonb(NEW) ->> 'invoice_id')::uuid;
    END IF;
    NEW.legal_entity_id := s_le; NEW.branch_id := s_br;
  END IF;
  IF NEW.branch_id IS NOT NULL THEN
    SELECT legal_entity_id INTO le FROM branch WHERE tenant_id = NEW.tenant_id AND id = NEW.branch_id;
    IF NEW.legal_entity_id IS NULL THEN NEW.legal_entity_id := le;
    ELSIF NEW.legal_entity_id <> le THEN RAISE EXCEPTION 'Chi nhánh không thuộc pháp nhân của chứng từ' USING ERRCODE = 'VV001';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['sales_order', 'invoice', 'delivery', 'receipt'] LOOP
    EXECUTE format('CREATE TRIGGER a_org_fill BEFORE INSERT ON %I FOR EACH ROW EXECUTE FUNCTION fill_org_columns()', t);
  END LOOP;
END $$;

-- ───────────────────────── Số chứng từ theo chi nhánh (Q2) ─────────────────────────
-- Chi nhánh có cài đặt riêng (tiền tố riêng, ví dụ 'HD-HN-{YYYY}-') thì có bộ đếm riêng; không có thì dùng chung bộ đếm
-- của tenant (branch_id null), để hai chi nhánh dùng chung tiền tố không bao giờ trùng số.
ALTER TABLE doc_sequence DROP CONSTRAINT doc_sequence_tenant_id_key_fkey;
ALTER TABLE doc_sequence_setting ADD COLUMN branch_id uuid,
  ADD CONSTRAINT doc_sequence_setting_branch_fk FOREIGN KEY (tenant_id, branch_id) REFERENCES branch(tenant_id, id),
  DROP CONSTRAINT doc_sequence_setting_pkey,
  ADD CONSTRAINT doc_sequence_setting_key UNIQUE NULLS NOT DISTINCT (tenant_id, key, branch_id);
ALTER TABLE doc_sequence ADD COLUMN branch_id uuid,
  ADD CONSTRAINT doc_sequence_branch_fk FOREIGN KEY (tenant_id, branch_id) REFERENCES branch(tenant_id, id),
  DROP CONSTRAINT doc_sequence_pkey,
  ADD CONSTRAINT doc_sequence_key UNIQUE NULLS NOT DISTINCT (tenant_id, key, branch_id, year);

DROP FUNCTION next_doc_number(uuid, text, int);
CREATE FUNCTION next_doc_number(p_tenant uuid, p_key text, p_year int, p_branch uuid DEFAULT NULL) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  n int;
  s doc_sequence_setting%ROWTYPE;
BEGIN
  -- cài đặt riêng của chi nhánh nếu có, không thì cài đặt chung
  SELECT * INTO s FROM doc_sequence_setting WHERE tenant_id = p_tenant AND key = p_key AND branch_id IS NOT DISTINCT FROM p_branch;
  IF NOT FOUND THEN
    SELECT * INTO s FROM doc_sequence_setting WHERE tenant_id = p_tenant AND key = p_key AND branch_id IS NULL;
  END IF;
  IF NOT FOUND THEN RAISE EXCEPTION 'no numbering for %', p_key USING ERRCODE = 'P0002'; END IF;
  INSERT INTO doc_sequence (tenant_id, key, branch_id, year) VALUES (p_tenant, p_key, s.branch_id, p_year) ON CONFLICT DO NOTHING;
  UPDATE doc_sequence SET next_value = next_value + 1
   WHERE tenant_id = p_tenant AND key = p_key AND branch_id IS NOT DISTINCT FROM s.branch_id AND year = p_year
   RETURNING next_value - 1 INTO n;
  RETURN replace(s.prefix, '{YYYY}', p_year::text) || lpad(n::text, s.pad, '0');
END $$;
GRANT EXECUTE ON FUNCTION next_doc_number(uuid, text, int, uuid) TO erp_app;

CREATE OR REPLACE FUNCTION guard_doc_sequence() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Bộ đếm số chứng từ không xoá được' USING ERRCODE = 'VV005'; END IF;
  IF NEW.next_value < OLD.next_value OR (NEW.tenant_id, NEW.key, NEW.branch_id, NEW.year) IS DISTINCT FROM (OLD.tenant_id, OLD.key, OLD.branch_id, OLD.year) THEN
    RAISE EXCEPTION 'Bộ đếm số chứng từ chỉ tăng' USING ERRCODE = 'VV001';
  END IF;
  RETURN NEW;
END $$;

-- ───────────────────────── RLS và quyền ─────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['legal_entity', 'branch', 'business_settings', 'custom_field_def'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
  END LOOP;
END $$;
GRANT SELECT, INSERT ON legal_entity, branch TO erp_app;
GRANT UPDATE (name, tax_code, address, active) ON legal_entity TO erp_app;
GRANT UPDATE (name, tax_code, address, active) ON branch TO erp_app;
GRANT SELECT ON business_settings TO erp_app;
GRANT UPDATE (accounting_regime, fx_mode, invoice_order_mode, pos_daily_summary, costing_method, credit_policy,
              fx_kind_receivable, fx_kind_payable, version, updated_at, updated_by) ON business_settings TO erp_app;
GRANT SELECT, INSERT ON custom_field_def TO erp_app;
GRANT UPDATE (label, options, required, active) ON custom_field_def TO erp_app;
-- custom sửa được cả sau phát hành (thông tin quản trị, không phải nội dung chứng từ); external_ref chỉ ghi lúc tạo
GRANT UPDATE (custom) ON sales_order, invoice TO erp_app;
GRANT UPDATE (custom, credit_limit, active) ON partner TO erp_app;
GRANT UPDATE (custom, name_i18n, active) ON product TO erp_app;
GRANT SELECT ON legal_entity, branch, business_settings, custom_field_def TO erp_readonly;
