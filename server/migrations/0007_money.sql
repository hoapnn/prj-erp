-- Tiền: tỷ giá VCB + log (Q4), cột quy đổi *_base (Q3), thuế suất có hiệu lực theo ngày + thuế theo dòng (Q14),
-- phân bổ phiếu thu và huỷ phiếu thu bằng phiếu đảo (Report P0 #6, điểm E4), quan hệ đơn – hoá đơn theo cờ (Q13),
-- chặn ngoại tệ khi tenant chưa bật (Q3). DB Plan v3, Phần D dòng 0007.
-- Mã lỗi mới: VV011 ngoại tệ chưa bật · VV012 tỷ giá/thuế không khớp danh mục · VV013 đơn đã có hoá đơn (một đơn một hoá đơn)
--             VV014 thuế suất không có hiệu lực ở ngày chứng từ

-- ───────────────────────── Tỷ giá (Q4): log lần lấy + bảng tỷ giá chỉ thêm, không ghi đè ─────────────────────────
CREATE TABLE fx_rate_fetch (
  id bigserial PRIMARY KEY,
  source text NOT NULL CHECK (source IN ('vcb')),
  source_url text NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  rate_time timestamptz,                     -- mốc giờ trong bảng tỷ giá của ngân hàng
  rate_date date,                            -- ngày áp dụng (giờ Việt Nam)
  raw_sha256 text CHECK (raw_sha256 IS NULL OR raw_sha256 ~ '^[0-9a-f]{64}$'),
  status text NOT NULL CHECK (status IN ('ok', 'error')),
  error text,
  row_count int NOT NULL DEFAULT 0,
  CHECK ((status = 'ok') = (error IS NULL AND raw_sha256 IS NOT NULL AND rate_date IS NOT NULL))
);

CREATE TABLE fx_rate (
  id bigserial PRIMARY KEY,
  tenant_id uuid REFERENCES tenant(id),      -- null = tỷ giá chung lấy từ ngân hàng; có tenant = tỷ giá sửa tay của tenant
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  date date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('buy_cash', 'buy_transfer', 'sell')),
  rate numeric(18,6) NOT NULL CHECK (rate > 0),
  source text NOT NULL CHECK (source IN ('vcb', 'manual')),
  fetch_id bigint REFERENCES fx_rate_fetch(id),
  reason text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (source <> 'vcb' OR (fetch_id IS NOT NULL AND tenant_id IS NULL)),
  CHECK (source <> 'manual' OR (tenant_id IS NOT NULL AND fetch_id IS NULL AND created_by IS NOT NULL AND length(trim(coalesce(reason, ''))) >= 3))
);
CREATE UNIQUE INDEX fx_rate_fetch_row ON fx_rate (fetch_id, currency, kind) WHERE fetch_id IS NOT NULL;
CREATE INDEX fx_rate_lookup ON fx_rate (currency, kind, date DESC, created_at DESC);

CREATE FUNCTION guard_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% chỉ thêm, không sửa, không xoá (sửa = thêm dòng mới có lý do)', TG_TABLE_NAME USING ERRCODE = 'VV005';
END $$;
CREATE TRIGGER fx_rate_append_only BEFORE UPDATE OR DELETE ON fx_rate FOR EACH ROW EXECUTE FUNCTION guard_append_only();
CREATE TRIGGER fx_rate_fetch_append_only BEFORE UPDATE OR DELETE ON fx_rate_fetch FOR EACH ROW EXECUTE FUNCTION guard_append_only();

ALTER TABLE fx_rate ENABLE ROW LEVEL SECURITY;
ALTER TABLE fx_rate FORCE ROW LEVEL SECURITY;
-- Đọc: tỷ giá chung + của mình; ghi: chỉ của mình (dòng chung do job erp_fx ghi)
CREATE POLICY tenant_read ON fx_rate FOR SELECT USING (tenant_id IS NULL OR tenant_id = current_setting('app.tenant_id', true)::uuid);
CREATE POLICY tenant_write ON fx_rate FOR INSERT WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);

-- Vai trò của job lấy tỷ giá: chỉ ghi log và tỷ giá chung
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_fx') THEN CREATE ROLE erp_fx NOLOGIN; END IF;
END $$;
GRANT USAGE ON SCHEMA public TO erp_fx;
GRANT SELECT, INSERT ON fx_rate_fetch, fx_rate TO erp_fx;
GRANT USAGE ON SEQUENCE fx_rate_fetch_id_seq, fx_rate_id_seq TO erp_fx;
CREATE POLICY job_shared_rates ON fx_rate TO erp_fx USING (tenant_id IS NULL) WITH CHECK (tenant_id IS NULL AND source = 'vcb');

/**
 * Tỷ giá áp dụng cho ngày p_date: dòng có ngày gần nhất ≤ p_date; cùng ngày thì tỷ giá sửa tay của tenant thắng
 * tỷ giá ngân hàng, dòng mới thắng dòng cũ. Chạy dưới RLS của người gọi.
 */
CREATE FUNCTION fx_rate_at(p_currency char(3), p_date date, p_kind text) RETURNS fx_rate
LANGUAGE sql STABLE AS $$
  SELECT * FROM fx_rate
   WHERE currency = p_currency AND kind = p_kind AND date <= p_date
   ORDER BY date DESC, (source = 'manual') DESC, created_at DESC, id DESC
   LIMIT 1
$$;

-- ───────────────────────── Thuế suất có hiệu lực theo ngày (Q14) ─────────────────────────
CREATE TABLE tax_rate (
  id bigserial PRIMARY KEY,
  tenant_id uuid REFERENCES tenant(id),      -- null = danh mục chung (pháp quy)
  code text NOT NULL CHECK (code ~ '^[A-Z0-9_]{2,20}$'),
  kind text NOT NULL CHECK (kind IN ('vat', 'sct', 'env', 'fct', 'pit', 'other')),
  name text NOT NULL,
  rate numeric(7,3) NOT NULL CHECK (rate >= 0),   -- phần trăm (8 = 8%)
  valid_from date NOT NULL,
  valid_to date,
  legal_ref text,
  CHECK (valid_to IS NULL OR valid_to >= valid_from)
);
CREATE INDEX tax_rate_lookup ON tax_rate (code, valid_from DESC);

/** Cùng mã, cùng phạm vi (chung hoặc một tenant) thì khoảng hiệu lực không chồng nhau; chỉ thêm, đóng hiệu lực bằng valid_to */
CREATE FUNCTION guard_tax_rate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Thuế suất không xoá, đóng hiệu lực bằng valid_to' USING ERRCODE = 'VV005'; END IF;
  IF TG_OP = 'UPDATE' AND (NEW.id, NEW.tenant_id, NEW.code, NEW.kind, NEW.rate, NEW.valid_from) IS DISTINCT FROM (OLD.id, OLD.tenant_id, OLD.code, OLD.kind, OLD.rate, OLD.valid_from) THEN
    RAISE EXCEPTION 'Thuế suất chỉ sửa được ngày hết hiệu lực' USING ERRCODE = 'VV001';
  END IF;
  IF EXISTS (SELECT 1 FROM tax_rate t WHERE t.code = NEW.code AND t.tenant_id IS NOT DISTINCT FROM NEW.tenant_id AND t.id <> NEW.id
               AND t.valid_from <= coalesce(NEW.valid_to, 'infinity') AND NEW.valid_from <= coalesce(t.valid_to, 'infinity')) THEN
    RAISE EXCEPTION 'Thuế suất % chồng khoảng hiệu lực', NEW.code USING ERRCODE = 'VV001';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER tax_rate_guard BEFORE INSERT OR UPDATE OR DELETE ON tax_rate FOR EACH ROW EXECUTE FUNCTION guard_tax_rate();

-- Danh mục chung. VAT 8%: giảm 2% theo NĐ 15/2022 (01/02–31/12/2022) và liên tục từ 01/07/2023 đến 31/12/2026
-- (NĐ 44/2023, 94/2023, 72/2024, 180/2024, 174/2025 theo NQ 204/2025/QH15). Kế toán trưởng cần soát trước go live.
INSERT INTO tax_rate (code, kind, name, rate, valid_from, valid_to, legal_ref) VALUES
  ('VAT10', 'vat', 'Thuế GTGT 10%', 10, '2009-01-01', NULL, 'Luật Thuế GTGT'),
  ('VAT5', 'vat', 'Thuế GTGT 5%', 5, '2009-01-01', NULL, 'Luật Thuế GTGT'),
  ('VAT0', 'vat', 'Thuế GTGT 0%', 0, '2009-01-01', NULL, 'Luật Thuế GTGT'),
  ('KCT', 'vat', 'Không chịu thuế GTGT', 0, '2009-01-01', NULL, 'Luật Thuế GTGT'),
  ('VAT8', 'vat', 'Thuế GTGT 8% (giảm 2%)', 8, '2022-02-01', '2022-12-31', 'NĐ 15/2022/NĐ-CP'),
  ('VAT8', 'vat', 'Thuế GTGT 8% (giảm 2%)', 8, '2023-07-01', '2026-12-31', 'NĐ 44/2023, 94/2023, 72/2024, 180/2024, 174/2025');

/** Mã thuế VAT ứng với vat_code trên dòng (giữ cột cũ làm bản chụp VAT, Q14) */
CREATE FUNCTION vat_tax_code(p_vat_code text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_vat_code WHEN 'exempt' THEN 'KCT' WHEN '0' THEN 'VAT0' WHEN '5' THEN 'VAT5' WHEN '8' THEN 'VAT8' WHEN '10' THEN 'VAT10' END
$$;

/** Thuế suất có hiệu lực ngày p_date: của tenant nếu có, không thì danh mục chung */
CREATE FUNCTION tax_rate_at(p_tenant uuid, p_code text, p_date date) RETURNS tax_rate
LANGUAGE sql STABLE AS $$
  SELECT * FROM tax_rate
   WHERE code = p_code AND (tenant_id IS NULL OR tenant_id = p_tenant) AND valid_from <= p_date AND (valid_to IS NULL OR valid_to >= p_date)
   ORDER BY (tenant_id IS NULL), valid_from DESC LIMIT 1
$$;

-- Thuế theo dòng: một dòng có nhiều loại thuế. Dòng VAT do CSDL tự giữ khớp với cột vat_* của dòng chứng từ.
CREATE TABLE line_tax (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  doc_type text NOT NULL CHECK (doc_type IN ('sales_order_line', 'invoice_line')),
  line_id uuid NOT NULL,
  tax_rate_id bigint NOT NULL REFERENCES tax_rate(id),
  tax_code text NOT NULL,
  kind text NOT NULL,
  base numeric(18,2) NOT NULL,
  rate numeric(7,3) NOT NULL,
  amount numeric(18,2) NOT NULL,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, doc_type, line_id, kind)
);

/**
 * Dòng chứng từ thêm/sửa/xoá (chỉ khi còn nháp, các guard 0005 đã chặn phần còn lại) → giữ dòng thuế VAT tương ứng.
 * Thuế suất trên dòng phải đúng danh mục và còn hiệu lực ở ngày chứng từ (đơn: ngày đặt; hoá đơn: ngày phát hành
 * hoặc hôm nay khi còn nháp; kiểm lại lúc phát hành). SECURITY DEFINER: erp_app chỉ đọc line_tax.
 */
CREATE FUNCTION sync_line_vat() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d date; tr tax_rate; code text;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    DELETE FROM line_tax WHERE tenant_id = OLD.tenant_id AND doc_type = TG_TABLE_NAME AND line_id = OLD.id AND kind = 'vat';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF TG_TABLE_NAME = 'sales_order_line' THEN
    SELECT order_date INTO d FROM sales_order WHERE tenant_id = NEW.tenant_id AND id = (to_jsonb(NEW) ->> 'order_id')::uuid;
  ELSE
    SELECT coalesce(issue_date, (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) INTO d FROM invoice WHERE tenant_id = NEW.tenant_id AND id = (to_jsonb(NEW) ->> 'invoice_id')::uuid;
  END IF;
  code := vat_tax_code(NEW.vat_code);
  tr := tax_rate_at(NEW.tenant_id, code, d);
  IF tr.id IS NULL THEN
    RAISE EXCEPTION 'Thuế suất % không có hiệu lực ngày %', code, d USING ERRCODE = 'VV014';
  END IF;
  IF tr.rate <> NEW.vat_rate THEN
    RAISE EXCEPTION 'Thuế suất dòng (% %%) khác danh mục % (% %%)', NEW.vat_rate, code, tr.rate USING ERRCODE = 'VV012';
  END IF;
  INSERT INTO line_tax (tenant_id, doc_type, line_id, tax_rate_id, tax_code, kind, base, rate, amount)
  VALUES (NEW.tenant_id, TG_TABLE_NAME, NEW.id, tr.id, code, 'vat', NEW.net, tr.rate, NEW.vat);
  RETURN NEW;
END $$;
CREATE TRIGGER z_line_vat AFTER INSERT OR DELETE OR UPDATE OF net, vat, vat_code, vat_rate ON sales_order_line FOR EACH ROW EXECUTE FUNCTION sync_line_vat();
CREATE TRIGGER z_line_vat AFTER INSERT OR DELETE OR UPDATE OF net, vat, vat_code, vat_rate ON invoice_line FOR EACH ROW EXECUTE FUNCTION sync_line_vat();

/** Lúc phát hành: mọi dòng VAT của hoá đơn phải còn hiệu lực ở ngày phát hành (đợt giảm thuế có thể hết giữa chừng) */
CREATE FUNCTION check_invoice_tax_at_issue() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE bad text;
BEGIN
  IF NEW.status = 'issued' AND OLD.status = 'draft' THEN
    SELECT lt.tax_code INTO bad FROM invoice_line l JOIN line_tax lt ON lt.tenant_id = l.tenant_id AND lt.doc_type = 'invoice_line' AND lt.line_id = l.id
     WHERE l.tenant_id = NEW.tenant_id AND l.invoice_id = NEW.id AND (tax_rate_at(NEW.tenant_id, lt.tax_code, NEW.issue_date)).rate IS DISTINCT FROM lt.rate
     LIMIT 1;
    IF bad IS NOT NULL THEN
      RAISE EXCEPTION 'Thuế suất % không còn hiệu lực ngày phát hành %: sửa dòng trước khi phát hành', bad, NEW.issue_date USING ERRCODE = 'VV014';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER invoice_tax_at_issue BEFORE UPDATE OF status ON invoice FOR EACH ROW EXECUTE FUNCTION check_invoice_tax_at_issue();

-- ───────────────────────── Tiền hạch toán (*_base, Q3) và chế độ ngoại tệ ─────────────────────────
CREATE FUNCTION base_precision(p_tenant uuid) RETURNS int LANGUAGE sql STABLE AS $$
  SELECT CASE currency WHEN 'VND' THEN 0 ELSE 2 END FROM tenant WHERE id = p_tenant
$$;

ALTER TABLE sales_order ADD COLUMN fx_rate_id bigint REFERENCES fx_rate(id), ADD COLUMN net_base numeric(18,2), ADD COLUMN vat_base numeric(18,2), ADD COLUMN total_base numeric(18,2);
ALTER TABLE invoice     ADD COLUMN fx_rate_id bigint REFERENCES fx_rate(id), ADD COLUMN net_base numeric(18,2), ADD COLUMN vat_base numeric(18,2), ADD COLUMN total_base numeric(18,2);
ALTER TABLE receipt     ADD COLUMN fx_rate numeric(18,6) NOT NULL DEFAULT 1 CHECK (fx_rate > 0), ADD COLUMN fx_rate_id bigint REFERENCES fx_rate(id), ADD COLUMN amount_base numeric(18,2);

/**
 * (Tên trigger zz_: chạy sau các guard 0005 để lỗi bất biến/khách hàng báo trước lỗi tiền tệ.)
 * Trước khi ghi chứng từ tiền: tiền tệ phải được tenant bật (fx_mode), cùng tiền hạch toán thì tỷ giá = 1,
 * fx_rate_id (nếu có) đúng tiền tệ và đúng tỷ giá; tính *_base = số × tỷ giá làm tròn theo tiền hạch toán.
 */
CREATE FUNCTION fill_money_base() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  base_cur char(3);
  mode text;
  p int;
  r fx_rate;
  j jsonb := to_jsonb(NEW);
BEGIN
  SELECT t.currency, s.fx_mode INTO base_cur, mode FROM tenant t JOIN business_settings s ON s.tenant_id = t.id WHERE t.id = NEW.tenant_id;
  p := CASE base_cur WHEN 'VND' THEN 0 ELSE 2 END;
  IF TG_OP = 'INSERT' OR NEW.currency IS DISTINCT FROM OLD.currency OR NEW.fx_rate IS DISTINCT FROM OLD.fx_rate OR NEW.fx_rate_id IS DISTINCT FROM OLD.fx_rate_id THEN
    IF NEW.currency = base_cur THEN
      IF NEW.fx_rate <> 1 THEN RAISE EXCEPTION 'Chứng từ bằng tiền hạch toán phải có tỷ giá 1' USING ERRCODE = 'VV012'; END IF;
    ELSIF mode = 'vnd_only' THEN
      RAISE EXCEPTION 'Tenant chưa bật ngoại tệ (fx_mode = vnd_only): không ghi được chứng từ %', NEW.currency USING ERRCODE = 'VV011';
    END IF;
    IF NEW.fx_rate_id IS NOT NULL THEN
      SELECT * INTO r FROM fx_rate WHERE id = NEW.fx_rate_id;
      IF r.currency IS DISTINCT FROM NEW.currency OR r.rate IS DISTINCT FROM NEW.fx_rate THEN
        RAISE EXCEPTION 'Tỷ giá chứng từ khác dòng tỷ giá đã chọn' USING ERRCODE = 'VV012';
      END IF;
    END IF;
  END IF;
  IF TG_TABLE_NAME = 'receipt' THEN
    NEW.amount_base := round((j ->> 'amount')::numeric * NEW.fx_rate, p);
  ELSE
    -- tổng quy đổi = net quy đổi + VAT quy đổi, để sổ cái cân (không làm tròn tổng riêng)
    NEW.net_base := round((j ->> 'net')::numeric * NEW.fx_rate, p);
    NEW.vat_base := round((j ->> 'vat')::numeric * NEW.fx_rate, p);
    NEW.total_base := NEW.net_base + NEW.vat_base;
  END IF;
  RETURN NEW;
END $$;

-- Dữ liệu có sẵn: tính *_base một lần, tắt trigger khoá chặt trong lúc bổ sung cột
ALTER TABLE sales_order DISABLE TRIGGER USER;
ALTER TABLE invoice DISABLE TRIGGER USER;
ALTER TABLE receipt DISABLE TRIGGER USER;
UPDATE sales_order d SET net_base = round(net * fx_rate, base_precision(tenant_id)), vat_base = round(vat * fx_rate, base_precision(tenant_id)),
  total_base = round(net * fx_rate, base_precision(tenant_id)) + round(vat * fx_rate, base_precision(tenant_id));
UPDATE invoice d SET net_base = round(net * fx_rate, base_precision(tenant_id)), vat_base = round(vat * fx_rate, base_precision(tenant_id)),
  total_base = round(net * fx_rate, base_precision(tenant_id)) + round(vat * fx_rate, base_precision(tenant_id));
UPDATE receipt r SET fx_rate = i.fx_rate, amount_base = round(r.amount * i.fx_rate, base_precision(r.tenant_id)) FROM invoice i WHERE i.tenant_id = r.tenant_id AND i.id = r.invoice_id;
ALTER TABLE sales_order ENABLE TRIGGER USER;
ALTER TABLE invoice ENABLE TRIGGER USER;
ALTER TABLE receipt ENABLE TRIGGER USER;
ALTER TABLE sales_order ALTER net_base SET NOT NULL, ALTER vat_base SET NOT NULL, ALTER total_base SET NOT NULL;
ALTER TABLE invoice ALTER net_base SET NOT NULL, ALTER vat_base SET NOT NULL, ALTER total_base SET NOT NULL;
ALTER TABLE receipt ALTER amount_base SET NOT NULL;

CREATE TRIGGER zz_money_base BEFORE INSERT OR UPDATE ON sales_order FOR EACH ROW EXECUTE FUNCTION fill_money_base();
CREATE TRIGGER zz_money_base BEFORE INSERT OR UPDATE ON invoice FOR EACH ROW EXECUTE FUNCTION fill_money_base();
CREATE TRIGGER zz_money_base BEFORE INSERT ON receipt FOR EACH ROW EXECUTE FUNCTION fill_money_base();
GRANT UPDATE (fx_rate_id) ON sales_order, invoice TO erp_app;

-- ───────────────────────── Phiếu thu: phân bổ nhiều hoá đơn, huỷ bằng phiếu đảo (E4) ─────────────────────────
-- receipt.invoice_id còn giữ làm "hoá đơn chính" cho phiếu thu một hoá đơn (tương thích API cũ); số đã thu của hoá đơn
-- tính từ receipt_allocation. Phần chưa phân bổ của phiếu thu = khách trả trước.
ALTER TABLE receipt ALTER invoice_id DROP NOT NULL;
ALTER TABLE receipt DROP CONSTRAINT receipt_amount_check;
ALTER TABLE receipt
  ADD COLUMN kind text NOT NULL DEFAULT 'normal' CHECK (kind IN ('normal', 'reversal')),
  ADD COLUMN reversal_of uuid,
  ADD COLUMN reason text,
  ADD CONSTRAINT receipt_reversal_fk FOREIGN KEY (tenant_id, reversal_of) REFERENCES receipt(tenant_id, id),
  ADD CONSTRAINT receipt_partner_fk FOREIGN KEY (tenant_id, partner_id) REFERENCES partner(tenant_id, id),
  ADD CONSTRAINT receipt_kind_amount CHECK (
    (kind = 'normal' AND amount > 0 AND reversal_of IS NULL) OR
    (kind = 'reversal' AND amount < 0 AND reversal_of IS NOT NULL AND length(trim(coalesce(reason, ''))) >= 3));
CREATE UNIQUE INDEX receipt_reversed_once ON receipt (tenant_id, reversal_of) WHERE reversal_of IS NOT NULL;
CREATE INDEX receipt_partner ON receipt (tenant_id, partner_id, date);

CREATE TABLE receipt_allocation (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  receipt_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  amount numeric(18,2) NOT NULL CHECK (amount <> 0),
  amount_base numeric(18,2) NOT NULL,          -- theo tỷ giá phiếu thu; chênh với tỷ giá hoá đơn = chênh lệch tỷ giá đã thực hiện (0009)
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, receipt_id, invoice_id),
  FOREIGN KEY (tenant_id, receipt_id) REFERENCES receipt(tenant_id, id),
  FOREIGN KEY (tenant_id, invoice_id) REFERENCES invoice(tenant_id, id)
);
CREATE INDEX receipt_allocation_invoice ON receipt_allocation (tenant_id, invoice_id);

-- Phiếu thu có sẵn: mỗi phiếu một dòng phân bổ toàn bộ vào hoá đơn của nó
INSERT INTO receipt_allocation (tenant_id, receipt_id, invoice_id, amount, amount_base)
SELECT tenant_id, id, invoice_id, amount, amount_base FROM receipt WHERE invoice_id IS NOT NULL;

/** Phiếu thu: chỉ thêm. Phiếu đảo: đúng âm số tiền phiếu gốc, cùng khách, cùng tiền tệ, cùng tỷ giá, ngày không trước phiếu gốc */
CREATE OR REPLACE FUNCTION guard_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE h invoice%ROWTYPE; o receipt%ROWTYPE;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Phiếu thu không sửa, không xoá (huỷ bằng phiếu đảo)' USING ERRCODE = 'VV005'; END IF;
  IF NEW.invoice_id IS NOT NULL THEN
    SELECT * INTO h FROM invoice WHERE tenant_id = NEW.tenant_id AND id = NEW.invoice_id;
    IF NEW.currency <> h.currency THEN RAISE EXCEPTION 'Tiền tệ phiếu thu (%) khác hoá đơn (%)', NEW.currency, h.currency USING ERRCODE = 'VV001'; END IF;
    IF NEW.partner_id <> h.partner_id THEN RAISE EXCEPTION 'Phiếu thu khác khách hàng của hoá đơn' USING ERRCODE = 'VV001'; END IF;
  END IF;
  IF NEW.kind = 'reversal' THEN
    SELECT * INTO o FROM receipt WHERE tenant_id = NEW.tenant_id AND id = NEW.reversal_of;
    IF o.kind <> 'normal' THEN RAISE EXCEPTION 'Không đảo một phiếu đảo' USING ERRCODE = 'VV002'; END IF;
    IF (NEW.amount, NEW.partner_id, NEW.currency, NEW.fx_rate) IS DISTINCT FROM (-o.amount, o.partner_id, o.currency, o.fx_rate) THEN
      RAISE EXCEPTION 'Phiếu đảo phải đúng âm số tiền, cùng khách, tiền tệ, tỷ giá với phiếu %', o.number USING ERRCODE = 'VV001';
    END IF;
    IF NEW.date < o.date THEN RAISE EXCEPTION 'Ngày phiếu đảo trước ngày phiếu gốc' USING ERRCODE = 'VV001'; END IF;
  END IF;
  PERFORM assert_period_open(NEW.tenant_id, NEW.date, 'Phiếu thu');
  RETURN NEW;
END $$;

/**
 * Dòng phân bổ: cùng khách, cùng tiền tệ với phiếu; phiếu thường chỉ phân bổ dương vào hoá đơn đang mở, ngày thu không
 * trước ngày phát hành; phiếu đảo chỉ phân bổ đúng âm dòng của phiếu gốc. Tính amount_base theo tỷ giá phiếu.
 */
CREATE FUNCTION guard_receipt_allocation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r receipt%ROWTYPE; h invoice%ROWTYPE; orig numeric;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Phân bổ phiếu thu không sửa, không xoá' USING ERRCODE = 'VV005'; END IF;
  SELECT * INTO r FROM receipt WHERE tenant_id = NEW.tenant_id AND id = NEW.receipt_id;
  SELECT * INTO h FROM invoice WHERE tenant_id = NEW.tenant_id AND id = NEW.invoice_id;
  IF h.partner_id <> r.partner_id OR h.currency <> r.currency THEN
    RAISE EXCEPTION 'Phân bổ vào hoá đơn khác khách hàng hoặc khác tiền tệ' USING ERRCODE = 'VV001';
  END IF;
  IF r.kind = 'normal' THEN
    IF NEW.amount <= 0 THEN RAISE EXCEPTION 'Phiếu thu chỉ phân bổ số dương' USING ERRCODE = 'VV001'; END IF;
    IF h.status NOT IN ('issued', 'partial') THEN RAISE EXCEPTION 'Chỉ thu tiền cho hoá đơn đã phát hành chưa thu đủ' USING ERRCODE = 'VV002'; END IF;
    IF r.date < h.issue_date THEN RAISE EXCEPTION 'Ngày thu trước ngày phát hành' USING ERRCODE = 'VV001'; END IF;
  ELSE
    SELECT amount INTO orig FROM receipt_allocation WHERE tenant_id = NEW.tenant_id AND receipt_id = r.reversal_of AND invoice_id = NEW.invoice_id;
    IF orig IS NULL OR NEW.amount <> -orig THEN
      RAISE EXCEPTION 'Phiếu đảo chỉ đảo đúng các dòng phân bổ của phiếu gốc' USING ERRCODE = 'VV001';
    END IF;
  END IF;
  NEW.amount_base := round(NEW.amount * r.fx_rate, base_precision(NEW.tenant_id));
  RETURN NEW;
END $$;
CREATE TRIGGER receipt_allocation_guard BEFORE INSERT OR UPDATE OR DELETE ON receipt_allocation FOR EACH ROW EXECUTE FUNCTION guard_receipt_allocation();

/** Lúc COMMIT: phiếu thường phân bổ không quá số tiền; phiếu đảo đảo đủ mọi dòng phân bổ của phiếu gốc */
CREATE FUNCTION check_receipt(p_tenant uuid, p_id uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE r receipt%ROWTYPE; s numeric; missing int;
BEGIN
  SELECT * INTO r FROM receipt WHERE tenant_id = p_tenant AND id = p_id;
  SELECT coalesce(sum(amount), 0) INTO s FROM receipt_allocation WHERE tenant_id = p_tenant AND receipt_id = p_id;
  IF r.kind = 'normal' AND s > r.amount THEN
    RAISE EXCEPTION 'Phiếu thu %: phân bổ % vượt số tiền %', r.number, s, r.amount USING ERRCODE = 'VV003';
  END IF;
  IF r.kind = 'reversal' THEN
    SELECT count(*) INTO missing FROM receipt_allocation a WHERE a.tenant_id = p_tenant AND a.receipt_id = r.reversal_of
       AND NOT EXISTS (SELECT 1 FROM receipt_allocation b WHERE b.tenant_id = p_tenant AND b.receipt_id = p_id AND b.invoice_id = a.invoice_id);
    IF missing > 0 THEN RAISE EXCEPTION 'Phiếu đảo %: chưa đảo đủ các dòng phân bổ của phiếu gốc', r.number USING ERRCODE = 'VV003'; END IF;
  END IF;
END $$;
CREATE FUNCTION check_receipt_trg() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'receipt' THEN PERFORM check_receipt(NEW.tenant_id, NEW.id);
  ELSE PERFORM check_receipt(NEW.tenant_id, NEW.receipt_id); PERFORM check_invoice(NEW.tenant_id, NEW.invoice_id);
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER receipt_consistent ON receipt;
CREATE CONSTRAINT TRIGGER receipt_consistent AFTER INSERT ON receipt DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_receipt_trg();
CREATE CONSTRAINT TRIGGER receipt_allocation_consistent AFTER INSERT ON receipt_allocation DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_receipt_trg();

/** Lúc COMMIT (thay bản 0005): đã thu = tổng phân bổ (kể cả phân bổ âm của phiếu đảo); trạng thái khớp số đã thu */
CREATE OR REPLACE FUNCTION check_invoice(p_tenant uuid, p_id uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  h invoice%ROWTYPE;
  s record;
  paid numeric;
BEGIN
  SELECT * INTO h FROM invoice WHERE tenant_id = p_tenant AND id = p_id;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT coalesce(sum(net), 0) AS net, coalesce(sum(vat), 0) AS vat, coalesce(sum(total), 0) AS total INTO s
    FROM invoice_line WHERE tenant_id = p_tenant AND invoice_id = p_id;
  IF (s.net, s.vat, s.total) IS DISTINCT FROM (h.net, h.vat, h.total) THEN
    RAISE EXCEPTION 'Hoá đơn %: tổng đầu phiếu (%/%/%) khác tổng dòng (%/%/%)', coalesce(h.number, h.id::text), h.net, h.vat, h.total, s.net, s.vat, s.total USING ERRCODE = 'VV003';
  END IF;
  SELECT coalesce(sum(amount), 0) INTO paid FROM receipt_allocation WHERE tenant_id = p_tenant AND invoice_id = p_id;
  IF paid <> h.paid_amount THEN
    RAISE EXCEPTION 'Hoá đơn %: đã thu % khác tổng phân bổ phiếu thu %', h.number, h.paid_amount, paid USING ERRCODE = 'VV003';
  END IF;
  IF h.status IN ('issued', 'partial', 'paid') AND h.status <> (CASE WHEN paid = 0 THEN 'issued' WHEN paid < h.total THEN 'partial' ELSE 'paid' END) THEN
    RAISE EXCEPTION 'Hoá đơn %: trạng thái % không khớp số đã thu %', h.number, h.status, paid USING ERRCODE = 'VV003';
  END IF;
END $$;

-- E4: hoá đơn đi lùi trạng thái thu chỉ qua phiếu đảo (số đã thu giảm do phân bổ âm; check_invoice giữ khớp lúc COMMIT)
INSERT INTO doc_status_transition (doc, from_status, to_status) VALUES
  ('invoice', 'paid', 'partial'), ('invoice', 'paid', 'issued'), ('invoice', 'partial', 'issued');

/** Đã thu chỉ giảm khi có phiếu đảo trong cùng giao dịch: kiểm bằng phân bổ âm của hoá đơn này */
CREATE FUNCTION guard_paid_decrease() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.paid_amount < OLD.paid_amount AND NOT EXISTS (
     SELECT 1 FROM receipt_allocation a JOIN receipt r ON r.tenant_id = a.tenant_id AND r.id = a.receipt_id
      WHERE a.tenant_id = NEW.tenant_id AND a.invoice_id = NEW.id AND r.kind = 'reversal' AND a.created_at = now()) THEN
    RAISE EXCEPTION 'Số đã thu chỉ giảm qua phiếu thu đảo' USING ERRCODE = 'VV002';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER invoice_paid_decrease BEFORE UPDATE OF paid_amount ON invoice FOR EACH ROW EXECUTE FUNCTION guard_paid_decrease();

-- ───────────────────────── Quan hệ đơn – hoá đơn theo cờ (Q13) ─────────────────────────
DROP INDEX invoice_one_per_order;

/** one_per_order: một đơn chỉ một hoá đơn gốc còn hiệu lực. Khoá dòng đơn để hai giao dịch đồng thời không cùng lọt. */
CREATE FUNCTION guard_invoice_order_mode() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE mode text;
BEGIN
  IF NEW.order_id IS NULL OR NEW.kind <> 'original' THEN RETURN NEW; END IF;
  PERFORM 1 FROM sales_order WHERE tenant_id = NEW.tenant_id AND id = NEW.order_id FOR UPDATE;
  SELECT invoice_order_mode INTO mode FROM business_settings WHERE tenant_id = NEW.tenant_id;
  IF mode = 'one_per_order' AND EXISTS (
     SELECT 1 FROM invoice WHERE tenant_id = NEW.tenant_id AND order_id = NEW.order_id AND kind = 'original' AND status NOT IN ('void', 'cancelled') AND id <> NEW.id) THEN
    RAISE EXCEPTION 'Đơn đã có hoá đơn (chế độ một đơn một hoá đơn)' USING ERRCODE = 'VV013';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER c_invoice_order_mode BEFORE INSERT ON invoice FOR EACH ROW EXECUTE FUNCTION guard_invoice_order_mode();

/** Lúc COMMIT: mọi chế độ, tổng SL đã lập hoá đơn (hoá đơn gốc còn hiệu lực) theo dòng đơn ≤ SL đã giao */
CREATE FUNCTION check_invoiced_qty() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE bad text;
BEGIN
  SELECT ol.name INTO bad FROM sales_order_line ol
   WHERE ol.tenant_id = NEW.tenant_id AND ol.id = NEW.order_line_id
     AND (SELECT coalesce(sum(il.qty), 0) FROM invoice_line il JOIN invoice i ON i.tenant_id = il.tenant_id AND i.id = il.invoice_id
           WHERE il.tenant_id = NEW.tenant_id AND il.order_line_id = ol.id AND i.kind = 'original' AND i.status NOT IN ('void', 'cancelled')) > ol.delivered_qty;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'Dòng "%": số lượng lập hoá đơn vượt số đã giao', bad USING ERRCODE = 'VV003'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER invoice_line_qty AFTER INSERT OR UPDATE ON invoice_line DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  WHEN (NEW.order_line_id IS NOT NULL) EXECUTE FUNCTION check_invoiced_qty();
CREATE INDEX invoice_line_order_line ON invoice_line (tenant_id, order_line_id) WHERE order_line_id IS NOT NULL;
ALTER TABLE invoice_line ADD CONSTRAINT invoice_line_order_line_fk FOREIGN KEY (tenant_id, order_line_id) REFERENCES sales_order_line(tenant_id, id);

-- ───────────────────────── RLS và quyền ─────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['line_tax', 'receipt_allocation'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
  END LOOP;
END $$;
-- tax_rate: danh mục chung đọc được, dòng riêng của tenant chỉ tenant đó thấy và thêm
ALTER TABLE tax_rate ENABLE ROW LEVEL SECURITY;
ALTER TABLE tax_rate FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_read ON tax_rate FOR SELECT USING (tenant_id IS NULL OR tenant_id = current_setting('app.tenant_id', true)::uuid);
CREATE POLICY tenant_write ON tax_rate FOR INSERT WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);
CREATE POLICY tenant_update ON tax_rate FOR UPDATE USING (tenant_id = current_setting('app.tenant_id', true)::uuid);

GRANT SELECT, INSERT ON fx_rate TO erp_app;
GRANT SELECT ON fx_rate_fetch TO erp_app;
GRANT USAGE ON SEQUENCE fx_rate_id_seq, tax_rate_id_seq TO erp_app;
GRANT SELECT, INSERT ON tax_rate TO erp_app;
GRANT UPDATE (valid_to) ON tax_rate TO erp_app;
GRANT SELECT ON line_tax TO erp_app;
GRANT SELECT, INSERT ON receipt_allocation TO erp_app;
GRANT SELECT ON fx_rate, fx_rate_fetch, tax_rate, line_tax, receipt_allocation TO erp_readonly;
