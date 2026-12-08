-- Khoá chặt chứng từ ở tầng CSDL (ERP-VVS-DB_Report_v1, mục 2 "P0"; quyết định Q9, Q12, Q24 trong ERP-VVS-DB_Plan_v3).
-- Nguyên tắc: quy tắc nào sai là mất tiền hoặc sai sổ thì CSDL tự chặn, không trông vào code TypeScript nhớ kiểm tra.
--   1. Chứng từ không xoá: thu hồi DELETE của erp_app, trigger chặn xoá với mọi vai trò khi chứng từ đã rời trạng thái nháp.
--   2. Bất biến sau phát hành: nội dung hoá đơn/đơn bán và dòng của chúng đóng băng khi rời nháp; UPDATE chỉ cấp theo cột.
--   3. Máy trạng thái: chỉ các bước trong doc_status_transition, không quay ngược.
--   4. Khoá lạc quan bắt buộc: mọi UPDATE phải tăng version đúng 1.
--   5. Tổng đầu phiếu = tổng dòng, đã thu = tổng phiếu thu, đã giao = tổng phiếu giao (kiểm lúc COMMIT).
--   6. Kỳ kế toán: năm tài chính tuỳ chỉnh (Q9), kỳ tháng; ngày chứng từ rơi vào kỳ đã khoá thì bị từ chối.
--   7. Huỷ hoá đơn đã gửi CQT bị chặn: phải lập hoá đơn điều chỉnh/thay thế (Q12), cột liên kết hoá đơn gốc có sẵn.
--   8. Đăng nhập dev tắt mặc định ở CSDL; người dùng có trạng thái khoá; vai trò chỉ đọc cho báo cáo.
-- Lỗi riêng dùng SQLSTATE lớp 'VV' để API trả mã nghiệp vụ (errors.ts):
--   VV001 bất biến · VV002 chuyển trạng thái sai · VV003 tổng không khớp · VV004 kỳ đã khoá · VV005 cấm xoá
--   VV006 sai version · VV007 hoá đơn điện tử đã gửi CQT · VV010 đăng nhập dev bị tắt

-- ───────────────────────── Cài đặt hệ thống (không theo tenant, erp_app không đọc được) ─────────────────────────
CREATE TABLE system_setting (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Tắt mặc định: chỉ dữ liệu demo (seed) bật lên. Production không chạy seed nên không đăng nhập bằng mã được.
INSERT INTO system_setting (key, value) VALUES ('dev_login', 'false');
REVOKE ALL ON system_setting FROM PUBLIC;

-- ───────────────────────── Người dùng: trạng thái, loại, liên kết IdP (Q24, Report P0 #10) ─────────────────────────
ALTER TABLE app_user
  ADD COLUMN status text NOT NULL DEFAULT 'active' CHECK (status IN ('invited', 'active', 'locked', 'disabled')),
  ADD COLUMN kind text NOT NULL DEFAULT 'internal' CHECK (kind IN ('internal', 'external')),  -- Q24: portal khách/NCC
  ADD COLUMN partner_id uuid,
  ADD COLUMN idp_subject text,                                                                -- 'sub' của Keycloak
  ADD CONSTRAINT app_user_partner_fk FOREIGN KEY (tenant_id, partner_id) REFERENCES partner(tenant_id, id),
  ADD CONSTRAINT app_user_external_partner CHECK ((kind = 'external') = (partner_id IS NOT NULL));
CREATE UNIQUE INDEX app_user_email ON app_user (tenant_id, lower(email)) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX app_user_idp ON app_user (idp_subject) WHERE idp_subject IS NOT NULL;

CREATE OR REPLACE FUNCTION resolve_session(p_tenant_code text, p_user_code text)
RETURNS TABLE (tenant_id uuid, user_id uuid, access jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
BEGIN
  IF coalesce((SELECT s.value = 'true'::jsonb FROM system_setting s WHERE s.key = 'dev_login'), false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Đăng nhập bằng mã (dev) đang tắt trên CSDL này' USING ERRCODE = 'VV010';
  END IF;
  RETURN QUERY
  SELECT t.id, u.id, coalesce((SELECT jsonb_object_agg(a.module, a.role) FROM user_access a WHERE a.tenant_id = t.id AND a.user_id = u.id), '{}'::jsonb)
  FROM tenant t JOIN app_user u ON u.tenant_id = t.id
  WHERE t.code = p_tenant_code AND u.code = p_user_code AND u.status = 'active';
END $$;
REVOKE ALL ON FUNCTION resolve_session(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_session(text, text) TO erp_app;

-- Vai trò chỉ đọc cho bản sao đọc / báo cáo (Report P0 #11). Vẫn chịu RLS: phải đặt app.tenant_id như erp_app.
-- Vai trò đăng nhập của ứng dụng ở production: LOGIN, không SUPERUSER, không BYPASSRLS, chỉ là thành viên erp_app
-- (tạo ngoài migration vì cần mật khẩu; xem server/README.md). server.ts từ chối chạy production bằng superuser.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_readonly') THEN CREATE ROLE erp_readonly NOLOGIN; END IF;
END $$;
GRANT USAGE ON SCHEMA public TO erp_readonly;

-- Relay outbox đọc sự kiện của mọi tenant và đánh dấu đã phát: vai trò riêng, chỉ đúng hai quyền đó (không cần superuser)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_relay') THEN CREATE ROLE erp_relay NOLOGIN; END IF;
END $$;
GRANT USAGE ON SCHEMA public TO erp_relay;
GRANT SELECT, UPDATE (published_at) ON event_outbox TO erp_relay;
CREATE POLICY relay_all_tenants ON event_outbox TO erp_relay USING (true) WITH CHECK (true);

-- ───────────────────────── Máy trạng thái ─────────────────────────
CREATE TABLE doc_status_transition (
  doc text NOT NULL,
  from_status text NOT NULL,
  to_status text NOT NULL,
  PRIMARY KEY (doc, from_status, to_status)
);
INSERT INTO doc_status_transition (doc, from_status, to_status) VALUES
  ('sales_order', 'draft', 'confirmed'),
  ('sales_order', 'draft', 'cancelled'),
  ('sales_order', 'confirmed', 'cancelled'),
  ('sales_order', 'confirmed', 'delivering'),
  ('sales_order', 'confirmed', 'delivered'),
  ('sales_order', 'delivering', 'delivered'),
  ('invoice', 'draft', 'issued'),
  ('invoice', 'draft', 'cancelled'),     -- nháp bỏ đi: giữ dòng, không xoá, không có số
  ('invoice', 'issued', 'partial'),
  ('invoice', 'issued', 'paid'),
  ('invoice', 'partial', 'paid'),
  ('invoice', 'issued', 'void');         -- chỉ khi chưa gửi CQT và chưa thu (trigger bên dưới)

CREATE FUNCTION assert_transition(p_doc text, p_from text, p_to text) RETURNS void
LANGUAGE plpgsql STABLE AS $$
BEGIN
  IF p_from IS DISTINCT FROM p_to AND NOT EXISTS (SELECT 1 FROM doc_status_transition WHERE doc = p_doc AND from_status = p_from AND to_status = p_to) THEN
    RAISE EXCEPTION 'Không chuyển được % từ "%" sang "%"', p_doc, p_from, p_to USING ERRCODE = 'VV002';
  END IF;
END $$;

-- ───────────────────────── Năm tài chính và kỳ kế toán (Q9: năm tuỳ chỉnh, khoá theo tháng) ─────────────────────────
CREATE TABLE fiscal_year (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  code text NOT NULL,                              -- 'FY2026', '2026-2027'
  start_date date NOT NULL,
  end_date date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, code),
  -- Luật Kế toán: kỳ kế toán năm là 12 tháng; năm đầu/cuối có thể ngắn hơn hoặc dài hơn nhưng không quá 15 tháng
  CHECK (end_date >= start_date AND end_date < start_date + interval '15 months')
);

CREATE TABLE fiscal_period (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  fiscal_year_id uuid NOT NULL,
  period_no int NOT NULL CHECK (period_no BETWEEN 1 AND 15),
  start_date date NOT NULL,
  end_date date NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  closed_at timestamptz,
  closed_by uuid,
  reopen_reason text,
  version int NOT NULL DEFAULT 1,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, fiscal_year_id, period_no),
  FOREIGN KEY (tenant_id, fiscal_year_id) REFERENCES fiscal_year(tenant_id, id),
  CHECK (end_date >= start_date),
  CHECK ((status = 'closed') = (closed_at IS NOT NULL))
);
CREATE INDEX fiscal_period_dates ON fiscal_period (tenant_id, start_date, end_date);

-- Năm tài chính không chồng lên nhau
CREATE FUNCTION guard_fiscal_year() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.start_date, NEW.end_date, NEW.tenant_id) IS DISTINCT FROM (OLD.start_date, OLD.end_date, OLD.tenant_id) THEN
    RAISE EXCEPTION 'Không đổi được khoảng ngày của năm tài chính đã tạo' USING ERRCODE = 'VV001';
  END IF;
  IF EXISTS (SELECT 1 FROM fiscal_year y WHERE y.tenant_id = NEW.tenant_id AND y.id <> NEW.id AND y.start_date <= NEW.end_date AND NEW.start_date <= y.end_date) THEN
    RAISE EXCEPTION 'Năm tài chính % chồng lên năm đã có', NEW.code USING ERRCODE = 'VV001';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER fiscal_year_guard BEFORE INSERT OR UPDATE ON fiscal_year FOR EACH ROW EXECUTE FUNCTION guard_fiscal_year();

/** Tạo năm tài chính và các kỳ tháng. p_start bất kỳ ngày nào (doanh nghiệp mới thành lập); kỳ 1 chạy tới hết tháng. */
CREATE FUNCTION create_fiscal_year(p_tenant uuid, p_code text, p_start date, p_months int DEFAULT 12, p_actor uuid DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql AS $$
DECLARE
  y uuid;
  m date := date_trunc('month', p_start)::date;
  last date := (date_trunc('month', p_start) + make_interval(months => p_months) - interval '1 day')::date;
  i int := 0;
BEGIN
  IF p_months NOT BETWEEN 1 AND 15 THEN RAISE EXCEPTION 'Năm tài chính 1–15 tháng' USING ERRCODE = '22023'; END IF;
  INSERT INTO fiscal_year (tenant_id, code, start_date, end_date, created_by) VALUES (p_tenant, p_code, p_start, last, p_actor) RETURNING id INTO y;
  WHILE m <= last LOOP
    i := i + 1;
    INSERT INTO fiscal_period (tenant_id, fiscal_year_id, period_no, start_date, end_date)
    VALUES (p_tenant, y, i, greatest(m, p_start), (m + interval '1 month' - interval '1 day')::date);
    m := (m + interval '1 month')::date;
  END LOOP;
  RETURN y;
END $$;

/** Khoá/mở kỳ theo thứ tự: chỉ khoá khi các kỳ trước đã khoá; chỉ mở lại khi các kỳ sau còn mở; mở lại phải có lý do */
CREATE FUNCTION guard_fiscal_period() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Kỳ kế toán đã bị người khác sửa' USING ERRCODE = 'VV006'; END IF;
  IF (NEW.tenant_id, NEW.id, NEW.fiscal_year_id, NEW.period_no, NEW.start_date, NEW.end_date) IS DISTINCT FROM (OLD.tenant_id, OLD.id, OLD.fiscal_year_id, OLD.period_no, OLD.start_date, OLD.end_date) THEN
    RAISE EXCEPTION 'Không đổi được khoảng ngày của kỳ kế toán' USING ERRCODE = 'VV001';
  END IF;
  IF NEW.status = 'closed' AND OLD.status = 'open' AND EXISTS (
    SELECT 1 FROM fiscal_period p WHERE p.tenant_id = NEW.tenant_id AND p.start_date < NEW.start_date AND p.status = 'open') THEN
    RAISE EXCEPTION 'Phải khoá các kỳ trước trước' USING ERRCODE = 'VV002';
  END IF;
  IF NEW.status = 'open' AND OLD.status = 'closed' THEN
    IF EXISTS (SELECT 1 FROM fiscal_period p WHERE p.tenant_id = NEW.tenant_id AND p.start_date > NEW.start_date AND p.status = 'closed') THEN
      RAISE EXCEPTION 'Phải mở lại các kỳ sau trước' USING ERRCODE = 'VV002';
    END IF;
    IF coalesce(length(trim(NEW.reopen_reason)), 0) < 3 THEN RAISE EXCEPTION 'Mở lại kỳ cần lý do' USING ERRCODE = 'VV002'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER fiscal_period_guard BEFORE UPDATE ON fiscal_period FOR EACH ROW EXECUTE FUNCTION guard_fiscal_period();

/**
 * Ngày chứng từ phải nằm trong kỳ đang mở. Tenant chưa khai báo năm tài chính nào thì chưa áp (giai đoạn khởi tạo);
 * đã khai báo thì ngày ngoài mọi năm cũng bị từ chối.
 */
CREATE FUNCTION assert_period_open(p_tenant uuid, p_date date, p_what text) RETURNS void
LANGUAGE plpgsql STABLE AS $$
DECLARE st text;
BEGIN
  IF p_date IS NULL OR NOT EXISTS (SELECT 1 FROM fiscal_year WHERE tenant_id = p_tenant) THEN RETURN; END IF;
  SELECT status INTO st FROM fiscal_period WHERE tenant_id = p_tenant AND p_date BETWEEN start_date AND end_date;
  IF st IS NULL THEN
    RAISE EXCEPTION '% ngày % nằm ngoài các năm tài chính đã khai báo', p_what, p_date USING ERRCODE = 'VV004';
  ELSIF st <> 'open' THEN
    RAISE EXCEPTION '% ngày % thuộc kỳ kế toán đã khoá', p_what, p_date USING ERRCODE = 'VV004';
  END IF;
END $$;

-- ───────────────────────── Hoá đơn ─────────────────────────
-- Trạng thái thêm 'cancelled' (nháp bỏ đi, không số). Hoá đơn điều chỉnh/thay thế liên kết hoá đơn gốc (Q12).
ALTER TABLE invoice DROP CONSTRAINT invoice_status_check;
ALTER TABLE invoice ADD CONSTRAINT invoice_status_check CHECK (status IN ('draft', 'issued', 'partial', 'paid', 'void', 'cancelled'));
DO $$
DECLARE c text;
BEGIN
  -- CHECK (status = 'draft' OR number IS NOT NULL) không tên ở 0003: tìm theo định nghĩa
  SELECT conname INTO c FROM pg_constraint WHERE conrelid = 'invoice'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%number IS NOT NULL%';
  IF c IS NOT NULL THEN EXECUTE format('ALTER TABLE invoice DROP CONSTRAINT %I', c); END IF;
END $$;
ALTER TABLE invoice
  ADD CONSTRAINT invoice_number_when_issued CHECK (status IN ('draft', 'cancelled') OR (number IS NOT NULL AND issue_date IS NOT NULL)),
  ADD CONSTRAINT invoice_void_reason CHECK (status <> 'void' OR void_reason IS NOT NULL),
  ADD COLUMN kind text NOT NULL DEFAULT 'original' CHECK (kind IN ('original', 'adjust_up', 'adjust_down', 'adjust_info', 'replace')),
  ADD COLUMN original_invoice_id uuid,
  ADD CONSTRAINT invoice_original_fk FOREIGN KEY (tenant_id, original_invoice_id) REFERENCES invoice(tenant_id, id),
  ADD CONSTRAINT invoice_kind_original CHECK ((kind = 'original') = (original_invoice_id IS NULL));
DROP INDEX invoice_one_per_order;
CREATE UNIQUE INDEX invoice_one_per_order ON invoice (tenant_id, order_id) WHERE status NOT IN ('void', 'cancelled') AND order_id IS NOT NULL AND kind = 'original';
-- Chỉ mục khoá ngoại còn thiếu (Report P1)
CREATE INDEX invoice_partner ON invoice (tenant_id, partner_id);
CREATE INDEX invoice_original ON invoice (tenant_id, original_invoice_id) WHERE original_invoice_id IS NOT NULL;
CREATE INDEX receipt_invoice ON receipt (tenant_id, invoice_id);
CREATE INDEX delivery_order ON delivery (tenant_id, order_id);
CREATE INDEX sales_order_partner ON sales_order (tenant_id, partner_id);
CREATE INDEX audit_log_at ON audit_log (tenant_id, at DESC);
CREATE INDEX audit_log_target ON audit_log (tenant_id, target);

CREATE FUNCTION guard_invoice() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' OR NEW.number IS NOT NULL OR NEW.paid_amount <> 0 OR NEW.version <> 1 THEN
      RAISE EXCEPTION 'Hoá đơn mới phải là nháp, chưa số, chưa thu, version 1' USING ERRCODE = 'VV001';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Hoá đơn không xoá được, chỉ huỷ' USING ERRCODE = 'VV005';
  END IF;
  -- UPDATE
  IF NEW.version <> OLD.version + 1 THEN
    RAISE EXCEPTION 'Mỗi lần sửa hoá đơn phải tăng version đúng 1 (khoá lạc quan)' USING ERRCODE = 'VV006';
  END IF;
  IF (NEW.tenant_id, NEW.id, NEW.order_id, NEW.kind, NEW.original_invoice_id, NEW.created_at, NEW.created_by)
     IS DISTINCT FROM (OLD.tenant_id, OLD.id, OLD.order_id, OLD.kind, OLD.original_invoice_id, OLD.created_at, OLD.created_by) THEN
    RAISE EXCEPTION 'Không đổi được nguồn gốc của hoá đơn' USING ERRCODE = 'VV001';
  END IF;
  PERFORM assert_transition('invoice', OLD.status, NEW.status);
  IF OLD.status <> 'draft' THEN
    IF (NEW.partner_id, NEW.currency, NEW.fx_rate, NEW.net, NEW.vat, NEW.total, NEW.payment_term_days, NEW.number, NEW.issue_date, NEW.due_date)
       IS DISTINCT FROM (OLD.partner_id, OLD.currency, OLD.fx_rate, OLD.net, OLD.vat, OLD.total, OLD.payment_term_days, OLD.number, OLD.issue_date, OLD.due_date) THEN
      RAISE EXCEPTION 'Hoá đơn % đã phát hành: nội dung không sửa được, lập hoá đơn điều chỉnh/thay thế', OLD.number USING ERRCODE = 'VV001';
    END IF;
    IF OLD.einvoice_ref IS NOT NULL AND NEW.einvoice_ref IS DISTINCT FROM OLD.einvoice_ref THEN
      RAISE EXCEPTION 'Mã hoá đơn điện tử đã có không đổi được' USING ERRCODE = 'VV001';
    END IF;
  ELSIF NEW.paid_amount <> 0 OR NEW.einvoice_ref IS NOT NULL THEN
    RAISE EXCEPTION 'Hoá đơn nháp chưa thu tiền và chưa gửi CQT' USING ERRCODE = 'VV001';
  END IF;
  IF NEW.status = 'issued' AND OLD.status = 'draft' THEN
    PERFORM assert_period_open(NEW.tenant_id, NEW.issue_date, 'Hoá đơn');
  END IF;
  IF NEW.status = 'void' AND OLD.status <> 'void' THEN
    IF OLD.einvoice_ref IS NOT NULL THEN
      RAISE EXCEPTION 'Hoá đơn % đã gửi CQT: không huỷ, lập hoá đơn điều chỉnh hoặc thay thế (NĐ 70/2025)', OLD.number USING ERRCODE = 'VV007';
    END IF;
    IF OLD.paid_amount <> 0 THEN RAISE EXCEPTION 'Hoá đơn đã thu tiền không huỷ được' USING ERRCODE = 'VV002'; END IF;
    PERFORM assert_period_open(NEW.tenant_id, OLD.issue_date, 'Huỷ hoá đơn phát hành');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER invoice_guard BEFORE INSERT OR UPDATE OR DELETE ON invoice FOR EACH ROW EXECUTE FUNCTION guard_invoice();

/** Dòng hoá đơn chỉ thêm/sửa/xoá khi hoá đơn còn nháp */
CREATE FUNCTION guard_invoice_line() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE st text;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.tenant_id, NEW.invoice_id, NEW.id) IS DISTINCT FROM (OLD.tenant_id, OLD.invoice_id, OLD.id) THEN
    RAISE EXCEPTION 'Không chuyển dòng sang hoá đơn khác' USING ERRCODE = 'VV001';
  END IF;
  SELECT status INTO st FROM invoice WHERE tenant_id = coalesce(NEW.tenant_id, OLD.tenant_id) AND id = coalesce(NEW.invoice_id, OLD.invoice_id);
  -- st rỗng: hoá đơn cha đang bị xoá theo CASCADE (chỉ xảy ra với nháp, guard_invoice đã chặn phần còn lại)
  IF st IS NOT NULL AND st <> 'draft' THEN
    RAISE EXCEPTION 'Hoá đơn đã rời trạng thái nháp: dòng không sửa được' USING ERRCODE = 'VV001';
  END IF;
  RETURN coalesce(NEW, OLD);
END $$;
CREATE TRIGGER invoice_line_guard BEFORE INSERT OR UPDATE OR DELETE ON invoice_line FOR EACH ROW EXECUTE FUNCTION guard_invoice_line();

/** Lúc COMMIT: tổng đầu phiếu = tổng dòng; đã thu = tổng phiếu thu; trạng thái thu khớp số tiền */
CREATE FUNCTION check_invoice(p_tenant uuid, p_id uuid) RETURNS void LANGUAGE plpgsql AS $$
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
  SELECT coalesce(sum(amount), 0) INTO paid FROM receipt WHERE tenant_id = p_tenant AND invoice_id = p_id;
  IF paid <> h.paid_amount THEN
    RAISE EXCEPTION 'Hoá đơn %: đã thu % khác tổng phiếu thu %', h.number, h.paid_amount, paid USING ERRCODE = 'VV003';
  END IF;
  IF h.status IN ('issued', 'partial', 'paid') AND h.status <> (CASE WHEN paid = 0 THEN 'issued' WHEN paid < h.total THEN 'partial' ELSE 'paid' END) THEN
    RAISE EXCEPTION 'Hoá đơn %: trạng thái % không khớp số đã thu %', h.number, h.status, paid USING ERRCODE = 'VV003';
  END IF;
END $$;
CREATE FUNCTION check_invoice_trg() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'invoice' THEN PERFORM check_invoice(NEW.tenant_id, NEW.id);
  ELSE PERFORM check_invoice(NEW.tenant_id, NEW.invoice_id);
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER invoice_consistent AFTER INSERT OR UPDATE ON invoice DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_invoice_trg();
CREATE CONSTRAINT TRIGGER invoice_line_consistent AFTER INSERT OR UPDATE ON invoice_line DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_invoice_trg();
CREATE CONSTRAINT TRIGGER receipt_consistent AFTER INSERT ON receipt DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_invoice_trg();

/** Phiếu thu: hoá đơn đang mở, cùng khách, cùng tiền tệ (Report P0 #7), ngày trong kỳ mở; không sửa, không xoá */
CREATE FUNCTION guard_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE h invoice%ROWTYPE;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Phiếu thu không sửa, không xoá' USING ERRCODE = 'VV005'; END IF;
  SELECT * INTO h FROM invoice WHERE tenant_id = NEW.tenant_id AND id = NEW.invoice_id;
  IF h.status NOT IN ('issued', 'partial') THEN RAISE EXCEPTION 'Chỉ thu tiền cho hoá đơn đã phát hành chưa thu đủ' USING ERRCODE = 'VV002'; END IF;
  IF NEW.currency <> h.currency THEN RAISE EXCEPTION 'Tiền tệ phiếu thu (%) khác hoá đơn (%)', NEW.currency, h.currency USING ERRCODE = 'VV001'; END IF;
  IF NEW.partner_id <> h.partner_id THEN RAISE EXCEPTION 'Phiếu thu khác khách hàng của hoá đơn' USING ERRCODE = 'VV001'; END IF;
  IF NEW.date < h.issue_date THEN RAISE EXCEPTION 'Ngày thu trước ngày phát hành' USING ERRCODE = 'VV001'; END IF;
  PERFORM assert_period_open(NEW.tenant_id, NEW.date, 'Phiếu thu');
  RETURN NEW;
END $$;
CREATE TRIGGER receipt_guard BEFORE INSERT OR UPDATE OR DELETE ON receipt FOR EACH ROW EXECUTE FUNCTION guard_receipt();

-- ───────────────────────── Đơn bán và giao hàng ─────────────────────────
CREATE FUNCTION guard_sales_order() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' OR NEW.number IS NOT NULL OR NEW.version <> 1 THEN
      RAISE EXCEPTION 'Đơn mới phải là nháp, chưa số, version 1' USING ERRCODE = 'VV001';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN RAISE EXCEPTION 'Đơn đã xác nhận không xoá được, chỉ huỷ' USING ERRCODE = 'VV005'; END IF;
    RETURN OLD;
  END IF;
  IF NEW.version <> OLD.version + 1 THEN
    RAISE EXCEPTION 'Mỗi lần sửa đơn phải tăng version đúng 1 (khoá lạc quan)' USING ERRCODE = 'VV006';
  END IF;
  IF (NEW.tenant_id, NEW.id, NEW.created_at, NEW.created_by) IS DISTINCT FROM (OLD.tenant_id, OLD.id, OLD.created_at, OLD.created_by) THEN
    RAISE EXCEPTION 'Không đổi được định danh đơn' USING ERRCODE = 'VV001';
  END IF;
  PERFORM assert_transition('sales_order', OLD.status, NEW.status);
  IF OLD.status <> 'draft' AND (NEW.partner_id, NEW.currency, NEW.fx_rate, NEW.net, NEW.vat, NEW.total, NEW.order_date, NEW.number)
     IS DISTINCT FROM (OLD.partner_id, OLD.currency, OLD.fx_rate, OLD.net, OLD.vat, OLD.total, OLD.order_date, OLD.number) THEN
    RAISE EXCEPTION 'Đơn % đã xác nhận: khách, tiền tệ, số tiền, ngày, số đơn không sửa được', OLD.number USING ERRCODE = 'VV001';
  END IF;
  IF NEW.status = 'confirmed' AND OLD.status = 'draft' AND NEW.number IS NULL THEN
    RAISE EXCEPTION 'Đơn xác nhận phải có số' USING ERRCODE = 'VV001';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER sales_order_guard BEFORE INSERT OR UPDATE OR DELETE ON sales_order FOR EACH ROW EXECUTE FUNCTION guard_sales_order();

/** Dòng đơn: thêm/sửa nội dung chỉ khi nháp; sau đó chỉ số đã giao được tăng (không giảm) */
CREATE FUNCTION guard_sales_order_line() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE st text;
BEGIN
  SELECT status INTO st FROM sales_order WHERE tenant_id = coalesce(NEW.tenant_id, OLD.tenant_id) AND id = coalesce(NEW.order_id, OLD.order_id);
  IF TG_OP = 'INSERT' THEN
    IF st <> 'draft' OR NEW.delivered_qty <> 0 THEN RAISE EXCEPTION 'Chỉ thêm dòng vào đơn nháp' USING ERRCODE = 'VV001'; END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'DELETE' THEN
    IF st IS NOT NULL AND st <> 'draft' THEN RAISE EXCEPTION 'Dòng của đơn đã xác nhận không xoá được' USING ERRCODE = 'VV005'; END IF;
    RETURN OLD;
  END IF;
  IF (NEW.tenant_id, NEW.id, NEW.order_id) IS DISTINCT FROM (OLD.tenant_id, OLD.id, OLD.order_id) THEN
    RAISE EXCEPTION 'Không chuyển dòng sang đơn khác' USING ERRCODE = 'VV001';
  END IF;
  IF st <> 'draft' THEN
    IF (NEW.line_no, NEW.product_id, NEW.name, NEW.unit, NEW.qty, NEW.unit_price, NEW.discount_pct, NEW.vat_code, NEW.vat_rate, NEW.net, NEW.vat, NEW.total)
       IS DISTINCT FROM (OLD.line_no, OLD.product_id, OLD.name, OLD.unit, OLD.qty, OLD.unit_price, OLD.discount_pct, OLD.vat_code, OLD.vat_rate, OLD.net, OLD.vat, OLD.total) THEN
      RAISE EXCEPTION 'Đơn đã xác nhận: dòng không sửa được' USING ERRCODE = 'VV001';
    END IF;
    IF NEW.delivered_qty < OLD.delivered_qty THEN RAISE EXCEPTION 'Số đã giao không giảm được (dùng phiếu trả hàng)' USING ERRCODE = 'VV002'; END IF;
  ELSIF NEW.delivered_qty <> 0 THEN
    RAISE EXCEPTION 'Đơn nháp chưa giao' USING ERRCODE = 'VV001';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER sales_order_line_guard BEFORE INSERT OR UPDATE OR DELETE ON sales_order_line FOR EACH ROW EXECUTE FUNCTION guard_sales_order_line();

/** Lúc COMMIT: tổng đơn = tổng dòng; số đã giao mỗi dòng = tổng phiếu giao */
CREATE FUNCTION check_sales_order(p_tenant uuid, p_id uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  h sales_order%ROWTYPE;
  s record;
  bad text;
BEGIN
  SELECT * INTO h FROM sales_order WHERE tenant_id = p_tenant AND id = p_id;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT coalesce(sum(net), 0) AS net, coalesce(sum(vat), 0) AS vat, coalesce(sum(total), 0) AS total INTO s
    FROM sales_order_line WHERE tenant_id = p_tenant AND order_id = p_id;
  IF (s.net, s.vat, s.total) IS DISTINCT FROM (h.net, h.vat, h.total) THEN
    RAISE EXCEPTION 'Đơn %: tổng đầu phiếu khác tổng dòng', coalesce(h.number, h.id::text) USING ERRCODE = 'VV003';
  END IF;
  SELECT l.name INTO bad FROM sales_order_line l
   WHERE l.tenant_id = p_tenant AND l.order_id = p_id
     AND l.delivered_qty <> coalesce((SELECT sum(d.qty) FROM delivery_line d WHERE d.tenant_id = p_tenant AND d.order_line_id = l.id), 0)
   LIMIT 1;
  IF bad IS NOT NULL THEN RAISE EXCEPTION 'Đơn %: số đã giao của "%" khác tổng phiếu giao', h.number, bad USING ERRCODE = 'VV003'; END IF;
END $$;
CREATE FUNCTION check_sales_order_trg() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_order uuid;
BEGIN
  IF TG_TABLE_NAME = 'sales_order' THEN v_order := NEW.id;
  ELSIF TG_TABLE_NAME = 'sales_order_line' THEN v_order := NEW.order_id;
  ELSE SELECT l.order_id INTO v_order FROM sales_order_line l WHERE l.tenant_id = NEW.tenant_id AND l.id = NEW.order_line_id;
  END IF;
  PERFORM check_sales_order(NEW.tenant_id, v_order);
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER sales_order_consistent AFTER INSERT OR UPDATE ON sales_order DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_sales_order_trg();
CREATE CONSTRAINT TRIGGER sales_order_line_consistent AFTER INSERT OR UPDATE ON sales_order_line DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_sales_order_trg();
CREATE CONSTRAINT TRIGGER delivery_line_consistent AFTER INSERT ON delivery_line DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_sales_order_trg();

/** Phiếu giao: ngày trong kỳ mở, đơn đang giao được; không sửa, không xoá (trả hàng là chứng từ riêng, Q20) */
CREATE FUNCTION guard_delivery() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE st text;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Phiếu giao không sửa, không xoá' USING ERRCODE = 'VV005'; END IF;
  IF TG_TABLE_NAME = 'delivery' THEN
    SELECT status INTO st FROM sales_order WHERE tenant_id = NEW.tenant_id AND id = NEW.order_id;
    IF st NOT IN ('confirmed', 'delivering') THEN RAISE EXCEPTION 'Chỉ giao đơn đã xác nhận' USING ERRCODE = 'VV002'; END IF;
    PERFORM assert_period_open(NEW.tenant_id, NEW.date, 'Phiếu giao');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER delivery_guard BEFORE INSERT OR UPDATE OR DELETE ON delivery FOR EACH ROW EXECUTE FUNCTION guard_delivery();
CREATE TRIGGER delivery_line_guard BEFORE INSERT OR UPDATE OR DELETE ON delivery_line FOR EACH ROW EXECUTE FUNCTION guard_delivery();

-- ───────────────────────── Số chứng từ: không lùi, không xoá ─────────────────────────
CREATE FUNCTION guard_doc_sequence() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Bộ đếm số chứng từ không xoá được' USING ERRCODE = 'VV005'; END IF;
  IF NEW.next_value < OLD.next_value OR (NEW.tenant_id, NEW.key, NEW.year) IS DISTINCT FROM (OLD.tenant_id, OLD.key, OLD.year) THEN
    RAISE EXCEPTION 'Bộ đếm số chứng từ chỉ tăng' USING ERRCODE = 'VV001';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER doc_sequence_guard BEFORE UPDATE OR DELETE ON doc_sequence FOR EACH ROW EXECUTE FUNCTION guard_doc_sequence();

-- ───────────────────────── RLS cho bảng mới ─────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['fiscal_year', 'fiscal_period'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
  END LOOP;
END $$;

-- ───────────────────────── Quyền của erp_app: thu hồi DELETE, UPDATE chỉ theo cột ─────────────────────────
REVOKE DELETE, UPDATE ON sales_order, sales_order_line, invoice, invoice_line, doc_sequence, doc_sequence_setting FROM erp_app;
REVOKE UPDATE, DELETE ON delivery, delivery_line, receipt, audit_log, event_outbox, processed_event FROM erp_app;
REVOKE DELETE ON app_user, user_access, partner, product, invoice_queue FROM erp_app;

GRANT UPDATE (status, number, owner_id, delivery_date, note, partner_id, order_date, currency, fx_rate, net, vat, total, version, updated_at, updated_by)
  ON sales_order TO erp_app;
GRANT UPDATE (delivered_qty, line_no, product_id, name, unit, qty, unit_price, discount_pct, vat_code, vat_rate, net, vat, total)
  ON sales_order_line TO erp_app;
GRANT UPDATE (status, number, issue_date, due_date, partner_id, payment_term_days, currency, fx_rate, net, vat, total,
              paid_amount, einvoice_ref, void_reason, version, updated_at, updated_by)
  ON invoice TO erp_app;
GRANT UPDATE (line_no, product_id, name, unit, qty, unit_price, discount_pct, vat_code, vat_rate, net, vat, total) ON invoice_line TO erp_app;
GRANT UPDATE (next_value) ON doc_sequence TO erp_app;
GRANT UPDATE (prefix, pad) ON doc_sequence_setting TO erp_app;

GRANT SELECT ON doc_status_transition TO erp_app;
GRANT SELECT, INSERT ON fiscal_year TO erp_app;
GRANT SELECT, INSERT ON fiscal_period TO erp_app;
GRANT UPDATE (status, closed_at, closed_by, reopen_reason, version) ON fiscal_period TO erp_app;
GRANT EXECUTE ON FUNCTION create_fiscal_year(uuid, text, date, int, uuid) TO erp_app;

-- Chỉ đọc: mọi bảng nghiệp vụ (vẫn chịu RLS), không đọc cài đặt hệ thống
GRANT SELECT ON ALL TABLES IN SCHEMA public TO erp_readonly;
REVOKE ALL ON system_setting FROM erp_readonly;
