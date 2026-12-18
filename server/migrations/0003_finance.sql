-- Tài chính (thu): hoá đơn, hàng đợi lập hoá đơn, phiếu thu (DB Plan v2, mục 2.7).
-- Chứng từ kế toán không xoá, chỉ huỷ (status = 'void'). "Quá hạn" tính khi đọc từ due_date, không lưu.

CREATE TABLE invoice (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  number text,                                   -- HD-, rỗng khi nháp
  order_id uuid,
  partner_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'partial', 'paid', 'void')),
  issue_date date,
  due_date date,
  payment_term_days int NOT NULL CHECK (payment_term_days BETWEEN 0 AND 365),
  currency char(3) NOT NULL,
  fx_rate numeric(18,6) NOT NULL DEFAULT 1 CHECK (fx_rate > 0),
  net numeric(18,2) NOT NULL,
  vat numeric(18,2) NOT NULL,
  total numeric(18,2) NOT NULL,
  paid_amount numeric(18,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  einvoice_ref text,
  void_reason text,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, partner_id) REFERENCES partner(tenant_id, id),
  FOREIGN KEY (tenant_id, order_id) REFERENCES sales_order(tenant_id, id),
  CHECK (paid_amount <= total),
  CHECK (status = 'draft' OR number IS NOT NULL),
  CHECK (currency <> 'VND' OR (net = trunc(net) AND vat = trunc(vat) AND total = trunc(total) AND paid_amount = trunc(paid_amount)))
);
CREATE UNIQUE INDEX invoice_number ON invoice (tenant_id, number) WHERE number IS NOT NULL;
-- một đơn không lập hai hoá đơn (trừ hoá đơn đã huỷ)
CREATE UNIQUE INDEX invoice_one_per_order ON invoice (tenant_id, order_id) WHERE status <> 'void' AND order_id IS NOT NULL;
CREATE INDEX invoice_open ON invoice (tenant_id, due_date) WHERE status IN ('issued', 'partial');

CREATE TABLE invoice_line (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL,
  line_no int NOT NULL,
  order_line_id uuid,
  product_id uuid,
  name text NOT NULL,
  unit text NOT NULL DEFAULT '',
  qty numeric(18,3) NOT NULL CHECK (qty > 0),
  unit_price numeric(18,2) NOT NULL CHECK (unit_price >= 0),
  discount_pct numeric(5,2) NOT NULL DEFAULT 0 CHECK (discount_pct BETWEEN 0 AND 100),
  vat_code text NOT NULL CHECK (vat_code IN ('exempt', '0', '5', '8', '10')),
  vat_rate numeric(5,2) NOT NULL,
  net numeric(18,2) NOT NULL,
  vat numeric(18,2) NOT NULL,
  total numeric(18,2) NOT NULL,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, invoice_id, line_no),
  FOREIGN KEY (tenant_id, invoice_id) REFERENCES invoice(tenant_id, id) ON DELETE CASCADE
);

-- "Sẵn sàng lập hoá đơn" từ sales.order.delivered
CREATE TABLE invoice_queue (
  tenant_id uuid NOT NULL,
  order_id uuid NOT NULL,
  queued_at timestamptz NOT NULL DEFAULT now(),
  invoice_id uuid,
  PRIMARY KEY (tenant_id, order_id),
  FOREIGN KEY (tenant_id, order_id) REFERENCES sales_order(tenant_id, id)
);

CREATE TABLE receipt (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  number text NOT NULL,
  invoice_id uuid NOT NULL,
  partner_id uuid NOT NULL,
  date date NOT NULL,
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  net numeric(18,2) NOT NULL,                    -- phần chưa VAT, CRM tính hoa hồng theo cột này
  method text NOT NULL CHECK (method IN ('cash', 'bank', 'card', 'other')),
  currency char(3) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, number),
  FOREIGN KEY (tenant_id, invoice_id) REFERENCES invoice(tenant_id, id),
  CHECK (currency <> 'VND' OR amount = trunc(amount))
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['invoice', 'invoice_line', 'invoice_queue', 'receipt'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
  END LOOP;
END $$;
GRANT SELECT, INSERT, UPDATE, DELETE ON invoice, invoice_line, invoice_queue TO erp_app;
GRANT SELECT, INSERT ON receipt TO erp_app;
