-- 0013: hồ sơ đối tác đầy đủ (Report P1 "Dữ liệu gốc quá mỏng", Plan v3 mục 2.4 partner_contact)
--   1. partner: loại (công ty/cá nhân), điện thoại, website, ngừng giao dịch có lý do, dấu vết tạo/sửa, khoá lạc quan,
--      CHECK giá trị roles, MST duy nhất theo tenant
--   2. partner_contact: nhiều người liên hệ, một người chính; partner_address: nhiều địa chỉ theo loại (xuất hoá đơn, giao hàng,
--      văn phòng), một địa chỉ mặc định mỗi loại; partner_bank_account: tài khoản ngân hàng của đối tác
--   3. invoice_party: ảnh chụp người mua (tên, MST, địa chỉ xuất hoá đơn, email, người liên hệ) lúc phát hành, chỉ thêm:
--      sửa hồ sơ đối tác về sau không đổi hoá đơn đã phát hành
--   4. Đối tác ngừng giao dịch không lên đơn bán, hoá đơn, phiếu thu mới (trigger, VV023)
-- Không xoá đối tác, liên hệ, địa chỉ, tài khoản: chỉ ngừng (active = false). Mọi thay đổi vào audit_log qua audit_row_change.

-- ───────────────────────── Khoá lạc quan dùng chung cho các bảng danh mục mới ─────────────────────────
/** UPDATE phải tăng version đúng 1 và không đổi định danh; dùng cho bảng danh mục (không phải chứng từ) */
CREATE FUNCTION guard_master_row() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION '% không xoá, chỉ ngừng sử dụng', TG_TABLE_NAME USING ERRCODE = 'VV005'; END IF;
  IF NEW.version <> OLD.version + 1 THEN
    RAISE EXCEPTION 'Mỗi lần sửa % phải tăng version đúng 1 (khoá lạc quan)', TG_TABLE_NAME USING ERRCODE = 'VV006';
  END IF;
  IF (NEW.tenant_id, NEW.id) IS DISTINCT FROM (OLD.tenant_id, OLD.id) THEN
    RAISE EXCEPTION 'Không đổi được định danh của %', TG_TABLE_NAME USING ERRCODE = 'VV001';
  END IF;
  RETURN NEW;
END $$;

-- ───────────────────────── partner ─────────────────────────
ALTER TABLE partner
  ADD COLUMN kind text NOT NULL DEFAULT 'company' CHECK (kind IN ('company', 'person')),
  ADD COLUMN phone text,
  ADD COLUMN website text,
  ADD COLUMN stopped_reason text,
  ADD COLUMN version int NOT NULL DEFAULT 1,
  ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN created_by uuid,
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN updated_by uuid,
  ADD CONSTRAINT partner_roles_check CHECK (roles <@ ARRAY['customer', 'supplier']::text[] AND cardinality(roles) > 0),
  ADD CONSTRAINT partner_stopped_reason CHECK (active OR length(btrim(coalesce(stopped_reason, ''))) >= 3);
-- một MST một đối tác trong tenant (chi nhánh phụ thuộc mang đuôi -NNN nên khác MST); cá nhân không MST thì bỏ qua
CREATE UNIQUE INDEX partner_tax_code ON partner (tenant_id, tax_code) WHERE tax_code IS NOT NULL;
CREATE INDEX partner_name_lower ON partner (tenant_id, lower(name) text_pattern_ops);
CREATE TRIGGER partner_master_guard BEFORE UPDATE OR DELETE ON partner FOR EACH ROW EXECUTE FUNCTION guard_master_row();
REVOKE DELETE ON partner FROM erp_app;

-- ───────────────────────── Người liên hệ, địa chỉ, tài khoản ngân hàng ─────────────────────────
CREATE TABLE partner_contact (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  title text NOT NULL DEFAULT '',
  email text CHECK (email IS NULL OR email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text,
  is_primary boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  note text NOT NULL DEFAULT '',
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, partner_id) REFERENCES partner(tenant_id, id),
  CHECK (NOT is_primary OR active)
);
CREATE INDEX partner_contact_partner ON partner_contact (tenant_id, partner_id);
CREATE UNIQUE INDEX partner_contact_primary ON partner_contact (tenant_id, partner_id) WHERE is_primary;

CREATE TABLE partner_address (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('billing', 'shipping', 'office')),
  label text NOT NULL DEFAULT '',
  line text NOT NULL CHECK (length(btrim(line)) > 0),
  ward text NOT NULL DEFAULT '',
  district text NOT NULL DEFAULT '',
  province text NOT NULL DEFAULT '',
  country char(2) NOT NULL DEFAULT 'VN',
  contact_id uuid,
  is_default boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, partner_id) REFERENCES partner(tenant_id, id),
  FOREIGN KEY (tenant_id, contact_id) REFERENCES partner_contact(tenant_id, id),
  CHECK (NOT is_default OR active)
);
CREATE INDEX partner_address_partner ON partner_address (tenant_id, partner_id);
CREATE UNIQUE INDEX partner_address_default ON partner_address (tenant_id, partner_id, kind) WHERE is_default;

CREATE TABLE partner_bank_account (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL,
  bank_name text NOT NULL CHECK (length(btrim(bank_name)) > 0),
  account_no text NOT NULL CHECK (account_no ~ '^[0-9A-Za-z .-]{4,40}$'),
  account_name text NOT NULL DEFAULT '',
  branch text NOT NULL DEFAULT '',
  currency char(3) NOT NULL DEFAULT 'VND',
  is_default boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, partner_id) REFERENCES partner(tenant_id, id),
  UNIQUE (tenant_id, partner_id, bank_name, account_no),
  CHECK (NOT is_default OR active)
);
CREATE INDEX partner_bank_partner ON partner_bank_account (tenant_id, partner_id);
CREATE UNIQUE INDEX partner_bank_default ON partner_bank_account (tenant_id, partner_id, currency) WHERE is_default;

CREATE TRIGGER partner_contact_guard BEFORE UPDATE OR DELETE ON partner_contact FOR EACH ROW EXECUTE FUNCTION guard_master_row();
CREATE TRIGGER partner_address_guard BEFORE UPDATE OR DELETE ON partner_address FOR EACH ROW EXECUTE FUNCTION guard_master_row();
CREATE TRIGGER partner_bank_guard BEFORE UPDATE OR DELETE ON partner_bank_account FOR EACH ROW EXECUTE FUNCTION guard_master_row();

-- ───────────────────────── Ảnh chụp người mua trên hoá đơn ─────────────────────────
CREATE TABLE invoice_party (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  invoice_id uuid NOT NULL,
  buyer jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, invoice_id),
  FOREIGN KEY (tenant_id, invoice_id) REFERENCES invoice(tenant_id, id)
);
CREATE FUNCTION guard_invoice_party() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Ảnh chụp người mua của hoá đơn không sửa, không xoá' USING ERRCODE = 'VV001';
END $$;
CREATE TRIGGER invoice_party_frozen BEFORE UPDATE OR DELETE ON invoice_party FOR EACH ROW EXECUTE FUNCTION guard_invoice_party();

-- ───────────────────────── Đối tác ngừng giao dịch ─────────────────────────
/** Chứng từ mới (đơn nháp, hoá đơn nháp, phiếu thu) không trỏ tới đối tác đã ngừng; chứng từ cũ không bị ảnh hưởng */
CREATE FUNCTION guard_partner_active() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ok boolean;
BEGIN
  SELECT active INTO ok FROM partner WHERE tenant_id = NEW.tenant_id AND id = NEW.partner_id;
  IF ok IS NOT TRUE THEN RAISE EXCEPTION 'Đối tác đã ngừng giao dịch' USING ERRCODE = 'VV023'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER sales_order_partner_active BEFORE INSERT ON sales_order FOR EACH ROW EXECUTE FUNCTION guard_partner_active();
CREATE TRIGGER invoice_partner_active BEFORE INSERT ON invoice FOR EACH ROW WHEN (NEW.imported IS NOT TRUE) EXECUTE FUNCTION guard_partner_active();

-- ───────────────────────── Audit, RLS, quyền ─────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['partner', 'partner_contact', 'partner_address', 'partner_bank_account'] LOOP
    EXECUTE format('CREATE TRIGGER zz_audit_change AFTER UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION audit_row_change()', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['partner_contact', 'partner_address', 'partner_bank_account', 'invoice_party'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
  END LOOP;
END $$;
GRANT SELECT, INSERT, UPDATE ON partner_contact, partner_address, partner_bank_account TO erp_app;
GRANT SELECT, INSERT ON invoice_party TO erp_app;
GRANT SELECT ON partner_contact, partner_address, partner_bank_account, invoice_party TO erp_readonly;
