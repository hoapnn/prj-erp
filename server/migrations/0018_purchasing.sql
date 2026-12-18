-- 0018: mua hàng trên server — đơn mua → nhận hàng (phiếu nhập kho) → hoá đơn người bán (đối chiếu ba bên) → trả tiền.
-- Phạm vi lát đầu: tiền hạch toán của tenant (chưa ngoại tệ). Đơn mua có hạn mức duyệt (business_settings.po_approval_limit).
-- Đối chiếu ba bên ở CSDL: 0 ≤ đã lập hoá đơn ≤ đã nhận ≤ đã đặt trên từng dòng. Hoá đơn mua và phiếu trả tiền sinh bút toán ngay
-- trong giao dịch (Nợ hàng/chi phí + 1331 / Có 331; Nợ 331 / Có 111-112) và bị chặn lúc COMMIT nếu thiếu (VV017).
-- Phiếu nhận hàng sinh phiếu nhập kho (stock_move) giá theo đơn mua; khi stock_gl bật, phiếu nhập ghi Nợ 156 / Có 3388 và hoá đơn mua xoá 3388.

-- ───────────────────────── Vai trò hạch toán mới ─────────────────────────
ALTER TABLE gl_posting_rule DROP CONSTRAINT gl_posting_rule_role_check;
ALTER TABLE gl_posting_rule ADD CONSTRAINT gl_posting_rule_role_check CHECK (role IN
  ('receivable', 'revenue', 'vat_out', 'cash', 'bank', 'cash_fx', 'bank_fx', 'fx_gain', 'fx_loss', 'fx_reval', 'inventory', 'cogs', 'stock_offset', 'stock_gain', 'stock_loss',
   'payable', 'vat_in', 'purchase_expense'));
INSERT INTO gl_posting_rule (chart_id, role, account_code) VALUES
  ('tt99', 'payable', '331'), ('tt200', 'payable', '331'), ('tt133', 'payable', '331'),
  ('tt99', 'vat_in', '1331'), ('tt200', 'vat_in', '1331'), ('tt133', 'vat_in', '1331'),
  ('tt99', 'purchase_expense', '6427'), ('tt200', 'purchase_expense', '6427'), ('tt133', 'purchase_expense', '6422')
ON CONFLICT DO NOTHING;

ALTER TABLE journal_entry DROP CONSTRAINT journal_entry_source_type_check;
ALTER TABLE journal_entry ADD CONSTRAINT journal_entry_source_type_check CHECK (source_type IN ('invoice', 'receipt', 'manual', 'fx_revaluation', 'import', 'stock_move', 'vendor_bill', 'vendor_payment'));

ALTER TABLE business_settings ADD COLUMN po_approval_limit numeric(18,2) NOT NULL DEFAULT 0 CHECK (po_approval_limit >= 0);
GRANT UPDATE (po_approval_limit) ON business_settings TO erp_app;

-- ───────────────────────── Đơn mua ─────────────────────────
CREATE TABLE purchase_order (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  number text NOT NULL,
  partner_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'sent', 'partial', 'received', 'cancelled')),
  order_date date NOT NULL,
  expected_date date,
  warehouse_id uuid,
  note text NOT NULL DEFAULT '',
  net numeric(18,2) NOT NULL CHECK (net >= 0),
  vat numeric(18,2) NOT NULL CHECK (vat >= 0),
  total numeric(18,2) NOT NULL CHECK (total = net + vat),
  buyer_id uuid,
  decided_by uuid,
  decided_at timestamptz,
  decision_note text NOT NULL DEFAULT '',
  sent_at timestamptz,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, number),
  FOREIGN KEY (tenant_id, partner_id) REFERENCES partner(tenant_id, id),
  FOREIGN KEY (tenant_id, warehouse_id) REFERENCES warehouse(tenant_id, id)
);
CREATE INDEX purchase_order_status ON purchase_order (tenant_id, status, order_date DESC);

CREATE TABLE purchase_order_line (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  order_id uuid NOT NULL,
  line_no int NOT NULL CHECK (line_no > 0),
  product_id uuid NOT NULL,
  name text NOT NULL,
  unit text NOT NULL DEFAULT '',
  qty numeric(18,3) NOT NULL CHECK (qty > 0),
  unit_price numeric(18,4) NOT NULL CHECK (unit_price >= 0),
  vat_code text NOT NULL,
  vat_rate numeric(5,2) NOT NULL,
  net numeric(18,2) NOT NULL,
  vat numeric(18,2) NOT NULL,
  total numeric(18,2) NOT NULL,
  received_qty numeric(18,3) NOT NULL DEFAULT 0,
  billed_qty numeric(18,3) NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, order_id, line_no),
  FOREIGN KEY (tenant_id, order_id) REFERENCES purchase_order(tenant_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES product(tenant_id, id),
  CONSTRAINT po_line_three_way CHECK (received_qty >= 0 AND billed_qty >= 0 AND billed_qty <= received_qty AND received_qty <= qty)
);

/** Đơn mua: máy trạng thái; nội dung chỉ sửa khi nháp; người bán phải đang giao dịch và có vai trò nhà cung cấp */
CREATE FUNCTION guard_purchase_order() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p record; ok boolean;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN RAISE EXCEPTION 'Chỉ xoá đơn mua nháp' USING ERRCODE = 'VV005'; END IF;
    RETURN OLD;
  END IF;
  IF TG_OP = 'INSERT' THEN
    SELECT active, roles, code INTO p FROM partner WHERE tenant_id = NEW.tenant_id AND id = NEW.partner_id;
    IF NOT p.active THEN RAISE EXCEPTION 'Đối tác % đã ngừng giao dịch', p.code USING ERRCODE = 'VV023'; END IF;
    IF NOT ('supplier' = ANY (p.roles)) THEN RAISE EXCEPTION 'Đối tác % chưa là nhà cung cấp', p.code USING ERRCODE = 'VV027'; END IF;
    IF NEW.status <> 'draft' THEN RAISE EXCEPTION 'Đơn mua mới phải là nháp' USING ERRCODE = 'VV027'; END IF;
    RETURN NEW;
  END IF;
  IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Mỗi lần sửa đơn mua phải tăng version đúng 1' USING ERRCODE = 'VV006'; END IF;
  IF NEW.status <> OLD.status THEN
    ok := (OLD.status, NEW.status) IN (('draft', 'pending'), ('draft', 'approved'), ('draft', 'cancelled'), ('pending', 'approved'), ('pending', 'rejected'), ('pending', 'cancelled'),
      ('rejected', 'draft'), ('rejected', 'cancelled'), ('approved', 'sent'), ('approved', 'partial'), ('approved', 'received'), ('approved', 'cancelled'),
      ('sent', 'partial'), ('sent', 'received'), ('sent', 'cancelled'), ('partial', 'received'));
    IF NOT ok THEN RAISE EXCEPTION 'Đơn mua không chuyển từ % sang %', OLD.status, NEW.status USING ERRCODE = 'VV027'; END IF;
    IF NEW.status = 'cancelled' AND EXISTS (SELECT 1 FROM purchase_order_line WHERE tenant_id = NEW.tenant_id AND order_id = NEW.id AND received_qty > 0) THEN
      RAISE EXCEPTION 'Đơn đã nhận hàng, không huỷ được' USING ERRCODE = 'VV027';
    END IF;
  END IF;
  IF OLD.status <> 'draft' AND (NEW.partner_id, NEW.order_date, NEW.warehouse_id, NEW.net, NEW.vat, NEW.total) IS DISTINCT FROM (OLD.partner_id, OLD.order_date, OLD.warehouse_id, OLD.net, OLD.vat, OLD.total) THEN
    RAISE EXCEPTION 'Đơn mua đã gửi duyệt không sửa nội dung: trả về nháp rồi sửa' USING ERRCODE = 'VV027';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER purchase_order_guard BEFORE INSERT OR UPDATE OR DELETE ON purchase_order FOR EACH ROW EXECUTE FUNCTION guard_purchase_order();

/** Dòng đơn mua: thêm/xoá khi đơn còn nháp; sau đó chỉ cột đã nhận/đã lập hoá đơn đổi được; hàng phải đang dùng */
CREATE FUNCTION guard_purchase_order_line() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE st text; p record;
BEGIN
  SELECT status INTO st FROM purchase_order WHERE tenant_id = COALESCE(NEW.tenant_id, OLD.tenant_id) AND id = COALESCE(NEW.order_id, OLD.order_id);
  IF TG_OP = 'UPDATE' THEN
    IF (NEW.tenant_id, NEW.order_id, NEW.line_no, NEW.product_id, NEW.name, NEW.unit, NEW.qty, NEW.unit_price, NEW.vat_code, NEW.vat_rate, NEW.net, NEW.vat, NEW.total)
       IS DISTINCT FROM (OLD.tenant_id, OLD.order_id, OLD.line_no, OLD.product_id, OLD.name, OLD.unit, OLD.qty, OLD.unit_price, OLD.vat_code, OLD.vat_rate, OLD.net, OLD.vat, OLD.total) THEN
      RAISE EXCEPTION 'Dòng đơn mua không sửa nội dung, chỉ cập nhật số đã nhận và đã lập hoá đơn' USING ERRCODE = 'VV027';
    END IF;
    RETURN NEW;
  END IF;
  IF st <> 'draft' THEN RAISE EXCEPTION 'Chỉ thêm hoặc xoá dòng của đơn mua nháp' USING ERRCODE = 'VV027'; END IF;
  IF TG_OP = 'INSERT' THEN
    SELECT code, active INTO p FROM product WHERE tenant_id = NEW.tenant_id AND id = NEW.product_id;
    IF NOT p.active THEN RAISE EXCEPTION 'Hàng % đã ngừng', p.code USING ERRCODE = 'VV024'; END IF;
    RETURN NEW;
  END IF;
  RETURN OLD;
END $$;
CREATE TRIGGER purchase_order_line_guard BEFORE INSERT OR UPDATE OR DELETE ON purchase_order_line FOR EACH ROW EXECUTE FUNCTION guard_purchase_order_line();

-- ───────────────────────── Phiếu nhận hàng ─────────────────────────
CREATE TABLE goods_receipt (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  number text NOT NULL,
  order_id uuid NOT NULL,
  warehouse_id uuid,
  date date NOT NULL,
  stock_move_id uuid,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, number),
  FOREIGN KEY (tenant_id, order_id) REFERENCES purchase_order(tenant_id, id),
  FOREIGN KEY (tenant_id, warehouse_id) REFERENCES warehouse(tenant_id, id),
  FOREIGN KEY (tenant_id, stock_move_id) REFERENCES stock_move(tenant_id, id)
);
CREATE TABLE goods_receipt_line (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  receipt_id uuid NOT NULL,
  line_no int NOT NULL,
  order_line_no int NOT NULL,
  qty numeric(18,3) NOT NULL CHECK (qty > 0),
  unit_cost numeric(18,4) NOT NULL CHECK (unit_cost >= 0),
  PRIMARY KEY (tenant_id, receipt_id, line_no),
  FOREIGN KEY (tenant_id, receipt_id) REFERENCES goods_receipt(tenant_id, id)
);

-- ───────────────────────── Hoá đơn người bán và trả tiền ─────────────────────────
CREATE TABLE vendor_bill (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  number text NOT NULL,
  vendor_invoice text NOT NULL CHECK (length(btrim(vendor_invoice)) > 0),
  order_id uuid NOT NULL,
  partner_id uuid NOT NULL,
  date date NOT NULL,
  due_date date NOT NULL CHECK (due_date >= date),
  net numeric(18,2) NOT NULL CHECK (net >= 0),
  vat numeric(18,2) NOT NULL CHECK (vat >= 0),
  total numeric(18,2) NOT NULL CHECK (total = net + vat AND total > 0),
  paid numeric(18,2) NOT NULL DEFAULT 0 CHECK (paid >= 0 AND paid <= total),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paid')),
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, number),
  UNIQUE (tenant_id, partner_id, vendor_invoice),
  FOREIGN KEY (tenant_id, order_id) REFERENCES purchase_order(tenant_id, id),
  FOREIGN KEY (tenant_id, partner_id) REFERENCES partner(tenant_id, id),
  CHECK ((status = 'paid') = (paid = total))
);
CREATE TABLE vendor_bill_line (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  bill_id uuid NOT NULL,
  line_no int NOT NULL,
  order_line_no int NOT NULL,
  qty numeric(18,3) NOT NULL CHECK (qty > 0),
  unit_price numeric(18,4) NOT NULL CHECK (unit_price >= 0),
  net numeric(18,2) NOT NULL,
  vat numeric(18,2) NOT NULL,
  total numeric(18,2) NOT NULL,
  PRIMARY KEY (tenant_id, bill_id, line_no),
  FOREIGN KEY (tenant_id, bill_id) REFERENCES vendor_bill(tenant_id, id)
);
CREATE TABLE vendor_payment (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  number text NOT NULL,
  bill_id uuid NOT NULL,
  partner_id uuid NOT NULL,
  date date NOT NULL,
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  method text NOT NULL CHECK (method IN ('cash', 'bank')),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, number),
  FOREIGN KEY (tenant_id, bill_id) REFERENCES vendor_bill(tenant_id, id),
  FOREIGN KEY (tenant_id, partner_id) REFERENCES partner(tenant_id, id)
);
CREATE INDEX vendor_bill_open ON vendor_bill (tenant_id, status, due_date);

/** Hoá đơn và phiếu thanh toán chỉ thêm (ngoại lệ: hoá đơn cập nhật số đã trả); không xoá; kỳ kế toán phải mở */
CREATE FUNCTION guard_purchase_doc() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION '% không xoá', TG_TABLE_NAME USING ERRCODE = 'VV005'; END IF;
  IF TG_OP = 'INSERT' THEN
    PERFORM assert_period_open(NEW.tenant_id, NEW.date, CASE TG_TABLE_NAME WHEN 'vendor_bill' THEN 'Hoá đơn mua' WHEN 'vendor_payment' THEN 'Phiếu trả tiền' ELSE 'Phiếu nhận hàng' END);
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME <> 'vendor_bill' THEN RAISE EXCEPTION '% không sửa', TG_TABLE_NAME USING ERRCODE = 'VV005'; END IF;
  IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Mỗi lần sửa hoá đơn mua phải tăng version đúng 1' USING ERRCODE = 'VV006'; END IF;
  IF (NEW.number, NEW.vendor_invoice, NEW.order_id, NEW.partner_id, NEW.date, NEW.due_date, NEW.net, NEW.vat, NEW.total) IS DISTINCT FROM (OLD.number, OLD.vendor_invoice, OLD.order_id, OLD.partner_id, OLD.date, OLD.due_date, OLD.net, OLD.vat, OLD.total) THEN
    RAISE EXCEPTION 'Hoá đơn mua không sửa nội dung' USING ERRCODE = 'VV005';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER goods_receipt_guard BEFORE INSERT OR UPDATE OR DELETE ON goods_receipt FOR EACH ROW EXECUTE FUNCTION guard_purchase_doc();
CREATE TRIGGER vendor_bill_guard BEFORE INSERT OR UPDATE OR DELETE ON vendor_bill FOR EACH ROW EXECUTE FUNCTION guard_purchase_doc();
CREATE TRIGGER vendor_payment_guard BEFORE INSERT OR UPDATE OR DELETE ON vendor_payment FOR EACH ROW EXECUTE FUNCTION guard_purchase_doc();

CREATE FUNCTION guard_purchase_child() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION '% chỉ thêm, không sửa hoặc xoá', TG_TABLE_NAME USING ERRCODE = 'VV005'; END $$;
CREATE TRIGGER goods_receipt_line_frozen BEFORE UPDATE OR DELETE ON goods_receipt_line FOR EACH ROW EXECUTE FUNCTION guard_purchase_child();
CREATE TRIGGER vendor_bill_line_frozen BEFORE UPDATE OR DELETE ON vendor_bill_line FOR EACH ROW EXECUTE FUNCTION guard_purchase_child();

/** Hoá đơn mua và phiếu trả tiền phải có bút toán tự động, Nợ bằng số tiền (lúc COMMIT) */
CREATE FUNCTION check_purchase_posted() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE dr bigint; want bigint;
BEGIN
  IF TG_TABLE_NAME = 'vendor_bill' THEN want := base_minor(NEW.tenant_id, NEW.total); ELSE want := base_minor(NEW.tenant_id, NEW.amount); END IF;
  SELECT sum(l.debit) INTO dr FROM journal_entry e JOIN journal_line l ON l.tenant_id = e.tenant_id AND l.entry_id = e.id
   WHERE e.tenant_id = NEW.tenant_id AND e.source_type = TG_TABLE_NAME AND e.source_id = NEW.id AND e.kind = 'auto';
  IF dr IS NULL THEN RAISE EXCEPTION '% % chưa có bút toán', TG_TABLE_NAME, NEW.number USING ERRCODE = 'VV017'; END IF;
  IF dr <> want THEN RAISE EXCEPTION '% %: bút toán Nợ % khác số tiền %', TG_TABLE_NAME, NEW.number, dr, want USING ERRCODE = 'VV017'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER vendor_bill_posted AFTER INSERT ON vendor_bill DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_purchase_posted();
CREATE CONSTRAINT TRIGGER vendor_payment_posted AFTER INSERT ON vendor_payment DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_purchase_posted();

-- ───────────────────────── Số chứng từ, RLS, quyền ─────────────────────────
INSERT INTO doc_sequence_setting (tenant_id, key, prefix, pad)
  SELECT t.id, k.key, k.prefix, 4 FROM tenant t, (VALUES ('purchase_order', 'DM-{YYYY}-'), ('goods_receipt', 'NH-{YYYY}-'), ('vendor_bill', 'HM-{YYYY}-'), ('vendor_payment', 'PC-{YYYY}-')) AS k(key, prefix)
ON CONFLICT DO NOTHING;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['purchase_order', 'purchase_order_line', 'goods_receipt', 'goods_receipt_line', 'vendor_bill', 'vendor_bill_line', 'vendor_payment'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
    EXECUTE format('GRANT SELECT ON %I TO erp_app, erp_readonly', t);
  END LOOP;
END $$;
GRANT INSERT, DELETE ON purchase_order, purchase_order_line TO erp_app;
GRANT UPDATE (status, order_date, expected_date, warehouse_id, note, net, vat, total, partner_id, buyer_id, decided_by, decided_at, decision_note, sent_at, version, updated_at, updated_by) ON purchase_order TO erp_app;
GRANT UPDATE (received_qty, billed_qty) ON purchase_order_line TO erp_app;
GRANT INSERT ON goods_receipt, goods_receipt_line, vendor_bill, vendor_bill_line, vendor_payment TO erp_app;
GRANT UPDATE (paid, status, version, updated_at, updated_by) ON vendor_bill TO erp_app;
CREATE TRIGGER zz_audit_change AFTER UPDATE ON purchase_order FOR EACH ROW EXECUTE FUNCTION audit_row_change();
