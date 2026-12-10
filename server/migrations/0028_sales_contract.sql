-- 0028: hợp đồng bán. Nháp → hiệu lực → chấm dứt/hết hạn. Mỗi kỳ lập một hoá đơn nháp (gắn hợp đồng); mỗi kỳ chỉ lập một lần.
CREATE TABLE sales_contract (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  number text NOT NULL,
  partner_id uuid NOT NULL,
  title text NOT NULL CHECK (length(btrim(title)) >= 2),
  terms text NOT NULL DEFAULT '',
  start_date date NOT NULL,
  end_date date,
  cycle text NOT NULL CHECK (cycle IN ('month', 'quarter', 'year')),
  auto_renew boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'terminated', 'expired')),
  billed_periods int NOT NULL DEFAULT 0 CHECK (billed_periods >= 0),
  terminated_on date,
  termination_reason text,
  deal_ref text,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, number),
  FOREIGN KEY (tenant_id, partner_id) REFERENCES partner(tenant_id, id),
  CHECK (end_date IS NULL OR end_date >= start_date),
  CHECK (status <> 'terminated' OR (terminated_on IS NOT NULL AND length(btrim(coalesce(termination_reason, ''))) >= 3))
);
CREATE TABLE sales_contract_line (
  tenant_id uuid NOT NULL,
  contract_id uuid NOT NULL,
  line_no int NOT NULL,
  product_id uuid,
  name text NOT NULL,
  unit text NOT NULL DEFAULT '',
  qty numeric(18,3) NOT NULL CHECK (qty > 0),
  unit_price numeric(18,4) NOT NULL CHECK (unit_price >= 0),
  vat_code text CHECK (vat_code IS NULL OR vat_code IN ('exempt', '0', '5', '8', '10')),
  PRIMARY KEY (tenant_id, contract_id, line_no),
  FOREIGN KEY (tenant_id, contract_id) REFERENCES sales_contract(tenant_id, id),
  FOREIGN KEY (tenant_id, product_id) REFERENCES product(tenant_id, id)
);
CREATE TABLE sales_contract_billing (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL,
  period_index int NOT NULL CHECK (period_index >= 0),
  period_start date NOT NULL,
  period_end date NOT NULL,
  invoice_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, contract_id, period_index),
  FOREIGN KEY (tenant_id, contract_id) REFERENCES sales_contract(tenant_id, id),
  FOREIGN KEY (tenant_id, invoice_id) REFERENCES invoice(tenant_id, id)
);

CREATE FUNCTION guard_sales_contract() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Hợp đồng bán không xoá: chấm dứt' USING ERRCODE = 'VV005'; END IF;
  IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Mỗi lần sửa hợp đồng phải tăng version đúng 1' USING ERRCODE = 'VV006'; END IF;
  IF (NEW.number, NEW.partner_id, NEW.cycle, NEW.start_date) IS DISTINCT FROM (OLD.number, OLD.partner_id, OLD.cycle, OLD.start_date) THEN
    RAISE EXCEPTION 'Không đổi số, khách, chu kỳ hoặc ngày bắt đầu của hợp đồng' USING ERRCODE = 'VV001';
  END IF;
  IF NEW.status <> OLD.status AND NOT ((OLD.status, NEW.status) IN (('draft', 'active'), ('active', 'terminated'), ('active', 'expired'))) THEN
    RAISE EXCEPTION 'Hợp đồng không chuyển từ % sang %', OLD.status, NEW.status USING ERRCODE = 'VV002';
  END IF;
  IF OLD.status IN ('terminated', 'expired') THEN RAISE EXCEPTION 'Hợp đồng đã đóng, không sửa' USING ERRCODE = 'VV005'; END IF;
  IF NEW.billed_periods < OLD.billed_periods THEN RAISE EXCEPTION 'Số kỳ đã lập hoá đơn không giảm' USING ERRCODE = 'VV001'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER sales_contract_guard BEFORE UPDATE OR DELETE ON sales_contract FOR EACH ROW EXECUTE FUNCTION guard_sales_contract();
CREATE FUNCTION sales_contract_child_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION '% chỉ thêm, không sửa hoặc xoá', TG_TABLE_NAME USING ERRCODE = 'VV005'; END $$;
CREATE TRIGGER sales_contract_line_immutable BEFORE UPDATE OR DELETE ON sales_contract_line FOR EACH ROW EXECUTE FUNCTION sales_contract_child_frozen();
CREATE TRIGGER sales_contract_billing_immutable BEFORE UPDATE OR DELETE ON sales_contract_billing FOR EACH ROW EXECUTE FUNCTION sales_contract_child_frozen();

INSERT INTO doc_sequence_setting (tenant_id, key, prefix, pad) SELECT t.id, 'sales_contract', 'HDB-{YYYY}-', 4 FROM tenant t ON CONFLICT DO NOTHING;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['sales_contract', 'sales_contract_line', 'sales_contract_billing'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
    EXECUTE format('GRANT SELECT ON %I TO erp_app, erp_readonly', t);
  END LOOP;
END $$;
GRANT INSERT ON sales_contract, sales_contract_line, sales_contract_billing TO erp_app;
GRANT UPDATE (status, end_date, auto_renew, terms, billed_periods, terminated_on, termination_reason, version, updated_at, updated_by) ON sales_contract TO erp_app;
