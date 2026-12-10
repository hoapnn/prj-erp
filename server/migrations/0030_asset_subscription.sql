-- 0030: thuê bao (phần mềm, dịch vụ) trên server — phương án A: mỗi kỳ trả tiền là một công cụ dụng cụ
-- (Nợ 242 + 1331 / Có 331, 112, 111) rồi phân bổ hàng tháng vào chi phí (6423) bằng lần chạy phân bổ có sẵn.
CREATE TABLE asset_subscription (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  number text NOT NULL,
  name text NOT NULL,
  partner_id uuid,
  term_months int NOT NULL CHECK (term_months BETWEEN 1 AND 60),
  price numeric(18,2) NOT NULL CHECK (price > 0),
  vat numeric(18,2) NOT NULL DEFAULT 0 CHECK (vat >= 0),
  source text NOT NULL CHECK (source IN ('payable', 'bank', 'cash')),
  auto_renew boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  term_start date NOT NULL,
  term_end date NOT NULL,
  term_count int NOT NULL DEFAULT 1 CHECK (term_count >= 1),
  cancelled_on date,
  note text NOT NULL DEFAULT '',
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, number),
  FOREIGN KEY (tenant_id, partner_id) REFERENCES partner(tenant_id, id),
  CHECK (source <> 'payable' OR partner_id IS NOT NULL),
  CHECK (term_end >= term_start),
  CHECK (status <> 'cancelled' OR cancelled_on IS NOT NULL)
);
CREATE TABLE asset_subscription_term (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL,
  term_no int NOT NULL,
  asset_id uuid NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  price numeric(18,2) NOT NULL,
  vat numeric(18,2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, subscription_id, term_no),
  FOREIGN KEY (tenant_id, subscription_id) REFERENCES asset_subscription(tenant_id, id),
  FOREIGN KEY (tenant_id, asset_id) REFERENCES fixed_asset(tenant_id, id)
);

CREATE FUNCTION guard_asset_subscription() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Thuê bao không xoá: huỷ' USING ERRCODE = 'VV005'; END IF;
  IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Mỗi lần sửa thuê bao phải tăng version đúng 1' USING ERRCODE = 'VV006'; END IF;
  IF (NEW.number, NEW.name, NEW.partner_id, NEW.source) IS DISTINCT FROM (OLD.number, OLD.name, OLD.partner_id, OLD.source) THEN
    RAISE EXCEPTION 'Không đổi số, tên, nhà cung cấp hoặc nguồn tiền của thuê bao' USING ERRCODE = 'VV001';
  END IF;
  IF OLD.status = 'cancelled' AND NEW IS DISTINCT FROM OLD THEN RAISE EXCEPTION 'Thuê bao đã huỷ, không sửa' USING ERRCODE = 'VV005'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER asset_subscription_guard BEFORE UPDATE OR DELETE ON asset_subscription FOR EACH ROW EXECUTE FUNCTION guard_asset_subscription();
CREATE FUNCTION guard_asset_subscription_term() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Kỳ thuê bao chỉ thêm, không sửa hay xoá' USING ERRCODE = 'VV005'; END $$;
CREATE TRIGGER asset_subscription_term_guard BEFORE UPDATE OR DELETE ON asset_subscription_term FOR EACH ROW EXECUTE FUNCTION guard_asset_subscription_term();

INSERT INTO doc_sequence_setting (tenant_id, key, prefix, pad) SELECT t.id, 'asset_subscription', 'TB-{YYYY}-', 4 FROM tenant t ON CONFLICT DO NOTHING;
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['asset_subscription', 'asset_subscription_term'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
    EXECUTE format('GRANT SELECT ON %I TO erp_app, erp_readonly', t);
    EXECUTE format('GRANT INSERT ON %I TO erp_app', t);
  END LOOP;
END $$;
GRANT UPDATE (auto_renew, status, term_start, term_end, term_count, price, vat, cancelled_on, note, version, updated_at, updated_by) ON asset_subscription TO erp_app;
