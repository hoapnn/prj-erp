-- 0010 einvoice: hoá đơn điện tử nhiều nhà cung cấp (Q11 = C), sai sót hoá đơn (Q12: điều chỉnh, thay thế, mẫu 04/SS-HĐĐT),
-- phiên bán lẻ POS (Q13). Theo DB Plan v3 Phần D và mục 3.8.
--   1. einvoice_provider (danh mục chung), einvoice_config (nhiều cấu hình song song theo pháp nhân/chi nhánh/mục đích),
--      einvoice_field_map (mapping riêng của tenant).
--   2. einvoice_submission: mỗi lần gửi một hoá đơn sang nhà cung cấp; khoá chống gửi trùng, máy trạng thái, số hợp pháp
--      không đổi sau khi cấp; hoá đơn ERP mang einvoice_ref = provider_ref của lần gửi thành công (kiểm lúc COMMIT).
--   3. Hoá đơn điều chỉnh/thay thế chỉ cho hoá đơn đã gửi CQT; thay thế → hoá đơn gốc 'replaced' (bút toán đảo, 0009);
--      điều chỉnh giảm cấn trừ vào hoá đơn gốc qua invoice_credit; điều chỉnh thông tin không có số tiền.
--   4. einvoice_error_notice (+ dòng): thông báo hoá đơn có sai sót mẫu 04/SS-HĐĐT.
--   5. pos_session: ca bán lẻ theo quầy; hoá đơn POS chỉ khi invoice_order_mode = 'pos' và ca đang mở.

-- ───────────────────────── Nhà cung cấp và cấu hình (Q11 = C) ─────────────────────────
CREATE TABLE einvoice_provider (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9_]+$'),
  name text NOT NULL,
  capabilities text[] NOT NULL DEFAULT '{}',
  real boolean NOT NULL DEFAULT true
);
-- khớp PROVIDERS ở src/platform/einvoice/adapter.js
INSERT INTO einvoice_provider (id, name, capabilities, real) VALUES
  ('mock', 'Giả lập (sandbox)', '{issue,replace,adjust,cancel,pdf,xml}', false),
  ('viettel', 'Viettel S-Invoice', '{issue,replace,adjust,pdf,xml}', true),
  ('vnpt', 'VNPT Invoice', '{issue,replace,adjust,pdf,xml}', true),
  ('misa', 'MISA meInvoice', '{issue,replace,adjust,pdf,xml}', true),
  ('bkav', 'BKAV eHoadon', '{issue,replace,adjust,pdf,xml}', true),
  ('easyinvoice', 'EasyInvoice', '{issue,replace,adjust,pdf,xml}', true),
  ('minvoice', 'M-Invoice', '{issue,replace,adjust,pdf,xml}', true);

CREATE TABLE einvoice_config (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  provider_id text NOT NULL REFERENCES einvoice_provider(id),
  legal_entity_id uuid,                          -- null = pháp nhân mặc định
  branch_id uuid,                                -- null = mọi chi nhánh của pháp nhân
  template_code text NOT NULL CHECK (template_code ~ '^[1-9]$'),   -- ký hiệu mẫu số: 1 GTGT, 2 bán hàng…
  series text NOT NULL CHECK (series ~ '^[CK]\d{2}[TDLMNBGH][A-Z]{2}$'),  -- ví dụ C26TAA (mang năm phát hành)
  purpose text NOT NULL DEFAULT 'sale' CHECK (purpose IN ('sale', 'pos', 'other')),
  environment text NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox', 'production')),
  secret_ref text,                               -- tham chiếu kho bí mật, không lưu mật khẩu
  is_default boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, provider_id, template_code, series),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entity(tenant_id, id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branch(tenant_id, id),
  -- hoá đơn khởi tạo từ máy tính tiền mang ký hiệu loại M, chỉ dùng cho bán lẻ
  CHECK ((purpose = 'pos') = (substr(series, 4, 1) = 'M')),
  CHECK (environment = 'sandbox' OR secret_ref IS NOT NULL)
);
CREATE UNIQUE INDEX einvoice_config_default ON einvoice_config (tenant_id, legal_entity_id, branch_id, purpose) NULLS NOT DISTINCT WHERE is_default AND active;

CREATE FUNCTION guard_einvoice_config() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Cấu hình hoá đơn điện tử không xoá, chỉ ngừng dùng' USING ERRCODE = 'VV005'; END IF;
  IF NEW.branch_id IS NOT NULL AND NOT EXISTS (
     SELECT 1 FROM branch b WHERE b.tenant_id = NEW.tenant_id AND b.id = NEW.branch_id
        AND b.legal_entity_id = coalesce(NEW.legal_entity_id, (SELECT id FROM legal_entity WHERE tenant_id = NEW.tenant_id AND is_default))) THEN
    RAISE EXCEPTION 'Chi nhánh không thuộc pháp nhân của cấu hình' USING ERRCODE = 'VV001';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Mỗi lần sửa phải tăng version đúng 1' USING ERRCODE = 'VV006'; END IF;
    IF (NEW.tenant_id, NEW.id, NEW.provider_id, NEW.legal_entity_id, NEW.branch_id, NEW.template_code, NEW.series, NEW.purpose)
       IS DISTINCT FROM (OLD.tenant_id, OLD.id, OLD.provider_id, OLD.legal_entity_id, OLD.branch_id, OLD.template_code, OLD.series, OLD.purpose) THEN
      RAISE EXCEPTION 'Không đổi nhà cung cấp, mẫu số, ký hiệu của cấu hình: tạo cấu hình mới' USING ERRCODE = 'VV001';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER einvoice_config_guard BEFORE INSERT OR UPDATE OR DELETE ON einvoice_config FOR EACH ROW EXECUTE FUNCTION guard_einvoice_config();

CREATE TABLE einvoice_field_map (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  provider_id text NOT NULL REFERENCES einvoice_provider(id),
  field text NOT NULL,
  rule jsonb NOT NULL,
  PRIMARY KEY (tenant_id, provider_id, field)
);

-- ───────────────────────── Hoá đơn: điều chỉnh, thay thế, cấn trừ (Q12) ─────────────────────────
ALTER TABLE invoice DROP CONSTRAINT invoice_status_check;
ALTER TABLE invoice ADD CONSTRAINT invoice_status_check CHECK (status IN ('draft', 'issued', 'partial', 'paid', 'void', 'cancelled', 'replaced'));
INSERT INTO doc_status_transition (doc, from_status, to_status) VALUES ('invoice', 'issued', 'replaced');

ALTER TABLE invoice
  ADD COLUMN credited_amount numeric(18,2) NOT NULL DEFAULT 0 CHECK (credited_amount >= 0),
  ADD COLUMN reason text,
  ADD COLUMN pos_session_id uuid,
  ADD CONSTRAINT invoice_successor_reason CHECK (kind = 'original' OR length(trim(coalesce(reason, ''))) >= 3),
  ADD CONSTRAINT invoice_settled_le_total CHECK (paid_amount + credited_amount <= total);
-- một hoá đơn gốc chỉ có một hoá đơn thay thế còn hiệu lực
CREATE UNIQUE INDEX invoice_replaced_once ON invoice (tenant_id, original_invoice_id) WHERE kind = 'replace' AND status NOT IN ('void', 'cancelled');

/** Hoá đơn điều chỉnh/thay thế: hoá đơn gốc đã phát hành và đã gửi CQT (chưa gửi thì huỷ được), cùng tiền tệ; điều chỉnh cùng khách */
CREATE FUNCTION guard_invoice_successor() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE o invoice%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.pos_session_id IS DISTINCT FROM OLD.pos_session_id THEN RAISE EXCEPTION 'Không đổi ca bán hàng của hoá đơn' USING ERRCODE = 'VV001'; END IF;
    IF NEW.reason IS DISTINCT FROM OLD.reason AND OLD.status <> 'draft' THEN RAISE EXCEPTION 'Lý do điều chỉnh/thay thế không sửa sau khi phát hành' USING ERRCODE = 'VV001'; END IF;
    IF NEW.status = 'replaced' AND (OLD.paid_amount <> 0 OR OLD.credited_amount <> 0) THEN
      RAISE EXCEPTION 'Hoá đơn % đã thu/cấn trừ: đảo phiếu thu trước khi thay thế', OLD.number USING ERRCODE = 'VV019';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.kind = 'original' OR NEW.original_invoice_id IS NULL THEN RETURN NEW; END IF;  -- thiếu hoá đơn gốc: CHECK invoice_kind_original báo
  SELECT * INTO o FROM invoice WHERE tenant_id = NEW.tenant_id AND id = NEW.original_invoice_id;
  IF o.kind NOT IN ('original', 'replace') THEN RAISE EXCEPTION 'Chỉ điều chỉnh/thay thế hoá đơn gốc hoặc hoá đơn thay thế' USING ERRCODE = 'VV019'; END IF;
  IF o.status NOT IN ('issued', 'partial', 'paid') THEN RAISE EXCEPTION 'Hoá đơn % không còn hiệu lực để điều chỉnh/thay thế', o.number USING ERRCODE = 'VV019'; END IF;
  IF o.einvoice_ref IS NULL THEN RAISE EXCEPTION 'Hoá đơn % chưa gửi CQT: huỷ và lập lại, không cần điều chỉnh/thay thế', o.number USING ERRCODE = 'VV019'; END IF;
  IF NEW.currency <> o.currency THEN RAISE EXCEPTION 'Hoá đơn điều chỉnh/thay thế cùng tiền tệ với hoá đơn gốc' USING ERRCODE = 'VV019'; END IF;
  IF NEW.kind <> 'replace' AND NEW.partner_id <> o.partner_id THEN RAISE EXCEPTION 'Hoá đơn điều chỉnh cùng khách hàng với hoá đơn gốc' USING ERRCODE = 'VV019'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER b_invoice_successor BEFORE INSERT OR UPDATE ON invoice FOR EACH ROW EXECUTE FUNCTION guard_invoice_successor();

/** Cấn trừ: hoá đơn điều chỉnh giảm trừ vào hoá đơn còn phải thu của cùng khách, cùng tiền tệ (chỉ thêm) */
CREATE TABLE invoice_credit (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  credit_invoice_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, credit_invoice_id) REFERENCES invoice(tenant_id, id),
  FOREIGN KEY (tenant_id, invoice_id) REFERENCES invoice(tenant_id, id),
  CHECK (credit_invoice_id <> invoice_id)
);
CREATE INDEX invoice_credit_invoice ON invoice_credit (tenant_id, invoice_id);
CREATE INDEX invoice_credit_credit ON invoice_credit (tenant_id, credit_invoice_id);
CREATE FUNCTION guard_invoice_credit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE c invoice%ROWTYPE; h invoice%ROWTYPE;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Cấn trừ không sửa, không xoá' USING ERRCODE = 'VV005'; END IF;
  SELECT * INTO c FROM invoice WHERE tenant_id = NEW.tenant_id AND id = NEW.credit_invoice_id;
  SELECT * INTO h FROM invoice WHERE tenant_id = NEW.tenant_id AND id = NEW.invoice_id;
  IF c.kind <> 'adjust_down' OR c.status NOT IN ('issued', 'partial') THEN RAISE EXCEPTION 'Chỉ cấn trừ bằng hoá đơn điều chỉnh giảm đã phát hành' USING ERRCODE = 'VV019'; END IF;
  IF h.kind IN ('adjust_down', 'adjust_info') OR h.status NOT IN ('issued', 'partial') THEN RAISE EXCEPTION 'Chỉ cấn trừ vào hoá đơn còn phải thu' USING ERRCODE = 'VV019'; END IF;
  IF (c.partner_id, c.currency) IS DISTINCT FROM (h.partner_id, h.currency) THEN RAISE EXCEPTION 'Cấn trừ khác khách hàng hoặc khác tiền tệ' USING ERRCODE = 'VV001'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER invoice_credit_guard BEFORE INSERT OR UPDATE OR DELETE ON invoice_credit FOR EACH ROW EXECUTE FUNCTION guard_invoice_credit();

/** Hoá đơn điều chỉnh giảm/thông tin không nhận phiếu thu (điều chỉnh giảm được cấn trừ, hoàn tiền làm sau) */
CREATE FUNCTION guard_allocation_kind() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' AND (SELECT kind FROM invoice WHERE tenant_id = NEW.tenant_id AND id = NEW.invoice_id) IN ('adjust_down', 'adjust_info') THEN
    RAISE EXCEPTION 'Không thu tiền cho hoá đơn điều chỉnh giảm hoặc điều chỉnh thông tin' USING ERRCODE = 'VV019';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER b_allocation_kind BEFORE INSERT ON receipt_allocation FOR EACH ROW EXECUTE FUNCTION guard_allocation_kind();

/**
 * Lúc COMMIT (thay bản 0007): tổng đầu = tổng dòng; đã thu = tổng phân bổ; đã cấn trừ = tổng cấn trừ (bên bị trừ hoặc bên trừ);
 * trạng thái thu theo (đã thu + đã cấn trừ); điều chỉnh thông tin không có số tiền; hoá đơn 'replaced' có hoá đơn thay thế đã phát hành.
 */
CREATE OR REPLACE FUNCTION check_invoice(p_tenant uuid, p_id uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE h invoice%ROWTYPE; s record; paid numeric; credited numeric; settled numeric;
BEGIN
  SELECT * INTO h FROM invoice WHERE tenant_id = p_tenant AND id = p_id;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT coalesce(sum(net), 0) AS net, coalesce(sum(vat), 0) AS vat, coalesce(sum(total), 0) AS total INTO s
    FROM invoice_line WHERE tenant_id = p_tenant AND invoice_id = p_id;
  IF (s.net, s.vat, s.total) IS DISTINCT FROM (h.net, h.vat, h.total) THEN
    RAISE EXCEPTION 'Hoá đơn %: tổng đầu phiếu (%/%/%) khác tổng dòng (%/%/%)', coalesce(h.number, h.id::text), h.net, h.vat, h.total, s.net, s.vat, s.total USING ERRCODE = 'VV003';
  END IF;
  IF h.kind = 'adjust_info' AND h.total <> 0 THEN RAISE EXCEPTION 'Hoá đơn điều chỉnh thông tin không có số tiền' USING ERRCODE = 'VV019'; END IF;
  IF h.kind NOT IN ('adjust_info') AND h.status <> 'draft' AND h.status <> 'cancelled' AND h.total <= 0 THEN
    RAISE EXCEPTION 'Hoá đơn %: tổng tiền phải dương', h.number USING ERRCODE = 'VV003';
  END IF;
  SELECT coalesce(sum(amount), 0) INTO paid FROM receipt_allocation WHERE tenant_id = p_tenant AND invoice_id = p_id;
  IF paid <> h.paid_amount THEN
    RAISE EXCEPTION 'Hoá đơn %: đã thu % khác tổng phân bổ phiếu thu %', h.number, h.paid_amount, paid USING ERRCODE = 'VV003';
  END IF;
  SELECT coalesce(sum(amount), 0) INTO credited FROM invoice_credit WHERE tenant_id = p_tenant AND (CASE WHEN h.kind = 'adjust_down' THEN credit_invoice_id ELSE invoice_id END) = p_id;
  IF credited <> h.credited_amount THEN
    RAISE EXCEPTION 'Hoá đơn %: đã cấn trừ % khác tổng cấn trừ %', h.number, h.credited_amount, credited USING ERRCODE = 'VV003';
  END IF;
  settled := paid + credited;
  IF h.status IN ('issued', 'partial', 'paid') AND h.status <> (CASE WHEN settled = 0 THEN 'issued' WHEN settled < h.total THEN 'partial' ELSE 'paid' END) THEN
    RAISE EXCEPTION 'Hoá đơn %: trạng thái % không khớp số đã thu/cấn trừ %', h.number, h.status, settled USING ERRCODE = 'VV003';
  END IF;
  IF h.status = 'replaced' AND NOT EXISTS (SELECT 1 FROM invoice r WHERE r.tenant_id = p_tenant AND r.original_invoice_id = p_id AND r.kind = 'replace' AND r.status IN ('issued', 'partial', 'paid')) THEN
    RAISE EXCEPTION 'Hoá đơn % chỉ chuyển "đã thay thế" cùng lúc phát hành hoá đơn thay thế', h.number USING ERRCODE = 'VV019';
  END IF;
END $$;
CREATE FUNCTION check_invoice_credit_trg() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM check_invoice(NEW.tenant_id, NEW.invoice_id);
  PERFORM check_invoice(NEW.tenant_id, NEW.credit_invoice_id);
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER invoice_credit_consistent AFTER INSERT ON invoice_credit DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_invoice_credit_trg();

/**
 * Bút toán của hoá đơn (thay bản 0009): phát hành → bút toán gốc; huỷ hoặc bị thay thế → bút toán đảo;
 * điều chỉnh thông tin (số tiền 0) không có bút toán. Phiếu thu như 0009.
 */
CREATE OR REPLACE FUNCTION check_doc_posted() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE dr bigint; want bigint; k text;
BEGIN
  IF TG_TABLE_NAME = 'invoice' THEN
    IF NEW.status = 'issued' AND OLD.status = 'draft' THEN k := 'auto';
    ELSIF NEW.status IN ('void', 'replaced') AND OLD.status = 'issued' THEN k := 'reversal';
    ELSE RETURN NULL;
    END IF;
    want := base_minor(NEW.tenant_id, NEW.total_base);
    IF want = 0 THEN RETURN NULL; END IF;
  ELSE
    k := CASE WHEN NEW.kind = 'reversal' THEN 'reversal' ELSE 'auto' END;
    want := base_minor(NEW.tenant_id, abs(NEW.amount_base));
  END IF;
  SELECT sum(l.debit) INTO dr FROM journal_entry e JOIN journal_line l ON l.tenant_id = e.tenant_id AND l.entry_id = e.id
   WHERE e.tenant_id = NEW.tenant_id AND e.source_type = TG_TABLE_NAME AND e.source_id = NEW.id AND e.kind = k;
  IF dr IS NULL THEN
    RAISE EXCEPTION '% % chưa có bút toán (%)', TG_TABLE_NAME, NEW.number, k USING ERRCODE = 'VV017';
  END IF;
  IF (TG_TABLE_NAME = 'invoice' AND dr <> want) OR dr < want THEN
    RAISE EXCEPTION '% %: bút toán Nợ % khác số quy đổi %', TG_TABLE_NAME, NEW.number, dr, want USING ERRCODE = 'VV017';
  END IF;
  RETURN NULL;
END $$;

-- ───────────────────────── Lần gửi hoá đơn điện tử ─────────────────────────
CREATE TABLE einvoice_submission (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL,
  config_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('original', 'replace', 'adjust')),
  related_submission_id uuid,
  idempotency_key text NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'issued', 'rejected', 'failed', 'cancelled')),
  attempts int NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  provider_ref text,
  template_code text NOT NULL,
  series text NOT NULL,
  number text CHECK (number ~ '^\d{1,8}$'),
  lookup_code text,
  tax_authority_code text,
  issued_at timestamptz,
  request jsonb NOT NULL,
  response jsonb,
  last_error jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  version int NOT NULL DEFAULT 1,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, idempotency_key),
  FOREIGN KEY (tenant_id, invoice_id) REFERENCES invoice(tenant_id, id),
  FOREIGN KEY (tenant_id, config_id) REFERENCES einvoice_config(tenant_id, id),
  FOREIGN KEY (tenant_id, related_submission_id) REFERENCES einvoice_submission(tenant_id, id),
  CHECK ((kind = 'original') = (related_submission_id IS NULL)),
  CHECK (status <> 'issued' OR (provider_ref IS NOT NULL AND number IS NOT NULL AND issued_at IS NOT NULL))
);
-- một hoá đơn chỉ có một lần gửi còn sống; số hợp pháp duy nhất theo mẫu số + ký hiệu
CREATE UNIQUE INDEX einvoice_submission_live ON einvoice_submission (tenant_id, invoice_id) WHERE status NOT IN ('rejected', 'failed', 'cancelled');
CREATE UNIQUE INDEX einvoice_submission_number ON einvoice_submission (tenant_id, config_id, number) WHERE number IS NOT NULL;
CREATE INDEX einvoice_submission_due ON einvoice_submission (next_attempt_at) WHERE status = 'queued';

CREATE FUNCTION guard_einvoice_submission() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE h invoice%ROWTYPE; c einvoice_config%ROWTYPE; rel einvoice_submission%ROWTYPE; want text;
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Lần gửi hoá đơn điện tử không xoá' USING ERRCODE = 'VV005'; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'queued' OR NEW.attempts <> 0 OR NEW.version <> 1 OR NEW.provider_ref IS NOT NULL OR NEW.number IS NOT NULL THEN
      RAISE EXCEPTION 'Lần gửi mới phải ở hàng đợi, chưa có kết quả' USING ERRCODE = 'VV001';
    END IF;
    SELECT * INTO h FROM invoice WHERE tenant_id = NEW.tenant_id AND id = NEW.invoice_id;
    SELECT * INTO c FROM einvoice_config WHERE tenant_id = NEW.tenant_id AND id = NEW.config_id;
    IF h.status NOT IN ('issued', 'partial', 'paid') THEN RAISE EXCEPTION 'Chỉ gửi hoá đơn đã phát hành' USING ERRCODE = 'VV019'; END IF;
    IF NOT c.active THEN RAISE EXCEPTION 'Cấu hình hoá đơn điện tử đã ngừng dùng' USING ERRCODE = 'VV019'; END IF;
    IF c.legal_entity_id IS NOT NULL AND c.legal_entity_id IS DISTINCT FROM coalesce(h.legal_entity_id, (SELECT id FROM legal_entity WHERE tenant_id = NEW.tenant_id AND is_default)) THEN
      RAISE EXCEPTION 'Cấu hình thuộc pháp nhân khác hoá đơn' USING ERRCODE = 'VV019';
    END IF;
    IF (c.purpose = 'pos') <> (h.pos_session_id IS NOT NULL) THEN RAISE EXCEPTION 'Hoá đơn POS dùng ký hiệu máy tính tiền (M), hoá đơn khác không dùng' USING ERRCODE = 'VV019'; END IF;
    IF (NEW.template_code, NEW.series) IS DISTINCT FROM (c.template_code, c.series) THEN RAISE EXCEPTION 'Mẫu số, ký hiệu phải lấy từ cấu hình' USING ERRCODE = 'VV001'; END IF;
    want := CASE h.kind WHEN 'original' THEN 'original' WHEN 'replace' THEN 'replace' ELSE 'adjust' END;
    IF NEW.kind <> want THEN RAISE EXCEPTION 'Loại lần gửi (%) không khớp loại hoá đơn (%)', NEW.kind, h.kind USING ERRCODE = 'VV001'; END IF;
    IF NEW.kind <> 'original' THEN
      SELECT * INTO rel FROM einvoice_submission WHERE tenant_id = NEW.tenant_id AND id = NEW.related_submission_id;
      IF rel.invoice_id IS DISTINCT FROM h.original_invoice_id OR rel.status <> 'issued' THEN
        RAISE EXCEPTION 'Lần gửi điều chỉnh/thay thế phải trỏ lần gửi đã cấp số của hoá đơn gốc' USING ERRCODE = 'VV019';
      END IF;
    END IF;
    RETURN NEW;
  END IF;
  -- UPDATE
  IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Mỗi lần sửa phải tăng version đúng 1' USING ERRCODE = 'VV006'; END IF;
  IF (NEW.tenant_id, NEW.id, NEW.invoice_id, NEW.config_id, NEW.kind, NEW.related_submission_id, NEW.idempotency_key, NEW.template_code, NEW.series, NEW.request, NEW.created_at, NEW.created_by)
     IS DISTINCT FROM (OLD.tenant_id, OLD.id, OLD.invoice_id, OLD.config_id, OLD.kind, OLD.related_submission_id, OLD.idempotency_key, OLD.template_code, OLD.series, OLD.request, OLD.created_at, OLD.created_by) THEN
    RAISE EXCEPTION 'Không đổi nội dung đã gửi: tạo lần gửi mới' USING ERRCODE = 'VV001';
  END IF;
  IF OLD.status IN ('rejected', 'failed', 'cancelled') THEN RAISE EXCEPTION 'Lần gửi đã kết thúc (%)', OLD.status USING ERRCODE = 'VV002'; END IF;
  IF OLD.status = 'issued' THEN
    IF NEW.status NOT IN ('issued', 'cancelled') OR (NEW.provider_ref, NEW.number, NEW.lookup_code, NEW.tax_authority_code, NEW.issued_at)
       IS DISTINCT FROM (OLD.provider_ref, OLD.number, OLD.lookup_code, OLD.tax_authority_code, OLD.issued_at) THEN
      RAISE EXCEPTION 'Hoá đơn điện tử đã cấp số: số, mã tra cứu, mã CQT không đổi' USING ERRCODE = 'VV001';
    END IF;
  ELSIF NEW.status = 'queued' AND NEW.attempts <> OLD.attempts + 1 THEN
    RAISE EXCEPTION 'Thử lại phải tăng số lần gửi' USING ERRCODE = 'VV001';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER einvoice_submission_guard BEFORE INSERT OR UPDATE OR DELETE ON einvoice_submission FOR EACH ROW EXECUTE FUNCTION guard_einvoice_submission();

/** Lúc COMMIT: lần gửi đã cấp số thì hoá đơn ERP mang đúng einvoice_ref đó */
CREATE FUNCTION check_einvoice_ref() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'issued' AND NOT EXISTS (SELECT 1 FROM invoice WHERE tenant_id = NEW.tenant_id AND id = NEW.invoice_id AND einvoice_ref = NEW.provider_ref) THEN
    RAISE EXCEPTION 'Hoá đơn chưa gắn mã hoá đơn điện tử % của lần gửi', NEW.provider_ref USING ERRCODE = 'VV019';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER einvoice_submission_ref AFTER INSERT OR UPDATE OF status ON einvoice_submission DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_einvoice_ref();

-- ───────────────────────── Thông báo hoá đơn có sai sót (mẫu 04/SS-HĐĐT) ─────────────────────────
CREATE TABLE einvoice_error_notice (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  number text,                                   -- số thông báo, cấp khi gửi (khoá 'einvoice_notice')
  legal_entity_id uuid,
  notice_date date NOT NULL,
  -- tự phát hiện sai sót, hay theo thông báo của cơ quan thuế (mẫu 01/TB-RSĐT)
  basis text NOT NULL DEFAULT 'self' CHECK (basis IN ('self', 'tax_authority')),
  tax_notice_ref text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'accepted', 'rejected')),
  sent_at timestamptz,
  tax_authority_response jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  version int NOT NULL DEFAULT 1,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, number),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entity(tenant_id, id),
  CHECK ((basis = 'tax_authority') = (tax_notice_ref IS NOT NULL)),
  CHECK (status = 'draft' OR (number IS NOT NULL AND sent_at IS NOT NULL))
);
CREATE TABLE einvoice_error_notice_line (
  tenant_id uuid NOT NULL,
  notice_id uuid NOT NULL,
  line_no int NOT NULL CHECK (line_no >= 1),
  submission_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('cancel', 'adjust', 'replace', 'explain')),
  reason text NOT NULL CHECK (length(trim(reason)) >= 3),
  PRIMARY KEY (tenant_id, notice_id, line_no),
  UNIQUE (tenant_id, notice_id, submission_id),
  FOREIGN KEY (tenant_id, notice_id) REFERENCES einvoice_error_notice(tenant_id, id),
  FOREIGN KEY (tenant_id, submission_id) REFERENCES einvoice_submission(tenant_id, id)
);
INSERT INTO doc_status_transition (doc, from_status, to_status) VALUES
  ('einvoice_error_notice', 'draft', 'sent'), ('einvoice_error_notice', 'sent', 'accepted'), ('einvoice_error_notice', 'sent', 'rejected');

CREATE FUNCTION guard_einvoice_error_notice() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Thông báo sai sót không xoá' USING ERRCODE = 'VV005'; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' OR NEW.version <> 1 THEN RAISE EXCEPTION 'Thông báo mới phải là nháp' USING ERRCODE = 'VV001'; END IF;
    RETURN NEW;
  END IF;
  IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Mỗi lần sửa phải tăng version đúng 1' USING ERRCODE = 'VV006'; END IF;
  PERFORM assert_transition('einvoice_error_notice', OLD.status, NEW.status);
  IF OLD.status <> 'draft' AND (NEW.number, NEW.notice_date, NEW.basis, NEW.tax_notice_ref, NEW.legal_entity_id, NEW.sent_at)
     IS DISTINCT FROM (OLD.number, OLD.notice_date, OLD.basis, OLD.tax_notice_ref, OLD.legal_entity_id, OLD.sent_at) THEN
    RAISE EXCEPTION 'Thông báo % đã gửi: không sửa', OLD.number USING ERRCODE = 'VV001';
  END IF;
  IF NEW.status = 'sent' AND OLD.status = 'draft' THEN
    IF NOT EXISTS (SELECT 1 FROM einvoice_error_notice_line WHERE tenant_id = NEW.tenant_id AND notice_id = NEW.id) THEN
      RAISE EXCEPTION 'Thông báo chưa có hoá đơn nào' USING ERRCODE = 'VV019';
    END IF;
    PERFORM assert_period_open(NEW.tenant_id, NEW.notice_date, 'Thông báo sai sót');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER einvoice_error_notice_guard BEFORE INSERT OR UPDATE OR DELETE ON einvoice_error_notice FOR EACH ROW EXECUTE FUNCTION guard_einvoice_error_notice();

CREATE FUNCTION guard_einvoice_error_notice_line() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE st text;
BEGIN
  SELECT status INTO st FROM einvoice_error_notice WHERE tenant_id = coalesce(NEW.tenant_id, OLD.tenant_id) AND id = coalesce(NEW.notice_id, OLD.notice_id);
  IF st <> 'draft' THEN RAISE EXCEPTION 'Thông báo đã gửi: không sửa dòng' USING ERRCODE = 'VV001'; END IF;
  IF TG_OP <> 'DELETE' AND (SELECT status FROM einvoice_submission WHERE tenant_id = NEW.tenant_id AND id = NEW.submission_id) <> 'issued' THEN
    RAISE EXCEPTION 'Chỉ thông báo sai sót cho hoá đơn điện tử đã cấp số' USING ERRCODE = 'VV019';
  END IF;
  RETURN coalesce(NEW, OLD);
END $$;
CREATE TRIGGER einvoice_error_notice_line_guard BEFORE INSERT OR UPDATE OR DELETE ON einvoice_error_notice_line FOR EACH ROW EXECUTE FUNCTION guard_einvoice_error_notice_line();

-- ───────────────────────── Ca bán lẻ POS (Q13) ─────────────────────────
CREATE TABLE pos_session (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL,
  register_code text NOT NULL CHECK (register_code ~ '^[A-Za-z0-9_-]{1,20}$'),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  opened_at timestamptz NOT NULL DEFAULT now(),
  opened_by uuid NOT NULL,
  opening_cash numeric(18,2) NOT NULL DEFAULT 0 CHECK (opening_cash >= 0),
  closed_at timestamptz,
  closed_by uuid,
  closing_cash numeric(18,2) CHECK (closing_cash >= 0),
  note text,
  version int NOT NULL DEFAULT 1,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branch(tenant_id, id),
  CHECK ((status = 'closed') = (closed_at IS NOT NULL AND closed_by IS NOT NULL AND closing_cash IS NOT NULL))
);
-- một quầy chỉ một ca mở
CREATE UNIQUE INDEX pos_session_open ON pos_session (tenant_id, branch_id, register_code) WHERE status = 'open';
ALTER TABLE invoice ADD CONSTRAINT invoice_pos_session_fk FOREIGN KEY (tenant_id, pos_session_id) REFERENCES pos_session(tenant_id, id);
CREATE INDEX invoice_pos_session ON invoice (tenant_id, pos_session_id) WHERE pos_session_id IS NOT NULL;

CREATE FUNCTION guard_pos_session() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Ca bán hàng không xoá' USING ERRCODE = 'VV005'; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'open' OR NEW.version <> 1 THEN RAISE EXCEPTION 'Ca mới phải đang mở' USING ERRCODE = 'VV001'; END IF;
    IF (SELECT invoice_order_mode FROM business_settings WHERE tenant_id = NEW.tenant_id) <> 'pos' THEN
      RAISE EXCEPTION 'Tenant chưa bật bán lẻ (invoice_order_mode = pos)' USING ERRCODE = 'VV020';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Mỗi lần sửa phải tăng version đúng 1' USING ERRCODE = 'VV006'; END IF;
  IF OLD.status = 'closed' THEN RAISE EXCEPTION 'Ca đã đóng không sửa được' USING ERRCODE = 'VV020'; END IF;
  IF (NEW.tenant_id, NEW.id, NEW.branch_id, NEW.register_code, NEW.opened_at, NEW.opened_by, NEW.opening_cash)
     IS DISTINCT FROM (OLD.tenant_id, OLD.id, OLD.branch_id, OLD.register_code, OLD.opened_at, OLD.opened_by, OLD.opening_cash) THEN
    RAISE EXCEPTION 'Không đổi thông tin mở ca' USING ERRCODE = 'VV001';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER pos_session_guard BEFORE INSERT OR UPDATE OR DELETE ON pos_session FOR EACH ROW EXECUTE FUNCTION guard_pos_session();

/** Hoá đơn POS: chế độ pos, ca đang mở, cùng chi nhánh; ca đóng thì không thêm/phát hành hoá đơn vào ca */
CREATE FUNCTION guard_invoice_pos() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s pos_session%ROWTYPE;
BEGIN
  IF NEW.pos_session_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NOT (NEW.status = 'issued' AND OLD.status = 'draft') THEN RETURN NEW; END IF;
  SELECT * INTO s FROM pos_session WHERE tenant_id = NEW.tenant_id AND id = NEW.pos_session_id;
  IF s.status <> 'open' THEN RAISE EXCEPTION 'Ca bán hàng đã đóng' USING ERRCODE = 'VV020'; END IF;
  IF NEW.branch_id IS DISTINCT FROM s.branch_id THEN RAISE EXCEPTION 'Hoá đơn khác chi nhánh của ca bán hàng' USING ERRCODE = 'VV020'; END IF;
  IF (SELECT invoice_order_mode FROM business_settings WHERE tenant_id = NEW.tenant_id) <> 'pos' THEN
    RAISE EXCEPTION 'Tenant chưa bật bán lẻ (invoice_order_mode = pos)' USING ERRCODE = 'VV020';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER c_invoice_pos BEFORE INSERT OR UPDATE ON invoice FOR EACH ROW EXECUTE FUNCTION guard_invoice_pos();

-- ───────────────────────── Bộ đếm, RLS, quyền ─────────────────────────
INSERT INTO doc_sequence_setting (tenant_id, key, prefix, pad) SELECT id, 'einvoice_notice', 'TB-SS-{YYYY}-', 4 FROM tenant ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION create_tenant(
  p_code text, p_name text, p_fy_start date,
  p_currency char(3) DEFAULT 'VND', p_tax_code text DEFAULT NULL, p_fy_months int DEFAULT 12,
  p_regime text DEFAULT 'tt99', p_fy_code text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE t uuid; le uuid;
BEGIN
  INSERT INTO tenant (code, name, currency) VALUES (p_code, p_name, p_currency) RETURNING id INTO t;
  INSERT INTO legal_entity (tenant_id, code, name, tax_code, is_default) VALUES (t, 'LE-01', p_name, p_tax_code, true) RETURNING id INTO le;
  INSERT INTO branch (tenant_id, legal_entity_id, code, name, is_head) VALUES (t, le, 'HO', 'Trụ sở chính', true);
  INSERT INTO business_settings (tenant_id, accounting_regime) VALUES (t, p_regime);
  PERFORM create_fiscal_year(t, coalesce(p_fy_code, 'FY' || extract(year FROM p_fy_start)::text), p_fy_start, p_fy_months);
  PERFORM init_gl_accounts(t);
  INSERT INTO doc_sequence_setting (tenant_id, key, prefix, pad) VALUES (t, 'journal', 'BT-{YYYY}-', 5), (t, 'einvoice_notice', 'TB-SS-{YYYY}-', 4);
  RETURN t;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['einvoice_config', 'einvoice_field_map', 'einvoice_submission', 'einvoice_error_notice', 'einvoice_error_notice_line', 'invoice_credit', 'pos_session'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
  END LOOP;
END $$;
GRANT UPDATE (credited_amount, reason) ON invoice TO erp_app;
GRANT SELECT ON einvoice_provider TO erp_app, erp_readonly;
GRANT SELECT, INSERT ON einvoice_config TO erp_app;
GRANT UPDATE (environment, secret_ref, is_default, active, version) ON einvoice_config TO erp_app;
GRANT SELECT, INSERT, UPDATE (rule) ON einvoice_field_map TO erp_app;
GRANT SELECT, INSERT ON einvoice_submission, einvoice_error_notice, einvoice_error_notice_line, invoice_credit, pos_session TO erp_app;
GRANT UPDATE (status, attempts, next_attempt_at, provider_ref, number, lookup_code, tax_authority_code, issued_at, response, last_error, version) ON einvoice_submission TO erp_app;
GRANT UPDATE (number, status, sent_at, tax_authority_response, version) ON einvoice_error_notice TO erp_app;
GRANT DELETE ON einvoice_error_notice_line TO erp_app;
GRANT UPDATE (status, closed_at, closed_by, closing_cash, note, version) ON pos_session TO erp_app;
GRANT SELECT ON einvoice_config, einvoice_field_map, einvoice_submission, einvoice_error_notice, einvoice_error_notice_line, invoice_credit, pos_session TO erp_readonly;
