-- 0025: trả hàng bán. Phiếu trả gắn hoá đơn đã phát hành; nhận hàng nhập lại kho (giá vốn = giá xuất gần nhất, hạch toán Nợ 156 / Có 632 khi bật hạch toán kho);
-- ghi có qua hoá đơn điều chỉnh giảm (cơ chế 0010). Trạng thái: nháp → đã nhận → đã ghi có; nháp có thể huỷ.
CREATE TABLE sales_return (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  number text NOT NULL,
  invoice_id uuid NOT NULL,
  partner_id uuid NOT NULL,
  warehouse_id uuid,
  return_date date NOT NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) >= 3),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'received', 'credited', 'cancelled')),
  stock_move_id uuid,
  credit_invoice_id uuid,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, number),
  FOREIGN KEY (tenant_id, invoice_id) REFERENCES invoice(tenant_id, id),
  FOREIGN KEY (tenant_id, partner_id) REFERENCES partner(tenant_id, id),
  FOREIGN KEY (tenant_id, warehouse_id) REFERENCES warehouse(tenant_id, id),
  FOREIGN KEY (tenant_id, stock_move_id) REFERENCES stock_move(tenant_id, id),
  FOREIGN KEY (tenant_id, credit_invoice_id) REFERENCES invoice(tenant_id, id)
);
CREATE TABLE sales_return_line (
  tenant_id uuid NOT NULL,
  return_id uuid NOT NULL,
  line_no int NOT NULL,
  invoice_line_id uuid NOT NULL,
  product_id uuid,
  qty numeric(18,3) NOT NULL CHECK (qty > 0),
  PRIMARY KEY (tenant_id, return_id, line_no),
  UNIQUE (tenant_id, return_id, invoice_line_id),
  FOREIGN KEY (tenant_id, return_id) REFERENCES sales_return(tenant_id, id),
  FOREIGN KEY (tenant_id, invoice_line_id) REFERENCES invoice_line(tenant_id, id)
);

CREATE FUNCTION guard_sales_return() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Phiếu trả hàng không xoá: huỷ' USING ERRCODE = 'VV005'; END IF;
  IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Mỗi lần sửa phiếu trả hàng phải tăng version đúng 1' USING ERRCODE = 'VV006'; END IF;
  IF (NEW.number, NEW.invoice_id, NEW.partner_id) IS DISTINCT FROM (OLD.number, OLD.invoice_id, OLD.partner_id) THEN
    RAISE EXCEPTION 'Không đổi số, hoá đơn hoặc khách của phiếu trả hàng' USING ERRCODE = 'VV001';
  END IF;
  IF NEW.status <> OLD.status AND NOT ((OLD.status, NEW.status) IN (('draft', 'received'), ('draft', 'cancelled'), ('received', 'credited'))) THEN
    RAISE EXCEPTION 'Phiếu trả hàng không chuyển từ % sang %', OLD.status, NEW.status USING ERRCODE = 'VV002';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER sales_return_guard BEFORE UPDATE OR DELETE ON sales_return FOR EACH ROW EXECUTE FUNCTION guard_sales_return();
CREATE FUNCTION sales_return_line_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Dòng phiếu trả hàng chỉ thêm, không sửa hoặc xoá' USING ERRCODE = 'VV005'; END $$;
CREATE TRIGGER sales_return_line_immutable BEFORE UPDATE OR DELETE ON sales_return_line FOR EACH ROW EXECUTE FUNCTION sales_return_line_frozen();

INSERT INTO doc_sequence_setting (tenant_id, key, prefix, pad) SELECT t.id, 'sales_return', 'TH-{YYYY}-', 4 FROM tenant t ON CONFLICT DO NOTHING;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['sales_return', 'sales_return_line'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
    EXECUTE format('GRANT SELECT ON %I TO erp_app, erp_readonly', t);
  END LOOP;
END $$;
GRANT INSERT ON sales_return, sales_return_line TO erp_app;
GRANT UPDATE (status, warehouse_id, stock_move_id, credit_invoice_id, version, updated_at, updated_by) ON sales_return TO erp_app;
