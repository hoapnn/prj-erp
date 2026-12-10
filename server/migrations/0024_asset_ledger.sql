-- 0024: tài sản lên sổ cái. Mua TSCĐ (Nợ 211 / Có 331, 112 hoặc 111) và hao mòn luỹ kế đầu kỳ (Nợ nguyên giá / Có 214 + vốn đầu kỳ).
ALTER TABLE fixed_asset ADD COLUMN opening_accumulated numeric(18,2) NOT NULL DEFAULT 0 CHECK (opening_accumulated >= 0 AND opening_accumulated < cost);
ALTER TABLE fixed_asset ADD COLUMN posting text NOT NULL DEFAULT 'none' CHECK (posting IN ('none', 'acquired', 'opening'));

CREATE OR REPLACE FUNCTION guard_fixed_asset() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Tài sản không xoá: thanh lý' USING ERRCODE = 'VV005'; END IF;
  IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Mỗi lần sửa tài sản phải tăng version đúng 1' USING ERRCODE = 'VV006'; END IF;
  IF (NEW.kind, NEW.asset_account, NEW.cost, NEW.residual, NEW.start_period, NEW.months, NEW.category_id, NEW.code, NEW.opening_accumulated)
     IS DISTINCT FROM (OLD.kind, OLD.asset_account, OLD.cost, OLD.residual, OLD.start_period, OLD.months, OLD.category_id, OLD.code, OLD.opening_accumulated) THEN
    RAISE EXCEPTION 'Không đổi nguyên giá, kế hoạch khấu hao hoặc nhóm của tài sản đã đăng ký' USING ERRCODE = 'VV028';
  END IF;
  IF OLD.posting <> 'none' AND NEW.posting <> OLD.posting THEN RAISE EXCEPTION 'Tài sản đã lên sổ cái một lần' USING ERRCODE = 'VV028'; END IF;
  IF OLD.status = 'disposed' THEN RAISE EXCEPTION 'Tài sản đã thanh lý' USING ERRCODE = 'VV028'; END IF;
  RETURN NEW;
END $$;
GRANT UPDATE (posting) ON fixed_asset TO erp_app;

ALTER TABLE journal_entry DROP CONSTRAINT journal_entry_source_type_check;
ALTER TABLE journal_entry ADD CONSTRAINT journal_entry_source_type_check CHECK (source_type IN
  ('invoice', 'receipt', 'manual', 'fx_revaluation', 'import', 'stock_move', 'vendor_bill', 'vendor_payment', 'asset_run', 'asset_disposal', 'asset_acquisition', 'asset_opening'));

CREATE TABLE asset_acquisition (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL,
  date date NOT NULL,
  source text NOT NULL CHECK (source IN ('payable', 'bank', 'cash')),
  partner_id uuid,
  vat numeric(18,2) NOT NULL DEFAULT 0 CHECK (vat >= 0),
  total numeric(18,2) NOT NULL CHECK (total > 0),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, asset_id),
  FOREIGN KEY (tenant_id, asset_id) REFERENCES fixed_asset(tenant_id, id),
  FOREIGN KEY (tenant_id, partner_id) REFERENCES partner(tenant_id, id),
  CHECK (source <> 'payable' OR partner_id IS NOT NULL)
);
ALTER TABLE asset_acquisition ENABLE ROW LEVEL SECURITY;
ALTER TABLE asset_acquisition FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON asset_acquisition USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);
GRANT SELECT ON asset_acquisition TO erp_app, erp_readonly;
GRANT INSERT ON asset_acquisition TO erp_app;
CREATE FUNCTION asset_acquisition_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Phiếu mua tài sản chỉ thêm, không sửa hoặc xoá' USING ERRCODE = 'VV005'; END $$;
CREATE TRIGGER asset_acquisition_immutable BEFORE UPDATE OR DELETE ON asset_acquisition FOR EACH ROW EXECUTE FUNCTION asset_acquisition_frozen();
