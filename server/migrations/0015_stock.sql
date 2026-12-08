-- 0015: kho và tồn kho (Report P1 "Không có kho", Plan v3 mục 2.8 warehouse, stock_move, stock_balance)
--   1. warehouse: danh mục kho, một kho mặc định mỗi tenant, ngừng dùng có lý do
--   2. stock_move + stock_move_line: phiếu nhập, xuất, chuyển kho, điều chỉnh, phiếu đảo; chỉ thêm, không sửa, không xoá
--   3. stock_ledger: sổ biến động (số lượng, giá trị) sinh ra từ các dòng phiếu; stock_balance là tổng của sổ này,
--      chỉ trigger ghi được, nên số dư không thể lệch sổ; không âm tồn (VV025)
--   4. business_settings.stock_on_delivery: bật thì giao hàng tự xuất kho từ kho mặc định (consumer ở server)
-- Giá vốn bình quân gia quyền di động tính ở server bằng hàm thuần src/platform/stock/cost.js.
-- Mã lỗi mới: VV025 tồn kho không đủ hoặc số dư không hợp lệ.

-- ───────────────────────── Kho ─────────────────────────
CREATE TABLE warehouse (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  code text NOT NULL CHECK (length(btrim(code)) > 0),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  address text NOT NULL DEFAULT '',
  branch_id uuid,
  is_default boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  stopped_reason text,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, code),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branch(tenant_id, id),
  CHECK (NOT is_default OR active),
  CHECK (active OR length(btrim(coalesce(stopped_reason, ''))) >= 3)
);
CREATE UNIQUE INDEX warehouse_default ON warehouse (tenant_id) WHERE is_default;
CREATE TRIGGER warehouse_guard BEFORE UPDATE OR DELETE ON warehouse FOR EACH ROW EXECUTE FUNCTION guard_master_row();

-- ───────────────────────── Phiếu kho ─────────────────────────
CREATE TABLE stock_move (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  number text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('receipt', 'issue', 'transfer', 'adjust', 'reversal')),
  move_date date NOT NULL,
  warehouse_id uuid NOT NULL,
  to_warehouse_id uuid,
  reason text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  ref_type text,
  ref_id uuid,
  reversal_of uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, number),
  FOREIGN KEY (tenant_id, warehouse_id) REFERENCES warehouse(tenant_id, id),
  FOREIGN KEY (tenant_id, to_warehouse_id) REFERENCES warehouse(tenant_id, id),
  FOREIGN KEY (tenant_id, reversal_of) REFERENCES stock_move(tenant_id, id),
  UNIQUE (tenant_id, reversal_of),
  CHECK ((kind = 'transfer') = (to_warehouse_id IS NOT NULL) AND to_warehouse_id IS DISTINCT FROM warehouse_id),
  CHECK ((kind = 'reversal') = (reversal_of IS NOT NULL)),
  CHECK (kind <> 'adjust' OR length(btrim(reason)) >= 3),
  CHECK ((ref_type IS NULL) = (ref_id IS NULL))
);
-- một phiếu giao chỉ xuất kho một lần
CREATE UNIQUE INDEX stock_move_ref_once ON stock_move (tenant_id, ref_type, ref_id) WHERE ref_type IS NOT NULL AND kind = 'issue';
CREATE INDEX stock_move_date ON stock_move (tenant_id, move_date DESC, number);

CREATE TABLE stock_move_line (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  move_id uuid NOT NULL,
  line_no int NOT NULL CHECK (line_no > 0),
  product_id uuid NOT NULL,
  qty numeric(18,3) NOT NULL CHECK (qty <> 0),   -- dương; riêng phiếu điều chỉnh có thể âm (hao hụt)
  unit_cost numeric(18,4) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  value numeric(18,2) NOT NULL CHECK (value >= 0),
  PRIMARY KEY (tenant_id, move_id, line_no),
  FOREIGN KEY (tenant_id, move_id) REFERENCES stock_move(tenant_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES product(tenant_id, id)
);
CREATE INDEX stock_move_line_product ON stock_move_line (tenant_id, product_id);

-- sổ biến động: mỗi dòng phiếu sinh một hoặc hai dòng sổ (chuyển kho = xuất + nhập)
CREATE TABLE stock_ledger (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id bigint GENERATED ALWAYS AS IDENTITY,
  move_id uuid NOT NULL,
  line_no int NOT NULL,
  warehouse_id uuid NOT NULL,
  product_id uuid NOT NULL,
  qty_delta numeric(18,3) NOT NULL CHECK (qty_delta <> 0),
  value_delta numeric(18,2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, move_id, line_no) REFERENCES stock_move_line(tenant_id, move_id, line_no),
  FOREIGN KEY (tenant_id, warehouse_id) REFERENCES warehouse(tenant_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES product(tenant_id, id),
  CHECK ((qty_delta > 0 AND value_delta >= 0) OR (qty_delta < 0 AND value_delta <= 0))
);
CREATE INDEX stock_ledger_item ON stock_ledger (tenant_id, product_id, warehouse_id, id);
CREATE INDEX stock_ledger_move ON stock_ledger (tenant_id, move_id);

CREATE TABLE stock_balance (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  warehouse_id uuid NOT NULL,
  product_id uuid NOT NULL,
  qty numeric(18,3) NOT NULL,
  value numeric(18,2) NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, warehouse_id, product_id),
  FOREIGN KEY (tenant_id, warehouse_id) REFERENCES warehouse(tenant_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES product(tenant_id, id),
  CHECK (qty >= 0 AND value >= 0 AND (qty > 0 OR value = 0))
);
CREATE INDEX stock_balance_product ON stock_balance (tenant_id, product_id);

/** Phiếu kho: chỉ hàng (không phải dịch vụ) đang dùng; ngày thuộc kỳ kế toán đang mở; kho đang dùng */
CREATE FUNCTION guard_stock_move() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE w record;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Phiếu kho không sửa, không xoá: lập phiếu đảo' USING ERRCODE = 'VV001'; END IF;
  PERFORM assert_period_open(NEW.tenant_id, NEW.move_date, 'Phiếu kho');
  FOR w IN SELECT id, active, code FROM warehouse WHERE tenant_id = NEW.tenant_id AND id IN (NEW.warehouse_id, NEW.to_warehouse_id) LOOP
    IF NOT w.active AND NEW.kind <> 'reversal' THEN RAISE EXCEPTION 'Kho % đã ngừng sử dụng', w.code USING ERRCODE = 'VV023'; END IF;
  END LOOP;
  RETURN NEW;
END $$;
CREATE TRIGGER stock_move_insert_only BEFORE INSERT OR UPDATE OR DELETE ON stock_move FOR EACH ROW EXECUTE FUNCTION guard_stock_move();

CREATE FUNCTION guard_stock_line() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p record; k text;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Dòng phiếu kho không sửa, không xoá' USING ERRCODE = 'VV001'; END IF;
  SELECT kind, code, active INTO p FROM product WHERE tenant_id = NEW.tenant_id AND id = NEW.product_id;
  SELECT kind INTO k FROM stock_move WHERE tenant_id = NEW.tenant_id AND id = NEW.move_id;
  IF p.kind <> 'goods' THEN RAISE EXCEPTION '% là dịch vụ, không nhập xuất kho', p.code USING ERRCODE = 'VV024'; END IF;
  IF NOT p.active AND k <> 'reversal' THEN RAISE EXCEPTION 'Hàng % đã ngừng', p.code USING ERRCODE = 'VV024'; END IF;
  IF NEW.qty < 0 AND k <> 'adjust' THEN RAISE EXCEPTION 'Số lượng âm chỉ dùng cho phiếu điều chỉnh' USING ERRCODE = 'VV001'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER stock_line_insert_only BEFORE INSERT OR UPDATE OR DELETE ON stock_move_line FOR EACH ROW EXECUTE FUNCTION guard_stock_line();

CREATE FUNCTION guard_stock_ledger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Sổ kho không sửa, không xoá' USING ERRCODE = 'VV001'; END $$;
CREATE TRIGGER stock_ledger_frozen BEFORE UPDATE OR DELETE ON stock_ledger FOR EACH ROW EXECUTE FUNCTION guard_stock_ledger();

/** Số dư = tổng sổ: chỉ trigger này ghi stock_balance (SECURITY DEFINER), ứng dụng chỉ đọc */
CREATE FUNCTION apply_stock_ledger() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- UPDATE trước, INSERT sau: CHECK của bảng chạy trên dòng đề nghị chèn trước khi ON CONFLICT xét, nên dòng xuất (âm) không chèn thẳng được
  UPDATE stock_balance SET qty = qty + NEW.qty_delta, value = value + NEW.value_delta, updated_at = now()
   WHERE tenant_id = NEW.tenant_id AND warehouse_id = NEW.warehouse_id AND product_id = NEW.product_id;
  IF NOT FOUND THEN
    INSERT INTO stock_balance (tenant_id, warehouse_id, product_id, qty, value) VALUES (NEW.tenant_id, NEW.warehouse_id, NEW.product_id, NEW.qty_delta, NEW.value_delta);
  END IF;
  RETURN NULL;
EXCEPTION WHEN check_violation THEN
  RAISE EXCEPTION 'Tồn kho không đủ hoặc giá trị tồn không hợp lệ (kho %, hàng %)', NEW.warehouse_id, NEW.product_id USING ERRCODE = 'VV025';
END $$;
CREATE TRIGGER stock_ledger_apply AFTER INSERT ON stock_ledger FOR EACH ROW EXECUTE FUNCTION apply_stock_ledger();

-- ───────────────────────── Cờ tenant ─────────────────────────
ALTER TABLE business_settings ADD COLUMN stock_on_delivery boolean NOT NULL DEFAULT false;
INSERT INTO doc_sequence_setting (tenant_id, key, prefix, pad) SELECT id, 'stock_move', 'PK-{YYYY}-', 4 FROM tenant ON CONFLICT DO NOTHING;

-- ───────────────────────── Audit, RLS, quyền ─────────────────────────
CREATE TRIGGER zz_audit_change AFTER UPDATE ON warehouse FOR EACH ROW EXECUTE FUNCTION audit_row_change();
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['warehouse', 'stock_move', 'stock_move_line', 'stock_ledger', 'stock_balance'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
    EXECUTE format('GRANT SELECT ON %I TO erp_app, erp_readonly', t);
  END LOOP;
END $$;
GRANT INSERT, UPDATE ON warehouse TO erp_app;
GRANT INSERT ON stock_move, stock_move_line, stock_ledger TO erp_app;
