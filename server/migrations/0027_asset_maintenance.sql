-- 0027: bảo trì tài sản trên server. Lịch → đang làm → xong (ghi chi phí vào sổ khi có tiền) hoặc huỷ; xong có thể hẹn lần sau.
-- Chi phí: Nợ chi phí dịch vụ mua ngoài (6427) + 1331 / Có 331 (nhà cung cấp), 112 hoặc 111 — cùng dạng bút toán mua tài sản.
CREATE TABLE asset_maintenance (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  number text NOT NULL,
  asset_id uuid NOT NULL,
  type text NOT NULL CHECK (type IN ('preventive', 'repair', 'warranty', 'inspection')),
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_progress', 'done', 'cancelled')),
  date date NOT NULL,
  partner_id uuid,
  note text NOT NULL DEFAULT '',
  cost numeric(18,2) NOT NULL DEFAULT 0 CHECK (cost >= 0),
  vat numeric(18,2) NOT NULL DEFAULT 0 CHECK (vat >= 0),
  source text CHECK (source IN ('payable', 'bank', 'cash')),
  done_on date,
  next_date date,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, number),
  FOREIGN KEY (tenant_id, asset_id) REFERENCES fixed_asset(tenant_id, id),
  FOREIGN KEY (tenant_id, partner_id) REFERENCES partner(tenant_id, id),
  CHECK (status <> 'done' OR done_on IS NOT NULL),
  CHECK (cost = 0 OR status <> 'done' OR source IS NOT NULL),
  CHECK (source <> 'payable' OR partner_id IS NOT NULL)
);
CREATE INDEX asset_maintenance_due ON asset_maintenance (tenant_id, status, date);

CREATE FUNCTION guard_asset_maintenance() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Phiếu bảo trì không xoá: huỷ' USING ERRCODE = 'VV005'; END IF;
  IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Mỗi lần sửa phiếu bảo trì phải tăng version đúng 1' USING ERRCODE = 'VV006'; END IF;
  IF (NEW.number, NEW.asset_id, NEW.type) IS DISTINCT FROM (OLD.number, OLD.asset_id, OLD.type) THEN
    RAISE EXCEPTION 'Không đổi số, tài sản hoặc loại của phiếu bảo trì' USING ERRCODE = 'VV001';
  END IF;
  IF NEW.status <> OLD.status AND NOT ((OLD.status, NEW.status) IN (('scheduled', 'in_progress'), ('scheduled', 'done'), ('scheduled', 'cancelled'), ('in_progress', 'done'), ('in_progress', 'cancelled'))) THEN
    RAISE EXCEPTION 'Phiếu bảo trì không chuyển từ % sang %', OLD.status, NEW.status USING ERRCODE = 'VV002';
  END IF;
  IF OLD.status IN ('done', 'cancelled') AND NEW IS DISTINCT FROM OLD THEN RAISE EXCEPTION 'Phiếu bảo trì đã đóng, không sửa' USING ERRCODE = 'VV005'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER asset_maintenance_guard BEFORE UPDATE OR DELETE ON asset_maintenance FOR EACH ROW EXECUTE FUNCTION guard_asset_maintenance();

ALTER TABLE journal_entry DROP CONSTRAINT journal_entry_source_type_check;
ALTER TABLE journal_entry ADD CONSTRAINT journal_entry_source_type_check CHECK (source_type IN
  ('invoice', 'receipt', 'manual', 'fx_revaluation', 'import', 'stock_move', 'vendor_bill', 'vendor_payment', 'asset_run', 'asset_disposal', 'asset_acquisition', 'asset_opening', 'purchase_return', 'asset_maintenance'));

INSERT INTO doc_sequence_setting (tenant_id, key, prefix, pad) SELECT t.id, 'asset_maintenance', 'BT-{YYYY}-', 4 FROM tenant t ON CONFLICT DO NOTHING;
ALTER TABLE asset_maintenance ENABLE ROW LEVEL SECURITY;
ALTER TABLE asset_maintenance FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON asset_maintenance USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);
GRANT SELECT ON asset_maintenance TO erp_app, erp_readonly;
GRANT INSERT ON asset_maintenance TO erp_app;
GRANT UPDATE (status, date, partner_id, note, cost, vat, source, done_on, next_date, version, updated_at, updated_by) ON asset_maintenance TO erp_app;
