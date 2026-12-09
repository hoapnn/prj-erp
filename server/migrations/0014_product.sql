-- 0014: danh mục hàng hoá đầy đủ (Report P1 "Không có danh mục hàng", Plan v3 mục 2.8 item)
--   1. product: loại (hàng/dịch vụ), nhóm hàng, mã vạch, bán/mua được, mô tả, ngừng bán có lý do, dấu vết, khoá lạc quan
--   2. product_category: cây nhóm hàng; uom_conversion: quy đổi đơn vị (thùng → cái)
--   3. partner_group: nhóm khách hàng/nhà cung cấp; price_list + price_list_item: bảng giá theo nhóm, tiền tệ, hiệu lực, bậc số lượng
--   4. Dòng đơn bán/hoá đơn mới không trỏ tới hàng đã ngừng hoặc không bán được (VV024)
-- Không xoá: chỉ ngừng (active = false). Mọi thay đổi vào audit_log qua audit_row_change.

-- ───────────────────────── Nhóm hàng ─────────────────────────
CREATE TABLE product_category (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  parent_id uuid,
  code text NOT NULL CHECK (length(btrim(code)) > 0),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  active boolean NOT NULL DEFAULT true,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, code),
  FOREIGN KEY (tenant_id, parent_id) REFERENCES product_category(tenant_id, id),
  CHECK (parent_id IS DISTINCT FROM id)
);
/** Chặn vòng lặp cây: nhóm cha không được là con cháu của chính nó */
CREATE FUNCTION guard_category_tree() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.parent_id IS NOT NULL AND EXISTS (
    WITH RECURSIVE up AS (
      SELECT id, parent_id FROM product_category WHERE tenant_id = NEW.tenant_id AND id = NEW.parent_id
      UNION ALL
      SELECT c.id, c.parent_id FROM product_category c JOIN up ON c.id = up.parent_id AND c.tenant_id = NEW.tenant_id
    ) SELECT 1 FROM up WHERE id = NEW.id
  ) THEN RAISE EXCEPTION 'Nhóm hàng không thể nằm trong chính nhánh con của nó' USING ERRCODE = 'VV001'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER product_category_tree BEFORE UPDATE ON product_category FOR EACH ROW WHEN (NEW.parent_id IS DISTINCT FROM OLD.parent_id) EXECUTE FUNCTION guard_category_tree();
CREATE TRIGGER product_category_guard BEFORE UPDATE OR DELETE ON product_category FOR EACH ROW EXECUTE FUNCTION guard_master_row();

-- ───────────────────────── product ─────────────────────────
ALTER TABLE product
  ADD COLUMN kind text NOT NULL DEFAULT 'goods' CHECK (kind IN ('goods', 'service')),
  ADD COLUMN category_id uuid,
  ADD COLUMN barcode text CHECK (barcode IS NULL OR barcode ~ '^[0-9A-Za-z-]{4,32}$'),
  ADD COLUMN sellable boolean NOT NULL DEFAULT true,
  ADD COLUMN purchasable boolean NOT NULL DEFAULT true,
  ADD COLUMN description text NOT NULL DEFAULT '',
  ADD COLUMN stopped_reason text,
  ADD COLUMN version int NOT NULL DEFAULT 1,
  ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN created_by uuid,
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN updated_by uuid,
  ADD CONSTRAINT product_category_fk FOREIGN KEY (tenant_id, category_id) REFERENCES product_category(tenant_id, id),
  ADD CONSTRAINT product_stopped_reason CHECK (active OR length(btrim(coalesce(stopped_reason, ''))) >= 3),
  ADD CONSTRAINT product_name_not_blank CHECK (length(btrim(name)) > 0);
CREATE UNIQUE INDEX product_barcode ON product (tenant_id, barcode) WHERE barcode IS NOT NULL;
CREATE INDEX product_category_idx ON product (tenant_id, category_id);
CREATE INDEX product_name_lower ON product (tenant_id, lower(name) text_pattern_ops);
CREATE TRIGGER product_master_guard BEFORE UPDATE OR DELETE ON product FOR EACH ROW EXECUTE FUNCTION guard_master_row();
REVOKE DELETE ON product FROM erp_app;

-- ───────────────────────── Quy đổi đơn vị ─────────────────────────
-- 1 `unit` = `factor` đơn vị cơ sở của hàng (product.unit). Ví dụ: 1 thùng = 24 chai.
CREATE TABLE uom_conversion (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL,
  unit text NOT NULL CHECK (length(btrim(unit)) > 0),
  factor numeric(18,6) NOT NULL CHECK (factor > 0),
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES product(tenant_id, id),
  UNIQUE (tenant_id, product_id, unit)
);
CREATE TRIGGER uom_conversion_guard BEFORE UPDATE OR DELETE ON uom_conversion FOR EACH ROW EXECUTE FUNCTION guard_master_row();
/** Đơn vị quy đổi không trùng đơn vị cơ sở của hàng */
CREATE FUNCTION guard_uom_base() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE base text;
BEGIN
  SELECT unit INTO base FROM product WHERE tenant_id = NEW.tenant_id AND id = NEW.product_id;
  IF lower(btrim(NEW.unit)) = lower(btrim(base)) THEN RAISE EXCEPTION 'Đơn vị quy đổi trùng đơn vị cơ sở' USING ERRCODE = 'VV001'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER uom_conversion_base BEFORE INSERT OR UPDATE ON uom_conversion FOR EACH ROW EXECUTE FUNCTION guard_uom_base();

-- ───────────────────────── Nhóm đối tác, bảng giá ─────────────────────────
CREATE TABLE partner_group (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  code text NOT NULL CHECK (length(btrim(code)) > 0),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  active boolean NOT NULL DEFAULT true,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, code)
);
CREATE TRIGGER partner_group_guard BEFORE UPDATE OR DELETE ON partner_group FOR EACH ROW EXECUTE FUNCTION guard_master_row();

CREATE TABLE price_list (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  code text NOT NULL CHECK (length(btrim(code)) > 0),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  valid_from date NOT NULL DEFAULT '2000-01-01',
  valid_to date,
  is_default boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, code),
  CHECK (valid_to IS NULL OR valid_to >= valid_from),
  CHECK (NOT is_default OR active)
);
-- mỗi tiền tệ tối đa một bảng giá mặc định đang dùng
CREATE UNIQUE INDEX price_list_default ON price_list (tenant_id, currency) WHERE is_default;
CREATE TRIGGER price_list_guard BEFORE UPDATE OR DELETE ON price_list FOR EACH ROW EXECUTE FUNCTION guard_master_row();

CREATE TABLE price_list_item (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  price_list_id uuid NOT NULL,
  product_id uuid NOT NULL,
  min_qty numeric(18,3) NOT NULL DEFAULT 1 CHECK (min_qty > 0),
  unit_price numeric(18,4) NOT NULL CHECK (unit_price >= 0),
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, price_list_id) REFERENCES price_list(tenant_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES product(tenant_id, id),
  UNIQUE (tenant_id, price_list_id, product_id, min_qty)
);
CREATE INDEX price_list_item_lookup ON price_list_item (tenant_id, product_id, price_list_id);
CREATE TRIGGER price_list_item_guard BEFORE UPDATE OR DELETE ON price_list_item FOR EACH ROW EXECUTE FUNCTION guard_master_row();

-- đối tác: nhóm và bảng giá riêng (ưu tiên: bảng giá của đối tác > bảng giá của nhóm > bảng giá mặc định > giá trên hàng)
ALTER TABLE partner
  ADD COLUMN group_id uuid,
  ADD COLUMN price_list_id uuid,
  ADD CONSTRAINT partner_group_fk FOREIGN KEY (tenant_id, group_id) REFERENCES partner_group(tenant_id, id),
  ADD CONSTRAINT partner_price_list_fk FOREIGN KEY (tenant_id, price_list_id) REFERENCES price_list(tenant_id, id);
ALTER TABLE partner_group ADD COLUMN price_list_id uuid;
ALTER TABLE partner_group ADD CONSTRAINT partner_group_price_list_fk FOREIGN KEY (tenant_id, price_list_id) REFERENCES price_list(tenant_id, id);

-- ───────────────────────── Hàng ngừng bán / không bán được không lên dòng mới ─────────────────────────
CREATE FUNCTION guard_product_sellable() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p product; imp boolean;
BEGIN
  IF NEW.product_id IS NULL THEN RETURN NEW; END IF;
  -- hoá đơn nhập từ hệ thống cũ giữ nguyên dòng lịch sử
  IF TG_TABLE_NAME = 'invoice_line' THEN
    SELECT i.imported INTO imp FROM invoice i WHERE i.tenant_id = NEW.tenant_id AND i.id = NEW.invoice_id;
    IF imp THEN RETURN NEW; END IF;
  END IF;
  SELECT * INTO p FROM product WHERE tenant_id = NEW.tenant_id AND id = NEW.product_id;
  IF p.active IS NOT TRUE OR p.sellable IS NOT TRUE THEN
    RAISE EXCEPTION 'Hàng % đã ngừng hoặc không được bán', p.code USING ERRCODE = 'VV024';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER sales_order_line_sellable BEFORE INSERT ON sales_order_line FOR EACH ROW EXECUTE FUNCTION guard_product_sellable();
CREATE TRIGGER invoice_line_sellable BEFORE INSERT ON invoice_line FOR EACH ROW EXECUTE FUNCTION guard_product_sellable();

-- ───────────────────────── Audit, RLS, quyền ─────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['product', 'product_category', 'uom_conversion', 'partner_group', 'price_list', 'price_list_item'] LOOP
    EXECUTE format('CREATE TRIGGER zz_audit_change AFTER UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION audit_row_change()', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['product_category', 'uom_conversion', 'partner_group', 'price_list', 'price_list_item'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON %I TO erp_app', t);
    EXECUTE format('GRANT SELECT ON %I TO erp_readonly', t);
  END LOOP;
END $$;
