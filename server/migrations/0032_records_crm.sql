-- 0032: khung bản ghi dùng chung cho CRM, Nhân sự, Dự án, Tài liệu (mobile) + CRM.
-- Mỗi bảng: khoá (tenant_id, id text) (client có thể tự đặt id để đồng bộ offline), version, archived_at thay cho xoá,
-- cột có kiểu cho phần lọc/báo cáo, data jsonb giữ phần còn lại của bản ghi như frontend đang dùng.

CREATE TABLE record_transition (
  tbl text NOT NULL,
  from_status text NOT NULL,
  to_status text NOT NULL,
  PRIMARY KEY (tbl, from_status, to_status)
);

GRANT SELECT ON record_transition TO erp_app, erp_readonly;

CREATE FUNCTION record_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE o text; n text;
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Bản ghi % không xoá, chỉ lưu trữ', TG_TABLE_NAME USING ERRCODE = 'VV005'; END IF;
  IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Mỗi lần sửa % phải tăng version đúng 1', TG_TABLE_NAME USING ERRCODE = 'VV006'; END IF;
  IF (NEW.tenant_id, NEW.id, NEW.created_at) IS DISTINCT FROM (OLD.tenant_id, OLD.id, OLD.created_at) THEN
    RAISE EXCEPTION 'Không đổi khoá hoặc ngày tạo của %', TG_TABLE_NAME USING ERRCODE = 'VV001';
  END IF;
  o := to_jsonb(OLD)->>'status'; n := to_jsonb(NEW)->>'status';
  IF o IS DISTINCT FROM n AND EXISTS (SELECT 1 FROM record_transition WHERE tbl = TG_TABLE_NAME)
     AND NOT EXISTS (SELECT 1 FROM record_transition WHERE tbl = TG_TABLE_NAME AND from_status = o AND to_status = n) THEN
    RAISE EXCEPTION '% không chuyển từ % sang %', TG_TABLE_NAME, o, n USING ERRCODE = 'VV002';
  END IF;
  RETURN NEW;
END $$;

/** Tạo bảng bản ghi chuẩn: cột chung + cột riêng p_cols; RLS theo tenant, quyền INSERT và UPDATE (cột chung + p_update_cols) */
CREATE FUNCTION create_record_table(p_name text, p_cols text, p_update_cols text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE format($f$CREATE TABLE %I (
    tenant_id uuid NOT NULL REFERENCES tenant(id),
    id text NOT NULL DEFAULT gen_random_uuid()::text CHECK (length(id) BETWEEN 1 AND 80),
    %s,
    data jsonb NOT NULL DEFAULT '{}'::jsonb,
    archived_at timestamptz,
    version int NOT NULL DEFAULT 1,
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by uuid,
    updated_at timestamptz NOT NULL DEFAULT now(),
    updated_by uuid,
    PRIMARY KEY (tenant_id, id)
  )$f$, p_name, p_cols);
  EXECUTE format('CREATE INDEX %I ON %I (tenant_id, updated_at)', p_name || '_upd', p_name);
  EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION record_guard()', p_name || '_guard', p_name);
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', p_name);
  EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', p_name);
  EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, p_name);
  EXECUTE format('GRANT SELECT ON %I TO erp_app, erp_readonly', p_name);
  EXECUTE format('GRANT INSERT ON %I TO erp_app', p_name);
  EXECUTE format('GRANT UPDATE (%s, data, archived_at, version, updated_at, updated_by) ON %I TO erp_app', p_update_cols, p_name);
END $$;

/** Bộ đếm số chứng từ cho tenant chưa có cài đặt (tenant tạo sau khi migration chạy) */
CREATE FUNCTION ensure_sequence(p_tenant uuid, p_key text, p_prefix text, p_pad int) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO doc_sequence_setting (tenant_id, key, prefix, pad) VALUES (p_tenant, p_key, p_prefix, p_pad) ON CONFLICT DO NOTHING
$$;
REVOKE ALL ON FUNCTION ensure_sequence(uuid, text, text, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ensure_sequence(uuid, text, text, int) TO erp_app;

-- ───────── CRM ─────────
SELECT create_record_table('crm_contact',
  $c$name text NOT NULL CHECK (length(btrim(name)) >= 1), company text, email text, phone text,
     status text NOT NULL DEFAULT 'lead' CHECK (status IN ('lead', 'prospect', 'customer')),
     source text, owner text, last_contact date$c$,
  'name, company, email, phone, status, source, owner, last_contact');
SELECT create_record_table('crm_deal',
  $c$name text NOT NULL CHECK (length(btrim(name)) >= 1), company text, contact_id text, owner text,
     value numeric(18, 2) NOT NULL DEFAULT 0 CHECK (value >= 0),
     stage text NOT NULL DEFAULT 'lead' CHECK (stage IN ('lead', 'qualified', 'proposal', 'negotiation', 'won', 'lost')),
     close_date date$c$,
  'name, company, contact_id, owner, value, stage, close_date');
SELECT create_record_table('crm_quote',
  $c$number text NOT NULL, deal_id text, company text, contact_id text, currency text NOT NULL DEFAULT 'VND',
     status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'approved', 'sent', 'accepted', 'declined', 'expired')),
     net numeric(18, 2) NOT NULL DEFAULT 0, vat numeric(18, 2) NOT NULL DEFAULT 0, total numeric(18, 2) NOT NULL DEFAULT 0,
     valid_until date, UNIQUE (tenant_id, number)$c$,
  'deal_id, company, contact_id, currency, status, net, vat, total, valid_until');
SELECT create_record_table('crm_task',
  $c$title text NOT NULL CHECK (length(btrim(title)) >= 1), kind text NOT NULL DEFAULT 'task',
     due date, done boolean NOT NULL DEFAULT false, owner text, contact_id text, deal_id text,
     priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low'))$c$,
  'title, kind, due, done, owner, contact_id, deal_id, priority');
CREATE INDEX crm_deal_stage ON crm_deal (tenant_id, stage) WHERE archived_at IS NULL;
CREATE INDEX crm_task_due ON crm_task (tenant_id, due) WHERE archived_at IS NULL AND NOT done;
INSERT INTO record_transition (tbl, from_status, to_status) VALUES
  ('crm_quote', 'draft', 'pending'), ('crm_quote', 'draft', 'sent'), ('crm_quote', 'pending', 'approved'), ('crm_quote', 'pending', 'draft'),
  ('crm_quote', 'approved', 'sent'), ('crm_quote', 'approved', 'draft'), ('crm_quote', 'sent', 'accepted'), ('crm_quote', 'sent', 'declined'),
  ('crm_quote', 'sent', 'expired'), ('crm_quote', 'sent', 'draft'), ('crm_quote', 'declined', 'draft'), ('crm_quote', 'expired', 'draft');
INSERT INTO doc_sequence_setting (tenant_id, key, prefix, pad) SELECT t.id, 'crm_quote', 'BG-{YYYY}-', 4 FROM tenant t ON CONFLICT DO NOTHING;
