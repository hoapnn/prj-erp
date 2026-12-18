-- 0026: trả hàng mua (ghi giảm hoá đơn người bán). Phiếu trả gắn một hoá đơn mua; xuất kho phần hàng hoá, bút toán Nợ 331 / Có hàng (hoặc 3388) + 1331.
-- Số đã trả lại cộng vào vendor_bill.returned: còn nợ = total - paid - returned.
ALTER TABLE vendor_bill ADD COLUMN returned numeric(18,2) NOT NULL DEFAULT 0 CHECK (returned >= 0);
ALTER TABLE vendor_bill DROP CONSTRAINT vendor_bill_check2;
ALTER TABLE vendor_bill DROP CONSTRAINT vendor_bill_check3;
ALTER TABLE vendor_bill ADD CONSTRAINT vendor_bill_settle_check CHECK (paid >= 0 AND paid + returned <= total);
ALTER TABLE vendor_bill ADD CONSTRAINT vendor_bill_status_settle_check CHECK ((status = 'paid') = (paid + returned = total));
GRANT UPDATE (returned) ON vendor_bill TO erp_app;

CREATE TABLE purchase_return (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  number text NOT NULL,
  bill_id uuid NOT NULL,
  partner_id uuid NOT NULL,
  warehouse_id uuid,
  return_date date NOT NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) >= 3),
  net numeric(18,2) NOT NULL CHECK (net >= 0),
  vat numeric(18,2) NOT NULL CHECK (vat >= 0),
  total numeric(18,2) NOT NULL CHECK (total = net + vat AND total > 0),
  stock_move_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, number),
  FOREIGN KEY (tenant_id, bill_id) REFERENCES vendor_bill(tenant_id, id),
  FOREIGN KEY (tenant_id, partner_id) REFERENCES partner(tenant_id, id),
  FOREIGN KEY (tenant_id, warehouse_id) REFERENCES warehouse(tenant_id, id),
  FOREIGN KEY (tenant_id, stock_move_id) REFERENCES stock_move(tenant_id, id)
);
CREATE TABLE purchase_return_line (
  tenant_id uuid NOT NULL,
  return_id uuid NOT NULL,
  line_no int NOT NULL,
  bill_line_no int NOT NULL,
  qty numeric(18,3) NOT NULL CHECK (qty > 0),
  unit_price numeric(18,4) NOT NULL CHECK (unit_price >= 0),
  net numeric(18,2) NOT NULL,
  vat numeric(18,2) NOT NULL,
  total numeric(18,2) NOT NULL,
  PRIMARY KEY (tenant_id, return_id, line_no),
  UNIQUE (tenant_id, return_id, bill_line_no),
  FOREIGN KEY (tenant_id, return_id) REFERENCES purchase_return(tenant_id, id)
);

CREATE FUNCTION purchase_return_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION '% chỉ thêm, không sửa hoặc xoá', TG_TABLE_NAME USING ERRCODE = 'VV005'; END $$;
CREATE TRIGGER purchase_return_immutable BEFORE UPDATE OR DELETE ON purchase_return FOR EACH ROW EXECUTE FUNCTION purchase_return_frozen();
CREATE TRIGGER purchase_return_line_immutable BEFORE UPDATE OR DELETE ON purchase_return_line FOR EACH ROW EXECUTE FUNCTION purchase_return_frozen();
CREATE FUNCTION purchase_return_period() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN PERFORM assert_period_open(NEW.tenant_id, NEW.return_date, 'Phiếu trả hàng mua'); RETURN NEW; END $$;
CREATE TRIGGER purchase_return_period_open BEFORE INSERT ON purchase_return FOR EACH ROW EXECUTE FUNCTION purchase_return_period();

/** Phiếu trả hàng mua phải có bút toán tự động, Nợ 331 bằng tổng phiếu (lúc COMMIT) */
CREATE FUNCTION check_purchase_return_posted() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE dr bigint;
BEGIN
  SELECT sum(l.debit) INTO dr FROM journal_entry e JOIN journal_line l ON l.tenant_id = e.tenant_id AND l.entry_id = e.id
   WHERE e.tenant_id = NEW.tenant_id AND e.source_type = 'purchase_return' AND e.source_id = NEW.id AND e.kind = 'auto';
  IF dr IS NULL THEN RAISE EXCEPTION 'Phiếu trả hàng mua % chưa có bút toán', NEW.number USING ERRCODE = 'VV017'; END IF;
  IF dr <> base_minor(NEW.tenant_id, NEW.total) THEN RAISE EXCEPTION 'Phiếu trả hàng mua %: bút toán Nợ % khác số tiền %', NEW.number, dr, base_minor(NEW.tenant_id, NEW.total) USING ERRCODE = 'VV017'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER purchase_return_posted AFTER INSERT ON purchase_return DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_purchase_return_posted();

ALTER TABLE journal_entry DROP CONSTRAINT journal_entry_source_type_check;
ALTER TABLE journal_entry ADD CONSTRAINT journal_entry_source_type_check CHECK (source_type IN
  ('invoice', 'receipt', 'manual', 'fx_revaluation', 'import', 'stock_move', 'vendor_bill', 'vendor_payment', 'asset_run', 'asset_disposal', 'asset_acquisition', 'asset_opening', 'purchase_return'));

INSERT INTO doc_sequence_setting (tenant_id, key, prefix, pad) SELECT t.id, 'purchase_return', 'TM-{YYYY}-', 4 FROM tenant t ON CONFLICT DO NOTHING;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['purchase_return', 'purchase_return_line'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
    EXECUTE format('GRANT SELECT ON %I TO erp_app, erp_readonly', t);
  END LOOP;
END $$;
GRANT INSERT ON purchase_return, purchase_return_line TO erp_app;
