-- 0011 import-bank: nhập dữ liệu (Q25), ngân hàng và đối soát (Q26), lưu trữ (Q29), phân vùng bảng lớn (Q30).
--   1. import_batch / import_row / import_row_map: tải tệp → kiểm tra từng dòng → chạy thử → ghi; chạy lại theo mã ngoài không trùng.
--      Chứng từ lịch sử (hoá đơn, phiếu thu, bút toán số dư) đi qua hàm import_* riêng: cờ imported, chỉ nằm trong kỳ đã khoá,
--      không sinh bút toán tự động. erp_app không ghi được cột imported (chỉ hàm import ghi).
--   2. bank_account, bank_statement(_line), reconciliation: số dư đầu + phát sinh = số dư cuối; giao dịch không trùng theo mã ngân hàng;
--      đối soát chỉ thêm, gỡ bằng dòng đảo; tổng đối soát không vượt số tiền dòng sao kê và số tiền phiếu thu.
--   3. retention_policy + cột retention_class; audit_log và event_outbox phân vùng theo tháng, hàm tạo phân vùng trước.

-- ───────────────────────── Kỳ đã khoá cho chứng từ lịch sử ─────────────────────────
CREATE FUNCTION assert_period_closed(p_tenant uuid, p_date date, p_what text) RETURNS void LANGUAGE plpgsql STABLE AS $$
DECLARE st text;
BEGIN
  SELECT status INTO st FROM fiscal_period WHERE tenant_id = p_tenant AND p_date BETWEEN start_date AND end_date;
  IF st IS DISTINCT FROM 'closed' THEN
    RAISE EXCEPTION '% lịch sử ngày % phải nằm trong kỳ đã khoá (khai năm tài chính cũ và khoá kỳ trước khi nhập)', p_what, p_date USING ERRCODE = 'VV021';
  END IF;
END $$;

-- ───────────────────────── Lô nhập (Q25 = C) ─────────────────────────
CREATE TABLE import_batch (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  source text NOT NULL CHECK (source IN ('misa', 'fast', 'kiotviet', 'excel', 'bank', 'other')),
  kind text NOT NULL CHECK (kind IN ('partner', 'product', 'invoice', 'receipt', 'journal', 'bank_statement')),
  file_name text NOT NULL,
  file_sha256 text NOT NULL CHECK (file_sha256 ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'uploaded' CHECK (status IN ('uploaded', 'validated', 'committed', 'failed', 'cancelled')),
  counts jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  committed_at timestamptz,
  version int NOT NULL DEFAULT 1,
  PRIMARY KEY (tenant_id, id),
  CHECK ((status = 'committed') = (committed_at IS NOT NULL))
);
-- một tệp chỉ ghi một lần cho mỗi loại
CREATE UNIQUE INDEX import_batch_file ON import_batch (tenant_id, kind, file_sha256) WHERE status = 'committed';
INSERT INTO doc_status_transition (doc, from_status, to_status) VALUES
  ('import_batch', 'uploaded', 'validated'), ('import_batch', 'uploaded', 'failed'), ('import_batch', 'validated', 'validated'),
  ('import_batch', 'validated', 'committed'), ('import_batch', 'validated', 'failed'), ('import_batch', 'uploaded', 'cancelled'), ('import_batch', 'validated', 'cancelled');

CREATE TABLE import_row (
  tenant_id uuid NOT NULL,
  batch_id uuid NOT NULL,
  row_no int NOT NULL CHECK (row_no >= 1),
  source_key text NOT NULL,
  data jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ok', 'error', 'skipped', 'imported')),
  errors jsonb,
  target_id uuid,
  PRIMARY KEY (tenant_id, batch_id, row_no),
  UNIQUE (tenant_id, batch_id, source_key),
  FOREIGN KEY (tenant_id, batch_id) REFERENCES import_batch(tenant_id, id)
);

-- mã nguồn → bản ghi đích: nhập lại không tạo trùng (cùng mã ngoài, cùng bảng đích)
CREATE TABLE import_row_map (
  tenant_id uuid NOT NULL,
  batch_id uuid NOT NULL,
  source_key text NOT NULL,
  target_table text NOT NULL CHECK (target_table IN ('partner', 'product', 'invoice', 'receipt', 'journal_entry', 'bank_statement')),
  target_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, target_table, source_key),
  FOREIGN KEY (tenant_id, batch_id) REFERENCES import_batch(tenant_id, id)
);
CREATE TRIGGER import_row_map_append_only BEFORE UPDATE OR DELETE ON import_row_map FOR EACH ROW EXECUTE FUNCTION guard_append_only();

CREATE FUNCTION guard_import_batch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Lô nhập không xoá' USING ERRCODE = 'VV005'; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'uploaded' OR NEW.version <> 1 THEN RAISE EXCEPTION 'Lô mới phải ở trạng thái đã tải lên' USING ERRCODE = 'VV001'; END IF;
    RETURN NEW;
  END IF;
  IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Mỗi lần sửa phải tăng version đúng 1' USING ERRCODE = 'VV006'; END IF;
  IF (NEW.tenant_id, NEW.id, NEW.source, NEW.kind, NEW.file_name, NEW.file_sha256, NEW.created_at, NEW.created_by)
     IS DISTINCT FROM (OLD.tenant_id, OLD.id, OLD.source, OLD.kind, OLD.file_name, OLD.file_sha256, OLD.created_at, OLD.created_by) THEN
    RAISE EXCEPTION 'Không đổi tệp nguồn của lô nhập' USING ERRCODE = 'VV001';
  END IF;
  PERFORM assert_transition('import_batch', OLD.status, NEW.status);
  RETURN NEW;
END $$;
CREATE TRIGGER import_batch_guard BEFORE INSERT OR UPDATE OR DELETE ON import_batch FOR EACH ROW EXECUTE FUNCTION guard_import_batch();

/** Dòng của lô chỉ sửa khi lô chưa ghi */
CREATE FUNCTION guard_import_row() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT status FROM import_batch WHERE tenant_id = coalesce(NEW.tenant_id, OLD.tenant_id) AND id = coalesce(NEW.batch_id, OLD.batch_id)) IN ('committed', 'cancelled') THEN
    RAISE EXCEPTION 'Lô đã ghi hoặc đã huỷ: dòng không sửa được' USING ERRCODE = 'VV001';
  END IF;
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Dòng nhập không xoá (đánh dấu skipped)' USING ERRCODE = 'VV005'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER import_row_guard BEFORE INSERT OR UPDATE OR DELETE ON import_row FOR EACH ROW EXECUTE FUNCTION guard_import_row();

-- ───────────────────────── Chứng từ lịch sử: cờ imported ─────────────────────────
ALTER TABLE invoice ADD COLUMN imported boolean NOT NULL DEFAULT false, ADD COLUMN import_batch_id uuid,
  ADD CONSTRAINT invoice_import_batch_fk FOREIGN KEY (tenant_id, import_batch_id) REFERENCES import_batch(tenant_id, id),
  ADD CONSTRAINT invoice_imported_batch CHECK (imported = (import_batch_id IS NOT NULL));
ALTER TABLE receipt ADD COLUMN imported boolean NOT NULL DEFAULT false, ADD COLUMN import_batch_id uuid,
  ADD CONSTRAINT receipt_import_batch_fk FOREIGN KEY (tenant_id, import_batch_id) REFERENCES import_batch(tenant_id, id),
  ADD CONSTRAINT receipt_imported_batch CHECK (imported = (import_batch_id IS NOT NULL));
ALTER TABLE journal_entry ADD COLUMN import_batch_id uuid,
  ADD CONSTRAINT journal_entry_import_batch_fk FOREIGN KEY (tenant_id, import_batch_id) REFERENCES import_batch(tenant_id, id),
  ADD CONSTRAINT journal_entry_imported_batch CHECK (imported = (import_batch_id IS NOT NULL));

-- erp_app chỉ INSERT theo cột, trừ imported/import_batch_id: chứng từ lịch sử chỉ vào được qua hàm import_* (SECURITY DEFINER)
DO $$
DECLARE t text; cols text;
BEGIN
  FOREACH t IN ARRAY ARRAY['invoice', 'receipt'] LOOP
    EXECUTE format('REVOKE INSERT ON %I FROM erp_app', t);
    SELECT string_agg(quote_ident(column_name), ', ') INTO cols FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = t AND column_name NOT IN ('imported', 'import_batch_id');
    EXECUTE format('GRANT INSERT (%s) ON %I TO erp_app', cols, t);
  END LOOP;
END $$;

/** Hoá đơn (thay bản 0005): như cũ; hoá đơn lịch sử phát hành vào kỳ đã khoá thay vì kỳ mở */
CREATE OR REPLACE FUNCTION guard_invoice() RETURNS trigger LANGUAGE plpgsql AS $$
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
  IF NEW.version <> OLD.version + 1 THEN
    RAISE EXCEPTION 'Mỗi lần sửa hoá đơn phải tăng version đúng 1 (khoá lạc quan)' USING ERRCODE = 'VV006';
  END IF;
  IF (NEW.tenant_id, NEW.id, NEW.order_id, NEW.kind, NEW.original_invoice_id, NEW.created_at, NEW.created_by, NEW.imported, NEW.import_batch_id)
     IS DISTINCT FROM (OLD.tenant_id, OLD.id, OLD.order_id, OLD.kind, OLD.original_invoice_id, OLD.created_at, OLD.created_by, OLD.imported, OLD.import_batch_id) THEN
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
  ELSIF NEW.paid_amount <> 0 OR (NEW.einvoice_ref IS NOT NULL AND NOT NEW.imported) THEN
    RAISE EXCEPTION 'Hoá đơn nháp chưa thu tiền và chưa gửi CQT' USING ERRCODE = 'VV001';
  END IF;
  IF NEW.status = 'issued' AND OLD.status = 'draft' THEN
    IF NEW.imported THEN PERFORM assert_period_closed(NEW.tenant_id, NEW.issue_date, 'Hoá đơn');
    ELSE PERFORM assert_period_open(NEW.tenant_id, NEW.issue_date, 'Hoá đơn');
    END IF;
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

/** Phiếu thu (thay bản 0007): như cũ; phiếu thu lịch sử nằm trong kỳ đã khoá */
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
  IF NEW.imported THEN PERFORM assert_period_closed(NEW.tenant_id, NEW.date, 'Phiếu thu');
  ELSE PERFORM assert_period_open(NEW.tenant_id, NEW.date, 'Phiếu thu');
  END IF;
  RETURN NEW;
END $$;

/** Bút toán (thay bản 0009): bút toán lịch sử chỉ trong kỳ đã khoá */
CREATE OR REPLACE FUNCTION guard_journal_entry() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE o journal_entry;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Bút toán không sửa, không xoá: lập bút toán đảo' USING ERRCODE = 'VV005'; END IF;
  IF NEW.imported THEN PERFORM assert_period_closed(NEW.tenant_id, NEW.date, 'Bút toán');
  ELSE PERFORM assert_period_open(NEW.tenant_id, NEW.date, 'Bút toán');
  END IF;
  IF NEW.reversal_of IS NOT NULL THEN
    SELECT * INTO o FROM journal_entry WHERE tenant_id = NEW.tenant_id AND id = NEW.reversal_of;
    IF o.kind = 'reversal' THEN RAISE EXCEPTION 'Không đảo một bút toán đảo' USING ERRCODE = 'VV002'; END IF;
    IF NEW.date < o.date THEN RAISE EXCEPTION 'Ngày bút toán đảo trước ngày bút toán gốc' USING ERRCODE = 'VV001'; END IF;
  END IF;
  RETURN NEW;
END $$;

/** Chứng từ lịch sử không sinh bút toán tự động (số dư nhập bằng bút toán lịch sử riêng) */
CREATE OR REPLACE FUNCTION check_doc_posted() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE dr bigint; want bigint; k text;
BEGIN
  IF NEW.imported THEN RETURN NULL; END IF;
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

/** Lô đang chạy của tenant hiện tại (hàm import_* chạy với quyền chủ CSDL nên tự kiểm tenant) */
CREATE FUNCTION import_open_batch(p_batch uuid, p_kind text) RETURNS import_batch LANGUAGE plpgsql STABLE AS $$
DECLARE b import_batch;
BEGIN
  SELECT * INTO b FROM import_batch WHERE id = p_batch AND tenant_id = current_setting('app.tenant_id', true)::uuid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lô nhập không tồn tại' USING ERRCODE = 'VV021'; END IF;
  IF b.kind <> p_kind THEN RAISE EXCEPTION 'Lô nhập % không phải loại %', b.kind, p_kind USING ERRCODE = 'VV021'; END IF;
  IF b.status <> 'validated' THEN RAISE EXCEPTION 'Lô nhập chưa kiểm tra hoặc đã ghi' USING ERRCODE = 'VV021'; END IF;
  RETURN b;
END $$;

/**
 * Hoá đơn lịch sử: { source_key, number, issue_date, due_date?, partner_id, currency?, fx_rate?, einvoice_ref?,
 *   lines: [{ name, unit?, qty, unit_price, discount_pct?, vat_code, vat_rate, net, vat, total }] }.
 * Số tiền dòng do tầng ứng dụng tính bằng logic tiền chung; CSDL kiểm tổng, thuế suất theo ngày, kỳ đã khoá. Nhập lại cùng mã: trả id cũ.
 */
CREATE FUNCTION import_invoice(p_batch uuid, p jsonb, p_user uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b import_batch; v_id uuid; l jsonb; n int := 0; s record;
BEGIN
  b := import_open_batch(p_batch, 'invoice');
  SELECT target_id INTO v_id FROM import_row_map WHERE tenant_id = b.tenant_id AND target_table = 'invoice' AND source_key = p ->> 'source_key';
  IF FOUND THEN RETURN v_id; END IF;
  SELECT coalesce(sum((x ->> 'net')::numeric), 0) AS net, coalesce(sum((x ->> 'vat')::numeric), 0) AS vat, coalesce(sum((x ->> 'total')::numeric), 0) AS total
    INTO s FROM jsonb_array_elements(p -> 'lines') x;
  INSERT INTO invoice (tenant_id, partner_id, payment_term_days, currency, fx_rate, net, vat, total, external_ref, imported, import_batch_id, created_by, updated_by)
  VALUES (b.tenant_id, (p ->> 'partner_id')::uuid, coalesce((p ->> 'payment_term_days')::int, 0), coalesce(p ->> 'currency', (SELECT currency FROM tenant WHERE id = b.tenant_id)),
          coalesce((p ->> 'fx_rate')::numeric, 1), s.net, s.vat, s.total, p ->> 'source_key', true, b.id, p_user, p_user)
  RETURNING id INTO v_id;
  FOR l IN SELECT * FROM jsonb_array_elements(p -> 'lines') LOOP
    n := n + 1;
    INSERT INTO invoice_line (tenant_id, invoice_id, line_no, name, unit, qty, unit_price, discount_pct, vat_code, vat_rate, net, vat, total)
    VALUES (b.tenant_id, v_id, n, l ->> 'name', coalesce(l ->> 'unit', ''), (l ->> 'qty')::numeric, (l ->> 'unit_price')::numeric, coalesce((l ->> 'discount_pct')::numeric, 0),
            l ->> 'vat_code', (l ->> 'vat_rate')::numeric, (l ->> 'net')::numeric, (l ->> 'vat')::numeric, (l ->> 'total')::numeric);
  END LOOP;
  UPDATE invoice SET status = 'issued', number = p ->> 'number', issue_date = (p ->> 'issue_date')::date,
         due_date = coalesce((p ->> 'due_date')::date, (p ->> 'issue_date')::date), einvoice_ref = p ->> 'einvoice_ref', version = version + 1
   WHERE tenant_id = b.tenant_id AND id = v_id;
  INSERT INTO import_row_map (tenant_id, batch_id, source_key, target_table, target_id) VALUES (b.tenant_id, b.id, p ->> 'source_key', 'invoice', v_id);
  RETURN v_id;
END $$;

/** Phiếu thu lịch sử cho hoá đơn đã nhập hoặc hoá đơn có sẵn: { source_key, number, date, invoice_source_key | invoice_id, amount, method? } */
CREATE FUNCTION import_receipt(p_batch uuid, p jsonb, p_user uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b import_batch; v_id uuid; inv invoice%ROWTYPE; amt numeric; paid numeric;
BEGIN
  b := import_open_batch(p_batch, 'receipt');
  SELECT target_id INTO v_id FROM import_row_map WHERE tenant_id = b.tenant_id AND target_table = 'receipt' AND source_key = p ->> 'source_key';
  IF FOUND THEN RETURN v_id; END IF;
  SELECT * INTO inv FROM invoice WHERE tenant_id = b.tenant_id AND id = coalesce((p ->> 'invoice_id')::uuid,
    (SELECT target_id FROM import_row_map WHERE tenant_id = b.tenant_id AND target_table = 'invoice' AND source_key = p ->> 'invoice_source_key'));
  IF NOT FOUND THEN RAISE EXCEPTION 'Phiếu thu %: không tìm thấy hoá đơn', p ->> 'source_key' USING ERRCODE = 'VV021'; END IF;
  amt := (p ->> 'amount')::numeric;
  IF amt > inv.total - inv.paid_amount - inv.credited_amount THEN RAISE EXCEPTION 'Phiếu thu %: vượt số còn phải thu', p ->> 'source_key' USING ERRCODE = 'VV021'; END IF;
  INSERT INTO receipt (tenant_id, number, invoice_id, partner_id, date, amount, net, method, currency, fx_rate, external_ref, imported, import_batch_id, created_by)
  VALUES (b.tenant_id, p ->> 'number', inv.id, inv.partner_id, (p ->> 'date')::date, amt, round(amt * inv.net / nullif(inv.total, 0), CASE WHEN inv.currency = 'VND' THEN 0 ELSE 2 END),
          coalesce(p ->> 'method', 'bank'), inv.currency, inv.fx_rate, p ->> 'source_key', true, b.id, p_user)
  RETURNING id INTO v_id;
  INSERT INTO receipt_allocation (tenant_id, receipt_id, invoice_id, amount) VALUES (b.tenant_id, v_id, inv.id, amt);
  paid := inv.paid_amount + amt;
  UPDATE invoice SET paid_amount = paid, status = CASE WHEN paid + inv.credited_amount >= inv.total THEN 'paid' ELSE 'partial' END, version = version + 1
   WHERE tenant_id = b.tenant_id AND id = inv.id;
  INSERT INTO import_row_map (tenant_id, batch_id, source_key, target_table, target_id) VALUES (b.tenant_id, b.id, p ->> 'source_key', 'receipt', v_id);
  RETURN v_id;
END $$;

/** Bút toán lịch sử (số dư đầu kỳ, sổ cái cũ): { source_key, number, date, kind: opening|manual, memo?, lines: [{ account, debit, credit, partner_id? }] } */
CREATE FUNCTION import_journal(p_batch uuid, p jsonb, p_user uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b import_batch; v_id uuid; l jsonb; n int := 0;
BEGIN
  b := import_open_batch(p_batch, 'journal');
  SELECT target_id INTO v_id FROM import_row_map WHERE tenant_id = b.tenant_id AND target_table = 'journal_entry' AND source_key = p ->> 'source_key';
  IF FOUND THEN RETURN v_id; END IF;
  INSERT INTO journal_entry (tenant_id, number, date, kind, memo, imported, import_batch_id, created_by)
  VALUES (b.tenant_id, p ->> 'number', (p ->> 'date')::date, coalesce(p ->> 'kind', 'opening'), coalesce(p ->> 'memo', ''), true, b.id, p_user)
  RETURNING id INTO v_id;
  FOR l IN SELECT * FROM jsonb_array_elements(p -> 'lines') LOOP
    n := n + 1;
    INSERT INTO journal_line (tenant_id, entry_id, line_no, account_code, debit, credit, partner_id, memo)
    VALUES (b.tenant_id, v_id, n, l ->> 'account', coalesce((l ->> 'debit')::bigint, 0), coalesce((l ->> 'credit')::bigint, 0), (l ->> 'partner_id')::uuid, coalesce(l ->> 'memo', ''));
  END LOOP;
  INSERT INTO import_row_map (tenant_id, batch_id, source_key, target_table, target_id) VALUES (b.tenant_id, b.id, p ->> 'source_key', 'journal_entry', v_id);
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION import_invoice(uuid, jsonb, uuid), import_receipt(uuid, jsonb, uuid), import_journal(uuid, jsonb, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION import_invoice(uuid, jsonb, uuid), import_receipt(uuid, jsonb, uuid), import_journal(uuid, jsonb, uuid) TO erp_app;

-- ───────────────────────── Ngân hàng (Q26) ─────────────────────────
CREATE TABLE bank_account (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  legal_entity_id uuid,
  bank_code text NOT NULL CHECK (bank_code ~ '^[A-Z0-9]{2,12}$'),   -- mã ngân hàng (VCB, TCB, BIDV…)
  bank_name text NOT NULL,
  account_no text NOT NULL CHECK (account_no ~ '^[0-9A-Za-z]{4,30}$'),
  account_name text NOT NULL,
  currency char(3) NOT NULL DEFAULT 'VND',
  gl_account_code text NOT NULL,                 -- tài khoản chi tiết của 112 theo dõi tài khoản này
  is_default boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  version int NOT NULL DEFAULT 1,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, bank_code, account_no),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entity(tenant_id, id),
  FOREIGN KEY (tenant_id, gl_account_code) REFERENCES gl_account(tenant_id, code)
);
CREATE UNIQUE INDEX bank_account_default ON bank_account (tenant_id, currency) WHERE is_default AND active;
CREATE FUNCTION guard_bank_account() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Tài khoản ngân hàng không xoá, chỉ ngừng dùng' USING ERRCODE = 'VV005'; END IF;
  IF NEW.gl_account_code NOT LIKE '112%' THEN RAISE EXCEPTION 'Tài khoản ngân hàng hạch toán vào 112 hoặc tài khoản chi tiết của 112' USING ERRCODE = 'VV018'; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Mỗi lần sửa phải tăng version đúng 1' USING ERRCODE = 'VV006'; END IF;
    IF (NEW.bank_code, NEW.account_no, NEW.currency) IS DISTINCT FROM (OLD.bank_code, OLD.account_no, OLD.currency) THEN
      RAISE EXCEPTION 'Không đổi ngân hàng, số tài khoản, tiền tệ' USING ERRCODE = 'VV001';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER bank_account_guard BEFORE INSERT OR UPDATE OR DELETE ON bank_account FOR EACH ROW EXECUTE FUNCTION guard_bank_account();

CREATE TABLE bank_statement (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  bank_account_id uuid NOT NULL,
  period_from date NOT NULL,
  period_to date NOT NULL,
  opening_balance numeric(18,2) NOT NULL,
  closing_balance numeric(18,2) NOT NULL,
  source text NOT NULL DEFAULT 'file' CHECK (source IN ('file', 'api', 'manual')),
  file_sha256 text CHECK (file_sha256 ~ '^[0-9a-f]{64}$'),
  import_batch_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, bank_account_id, file_sha256),
  FOREIGN KEY (tenant_id, bank_account_id) REFERENCES bank_account(tenant_id, id),
  FOREIGN KEY (tenant_id, import_batch_id) REFERENCES import_batch(tenant_id, id),
  CHECK (period_to >= period_from),
  CHECK (source <> 'file' OR file_sha256 IS NOT NULL)
);
CREATE TRIGGER bank_statement_append_only BEFORE UPDATE OR DELETE ON bank_statement FOR EACH ROW EXECUTE FUNCTION guard_append_only();

CREATE TABLE bank_statement_line (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  statement_id uuid NOT NULL,
  bank_account_id uuid NOT NULL,                 -- lấy từ sao kê, để chặn trùng giao dịch giữa các sao kê
  line_no int NOT NULL CHECK (line_no >= 1),
  txn_date date NOT NULL,
  amount numeric(18,2) NOT NULL CHECK (amount <> 0),   -- dương: tiền vào; âm: tiền ra
  description text NOT NULL DEFAULT '',
  bank_ref text,
  counterparty_name text,
  counterparty_account text,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, statement_id, line_no),
  FOREIGN KEY (tenant_id, statement_id) REFERENCES bank_statement(tenant_id, id),
  FOREIGN KEY (tenant_id, bank_account_id) REFERENCES bank_account(tenant_id, id)
);
CREATE UNIQUE INDEX bank_statement_line_ref ON bank_statement_line (tenant_id, bank_account_id, bank_ref) WHERE bank_ref IS NOT NULL;
CREATE INDEX bank_statement_line_date ON bank_statement_line (tenant_id, bank_account_id, txn_date);

CREATE FUNCTION guard_bank_statement_line() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s bank_statement;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Dòng sao kê không sửa, không xoá' USING ERRCODE = 'VV005'; END IF;
  SELECT * INTO s FROM bank_statement WHERE tenant_id = NEW.tenant_id AND id = NEW.statement_id;
  IF s.created_at <> now() THEN RAISE EXCEPTION 'Chỉ thêm dòng cho sao kê trong cùng giao dịch tạo nó' USING ERRCODE = 'VV001'; END IF;
  IF NEW.txn_date NOT BETWEEN s.period_from AND s.period_to THEN RAISE EXCEPTION 'Ngày giao dịch % ngoài kỳ sao kê', NEW.txn_date USING ERRCODE = 'VV001'; END IF;
  NEW.bank_account_id := s.bank_account_id;
  RETURN NEW;
END $$;
CREATE TRIGGER bank_statement_line_guard BEFORE INSERT OR UPDATE OR DELETE ON bank_statement_line FOR EACH ROW EXECUTE FUNCTION guard_bank_statement_line();

/** Lúc COMMIT: số dư đầu + tổng phát sinh = số dư cuối */
CREATE FUNCTION check_bank_statement() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s bank_statement; total numeric;
BEGIN
  SELECT * INTO s FROM bank_statement WHERE tenant_id = NEW.tenant_id AND id = (to_jsonb(NEW) ->> CASE WHEN TG_TABLE_NAME = 'bank_statement' THEN 'id' ELSE 'statement_id' END)::uuid;
  SELECT coalesce(sum(amount), 0) INTO total FROM bank_statement_line WHERE tenant_id = s.tenant_id AND statement_id = s.id;
  IF s.opening_balance + total <> s.closing_balance THEN
    RAISE EXCEPTION 'Sao kê: số dư đầu % + phát sinh % ≠ số dư cuối %', s.opening_balance, total, s.closing_balance USING ERRCODE = 'VV003';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER bank_statement_balanced AFTER INSERT ON bank_statement DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_bank_statement();
CREATE CONSTRAINT TRIGGER bank_statement_line_balanced AFTER INSERT ON bank_statement_line DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_bank_statement();

-- Đối soát: dòng sao kê ↔ phiếu thu (tiền vào) hoặc bút toán (phí, lãi, chi khác). Gỡ đối soát = dòng đảo số âm.
CREATE TABLE reconciliation (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  statement_line_id uuid NOT NULL,
  receipt_id uuid,
  journal_entry_id uuid,
  amount numeric(18,2) NOT NULL CHECK (amount <> 0),
  reversal_of uuid,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, statement_line_id) REFERENCES bank_statement_line(tenant_id, id),
  FOREIGN KEY (tenant_id, receipt_id) REFERENCES receipt(tenant_id, id),
  FOREIGN KEY (tenant_id, journal_entry_id) REFERENCES journal_entry(tenant_id, id),
  FOREIGN KEY (tenant_id, reversal_of) REFERENCES reconciliation(tenant_id, id),
  CHECK ((receipt_id IS NULL) <> (journal_entry_id IS NULL)),
  CHECK ((reversal_of IS NULL AND amount > 0) OR (reversal_of IS NOT NULL AND amount < 0 AND length(trim(coalesce(reason, ''))) >= 3))
);
CREATE UNIQUE INDEX reconciliation_reversed_once ON reconciliation (tenant_id, reversal_of) WHERE reversal_of IS NOT NULL;
CREATE INDEX reconciliation_line ON reconciliation (tenant_id, statement_line_id);
CREATE INDEX reconciliation_receipt ON reconciliation (tenant_id, receipt_id) WHERE receipt_id IS NOT NULL;

CREATE FUNCTION guard_reconciliation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE l bank_statement_line; r receipt; o reconciliation; acc bank_account;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Đối soát không sửa, không xoá: gỡ bằng dòng đảo' USING ERRCODE = 'VV005'; END IF;
  SELECT * INTO l FROM bank_statement_line WHERE tenant_id = NEW.tenant_id AND id = NEW.statement_line_id;
  SELECT * INTO acc FROM bank_account WHERE tenant_id = NEW.tenant_id AND id = l.bank_account_id;
  IF NEW.reversal_of IS NOT NULL THEN
    SELECT * INTO o FROM reconciliation WHERE tenant_id = NEW.tenant_id AND id = NEW.reversal_of;
    IF o.reversal_of IS NOT NULL OR (o.statement_line_id, o.receipt_id, o.journal_entry_id, -o.amount)
       IS DISTINCT FROM (NEW.statement_line_id, NEW.receipt_id, NEW.journal_entry_id, NEW.amount) THEN
      RAISE EXCEPTION 'Dòng gỡ đối soát phải đúng âm dòng gốc' USING ERRCODE = 'VV001';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.receipt_id IS NOT NULL THEN
    SELECT * INTO r FROM receipt WHERE tenant_id = NEW.tenant_id AND id = NEW.receipt_id;
    IF l.amount < 0 THEN RAISE EXCEPTION 'Dòng tiền ra không đối soát với phiếu thu' USING ERRCODE = 'VV022'; END IF;
    IF r.kind <> 'normal' OR r.method NOT IN ('bank', 'card') THEN RAISE EXCEPTION 'Chỉ đối soát phiếu thu chuyển khoản/thẻ còn hiệu lực' USING ERRCODE = 'VV022'; END IF;
    IF EXISTS (SELECT 1 FROM receipt x WHERE x.tenant_id = r.tenant_id AND x.reversal_of = r.id) THEN RAISE EXCEPTION 'Phiếu thu % đã bị đảo', r.number USING ERRCODE = 'VV022'; END IF;
    IF r.currency <> acc.currency THEN RAISE EXCEPTION 'Phiếu thu khác tiền tệ tài khoản ngân hàng' USING ERRCODE = 'VV022'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER reconciliation_guard BEFORE INSERT OR UPDATE OR DELETE ON reconciliation FOR EACH ROW EXECUTE FUNCTION guard_reconciliation();

/** Lúc COMMIT: tổng đối soát của dòng sao kê không vượt |số tiền dòng|; của phiếu thu không vượt số tiền phiếu */
CREATE FUNCTION check_reconciliation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE used numeric; cap numeric;
BEGIN
  SELECT coalesce(sum(amount), 0) INTO used FROM reconciliation WHERE tenant_id = NEW.tenant_id AND statement_line_id = NEW.statement_line_id;
  SELECT abs(amount) INTO cap FROM bank_statement_line WHERE tenant_id = NEW.tenant_id AND id = NEW.statement_line_id;
  IF used > cap THEN RAISE EXCEPTION 'Đối soát % vượt số tiền dòng sao kê %', used, cap USING ERRCODE = 'VV022'; END IF;
  IF NEW.receipt_id IS NOT NULL THEN
    SELECT coalesce(sum(amount), 0) INTO used FROM reconciliation WHERE tenant_id = NEW.tenant_id AND receipt_id = NEW.receipt_id;
    SELECT amount INTO cap FROM receipt WHERE tenant_id = NEW.tenant_id AND id = NEW.receipt_id;
    IF used > cap THEN RAISE EXCEPTION 'Đối soát % vượt số tiền phiếu thu %', used, cap USING ERRCODE = 'VV022'; END IF;
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER reconciliation_within AFTER INSERT ON reconciliation DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_reconciliation();

/** Phiếu thu không đảo được khi còn đối soát (gỡ đối soát trước) */
CREATE FUNCTION guard_reverse_reconciled() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.kind = 'reversal' AND (SELECT coalesce(sum(amount), 0) FROM reconciliation WHERE tenant_id = NEW.tenant_id AND receipt_id = NEW.reversal_of) > 0 THEN
    RAISE EXCEPTION 'Phiếu thu đã đối soát với sao kê: gỡ đối soát trước khi đảo' USING ERRCODE = 'VV022';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER b_receipt_reconciled BEFORE INSERT ON receipt FOR EACH ROW EXECUTE FUNCTION guard_reverse_reconciled();

-- ───────────────────────── Lưu trữ (Q29) ─────────────────────────
CREATE TABLE retention_policy (
  class text PRIMARY KEY,
  online_months int NOT NULL CHECK (online_months > 0),
  after text NOT NULL CHECK (after IN ('archive', 'delete', 'anonymize')),
  note text NOT NULL DEFAULT ''
);
INSERT INTO retention_policy (class, online_months, after, note) VALUES
  ('accounting', 120, 'archive', 'Chứng từ, sổ kế toán: 10 năm (Luật Kế toán)'),
  ('audit', 24, 'archive', 'Nhật ký thao tác: 24 tháng rồi nén sang lưu trữ lạnh'),
  ('message', 24, 'archive', 'Tin nhắn, liên lạc'),
  ('attendance', 24, 'archive', 'Chấm công'),
  ('ops', 1, 'delete', 'Sự kiện outbox đã phát');
ALTER TABLE invoice ADD COLUMN retention_class text NOT NULL DEFAULT 'accounting' REFERENCES retention_policy(class);
ALTER TABLE receipt ADD COLUMN retention_class text NOT NULL DEFAULT 'accounting' REFERENCES retention_policy(class);
ALTER TABLE journal_entry ADD COLUMN retention_class text NOT NULL DEFAULT 'accounting' REFERENCES retention_policy(class);
ALTER TABLE bank_statement ADD COLUMN retention_class text NOT NULL DEFAULT 'accounting' REFERENCES retention_policy(class);

-- ───────────────────────── Phân vùng theo tháng (Q30): audit_log, event_outbox ─────────────────────────
/** Tạo phân vùng tháng cho bảng phân vùng theo thời gian, từ tháng chứa p_from tới p_months tháng sau (bỏ qua tháng đã có) */
CREATE FUNCTION ensure_month_partitions(p_table text, p_from date, p_months int) RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m date := date_trunc('month', p_from)::date; i int; made int := 0; part text;
BEGIN
  IF p_table NOT IN ('audit_log', 'event_outbox') THEN RAISE EXCEPTION 'Bảng % không phân vùng theo tháng', p_table; END IF;
  FOR i IN 0 .. p_months LOOP
    part := format('%s_%s', p_table, to_char(m, 'YYYYMM'));
    IF to_regclass(part) IS NULL THEN
      EXECUTE format('CREATE TABLE %I PARTITION OF %I FOR VALUES FROM (%L) TO (%L)', part, p_table, m, (m + interval '1 month')::date);
      made := made + 1;
    END IF;
    m := (m + interval '1 month')::date;
  END LOOP;
  RETURN made;
END $$;
REVOKE ALL ON FUNCTION ensure_month_partitions(text, date, int) FROM PUBLIC;

-- audit_log: tạo lại dạng phân vùng, chép dữ liệu, giữ sequence, RLS và quyền theo cột như 0005
ALTER TABLE audit_log RENAME TO audit_log_old;
ALTER TABLE audit_log_old RENAME CONSTRAINT audit_log_pkey TO audit_log_old_pkey;
ALTER INDEX audit_log_at RENAME TO audit_log_old_at;
ALTER INDEX audit_log_target RENAME TO audit_log_old_target;
ALTER SEQUENCE audit_log_id_seq OWNED BY NONE;
CREATE TABLE audit_log (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id bigint NOT NULL DEFAULT nextval('audit_log_id_seq'),
  at timestamptz NOT NULL DEFAULT now(),
  actor uuid,
  module text NOT NULL,
  action text NOT NULL,
  target text NOT NULL,
  meta jsonb NOT NULL DEFAULT '{}',
  retention_class text NOT NULL DEFAULT 'audit' CHECK (retention_class = 'audit'),
  PRIMARY KEY (tenant_id, id, at)
) PARTITION BY RANGE (at);
ALTER SEQUENCE audit_log_id_seq OWNED BY audit_log.id;
CREATE INDEX audit_log_at ON audit_log (tenant_id, at DESC);
CREATE INDEX audit_log_target ON audit_log (tenant_id, target);
CREATE TABLE audit_log_default PARTITION OF audit_log DEFAULT;
SELECT ensure_month_partitions('audit_log', least(coalesce((SELECT min(at) FROM audit_log_old), now()), now())::date,
  (extract(year FROM age(now(), least(coalesce((SELECT min(at) FROM audit_log_old), now()), now()))) * 12
   + extract(month FROM age(now(), least(coalesce((SELECT min(at) FROM audit_log_old), now()), now()))))::int + 3);
INSERT INTO audit_log (tenant_id, id, at, actor, module, action, target, meta) SELECT tenant_id, id, at, actor, module, action, target, meta FROM audit_log_old;
DROP TABLE audit_log_old;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON audit_log USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);
GRANT SELECT, INSERT (tenant_id, id, at, actor, module, action, target, meta) ON audit_log TO erp_app;
GRANT SELECT ON audit_log TO erp_readonly;

-- event_outbox: như trên; processed_event bỏ khoá ngoại tới id (khoá của bảng phân vùng phải gồm cột phân vùng)
ALTER TABLE processed_event DROP CONSTRAINT processed_event_event_id_fkey;
ALTER TABLE event_outbox RENAME TO event_outbox_old;
ALTER TABLE event_outbox_old RENAME CONSTRAINT event_outbox_pkey TO event_outbox_old_pkey;
ALTER INDEX event_outbox_pending RENAME TO event_outbox_old_pending;
ALTER SEQUENCE event_outbox_id_seq OWNED BY NONE;
CREATE TABLE event_outbox (
  id bigint NOT NULL DEFAULT nextval('event_outbox_id_seq'),
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  type text NOT NULL,
  payload jsonb NOT NULL,
  actor uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  attempts int NOT NULL DEFAULT 0 CHECK (attempts >= 0),   -- Report P1: thử lại có giới hạn, hàng chết để xem
  last_error text,
  dead_at timestamptz,
  retention_class text NOT NULL DEFAULT 'ops' CHECK (retention_class = 'ops'),
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);
ALTER SEQUENCE event_outbox_id_seq OWNED BY event_outbox.id;
CREATE INDEX event_outbox_pending ON event_outbox (id) WHERE published_at IS NULL AND dead_at IS NULL;
CREATE TABLE event_outbox_default PARTITION OF event_outbox DEFAULT;
SELECT ensure_month_partitions('event_outbox', least(coalesce((SELECT min(created_at) FROM event_outbox_old), now()), now())::date,
  (extract(year FROM age(now(), least(coalesce((SELECT min(created_at) FROM event_outbox_old), now()), now()))) * 12
   + extract(month FROM age(now(), least(coalesce((SELECT min(created_at) FROM event_outbox_old), now()), now()))))::int + 3);
INSERT INTO event_outbox (id, tenant_id, type, payload, actor, created_at, published_at) SELECT id, tenant_id, type, payload, actor, created_at, published_at FROM event_outbox_old;
DROP TABLE event_outbox_old;
ALTER TABLE event_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_outbox FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON event_outbox USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);
CREATE POLICY relay_all_tenants ON event_outbox TO erp_relay USING (true) WITH CHECK (true);
GRANT SELECT, INSERT (id, tenant_id, type, payload, actor, created_at, published_at) ON event_outbox TO erp_app;
GRANT SELECT, UPDATE (published_at, attempts, last_error, dead_at) ON event_outbox TO erp_relay;
GRANT SELECT ON event_outbox TO erp_readonly;

/** Dọn sự kiện đã phát quá hạn lưu (retention 'ops'); trả về số dòng xoá */
CREATE FUNCTION purge_published_events(p_before timestamptz) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n bigint;
BEGIN
  DELETE FROM processed_event p USING event_outbox e WHERE e.id = p.event_id AND e.published_at < p_before;
  DELETE FROM event_outbox WHERE published_at < p_before;
  GET DIAGNOSTICS n = ROW_COUNT;
  DELETE FROM idempotency WHERE expires_at < now();
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION purge_published_events(timestamptz) FROM PUBLIC;
-- việc bảo trì hằng ngày của server chạy với vai trò relay (server/src/platform/maintenance.ts)
GRANT EXECUTE ON FUNCTION purge_published_events(timestamptz), ensure_month_partitions(text, date, int) TO erp_relay;

-- ───────────────────────── Report P1: processed_event theo tenant, idempotency chặt hơn, audit tự động ─────────────────────────
ALTER TABLE processed_event ADD COLUMN tenant_id uuid REFERENCES tenant(id);
UPDATE processed_event p SET tenant_id = e.tenant_id FROM event_outbox e WHERE e.id = p.event_id;
DELETE FROM processed_event WHERE tenant_id IS NULL;   -- sự kiện gốc đã mất: dấu "đã xử lý" vô nghĩa
ALTER TABLE processed_event ALTER tenant_id SET NOT NULL;
ALTER TABLE processed_event ENABLE ROW LEVEL SECURITY;
ALTER TABLE processed_event FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON processed_event USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);

-- Idempotency-Key: gắn người gửi và băm nội dung (cùng khoá, khác nội dung = lỗi client), hết hạn sau 24 giờ
ALTER TABLE idempotency ADD COLUMN user_id uuid, ADD COLUMN request_hash text CHECK (request_hash ~ '^[0-9a-f]{64}$'),
  ADD COLUMN expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours';
CREATE INDEX idempotency_expires ON idempotency (expires_at);

/** Nhật ký thay đổi tự động cho bảng chứng từ/cấu hình (Report P1): ghi cột đổi [trước, sau], không phụ thuộc code nhớ ghi */
CREATE FUNCTION audit_row_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE o jsonb := to_jsonb(OLD); n jsonb := to_jsonb(NEW); k text; diff jsonb := '{}';
BEGIN
  FOR k IN SELECT jsonb_object_keys(n) LOOP
    IF k NOT IN ('version', 'updated_at', 'updated_by') AND (o -> k) IS DISTINCT FROM (n -> k) THEN
      diff := diff || jsonb_build_object(k, jsonb_build_array(o -> k, n -> k));
    END IF;
  END LOOP;
  IF diff <> '{}' THEN
    INSERT INTO audit_log (tenant_id, actor, module, action, target, meta)
    VALUES (NEW.tenant_id, nullif(current_setting('app.user_id', true), '')::uuid, 'db', TG_TABLE_NAME || '.changed', coalesce(n ->> 'number', n ->> 'code', n ->> 'id', TG_TABLE_NAME), jsonb_build_object('id', n ->> 'id', 'diff', diff));
  END IF;
  RETURN NULL;
END $$;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['invoice', 'sales_order', 'fiscal_period', 'business_settings', 'einvoice_config', 'bank_account', 'gl_account'] LOOP
    EXECUTE format('CREATE TRIGGER zz_audit_change AFTER UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION audit_row_change()', t);
  END LOOP;
END $$;

-- ───────────────────────── RLS, quyền ─────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['import_batch', 'import_row', 'import_row_map', 'bank_account', 'bank_statement', 'bank_statement_line', 'reconciliation'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
  END LOOP;
END $$;
GRANT SELECT ON retention_policy TO erp_app, erp_readonly;
GRANT SELECT, INSERT ON import_batch, import_row, import_row_map, bank_account, bank_statement, bank_statement_line, reconciliation TO erp_app;
GRANT UPDATE (status, counts, committed_at, version) ON import_batch TO erp_app;
GRANT UPDATE (status, errors, target_id) ON import_row TO erp_app;
GRANT UPDATE (bank_name, account_name, gl_account_code, is_default, active, version) ON bank_account TO erp_app;
GRANT SELECT ON import_batch, import_row, import_row_map, bank_account, bank_statement, bank_statement_line, reconciliation TO erp_readonly;
