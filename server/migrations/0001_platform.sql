-- Nền tảng tối thiểu cho lát cắt Bán hàng → Hoá đơn → Thu tiền (DB Plan v2, mục 2.1–2.4).
-- Mọi bảng nghiệp vụ có tenant_id và Row Level Security; ứng dụng chạy giao dịch dưới vai trò erp_app.

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_app') THEN CREATE ROLE erp_app NOLOGIN; END IF;
END $$;

CREATE TABLE tenant (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  currency char(3) NOT NULL DEFAULT 'VND',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app_user (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  code text NOT NULL,
  name text NOT NULL,
  email text,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, code)
);

-- Vai trò theo module: viewer < member < manager < admin
CREATE TABLE user_access (
  tenant_id uuid NOT NULL,
  user_id uuid NOT NULL,
  module text NOT NULL,
  role text NOT NULL CHECK (role IN ('viewer', 'member', 'manager', 'admin')),
  PRIMARY KEY (tenant_id, user_id, module),
  FOREIGN KEY (tenant_id, user_id) REFERENCES app_user(tenant_id, id)
);

CREATE TABLE partner (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  code text NOT NULL,
  name text NOT NULL,
  tax_code text CHECK (tax_code IS NULL OR tax_code ~ '^(\d{10}(-\d{3})?|\d{12})$'),
  address jsonb NOT NULL DEFAULT '{}',
  email text,
  roles text[] NOT NULL DEFAULT '{customer}',
  payment_term_days int NOT NULL DEFAULT 30 CHECK (payment_term_days BETWEEN 0 AND 365),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, code)
);

CREATE TABLE product (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  code text NOT NULL,
  name text NOT NULL,
  unit text NOT NULL DEFAULT '',
  unit_price numeric(18,2) NOT NULL DEFAULT 0,
  vat_code text NOT NULL DEFAULT '10' CHECK (vat_code IN ('exempt', '0', '5', '8', '10')),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, code)
);

-- Số chứng từ: cấu hình theo khoá, bộ đếm theo năm (mục 2.3). Không dùng SEQUENCE để giao dịch lỗi không làm lỗ số.
CREATE TABLE doc_sequence_setting (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  key text NOT NULL,
  prefix text NOT NULL,           -- '{YYYY}' được thay bằng năm, ví dụ 'HD-{YYYY}-'
  pad int NOT NULL DEFAULT 4 CHECK (pad BETWEEN 1 AND 8),
  PRIMARY KEY (tenant_id, key)
);
CREATE TABLE doc_sequence (
  tenant_id uuid NOT NULL,
  key text NOT NULL,
  year int NOT NULL,
  next_value int NOT NULL DEFAULT 1,
  PRIMARY KEY (tenant_id, key, year),
  FOREIGN KEY (tenant_id, key) REFERENCES doc_sequence_setting(tenant_id, key)
);

-- Lấy số kế tiếp trong cùng giao dịch với chứng từ: dòng bị khoá đến khi giao dịch xong nên không bao giờ trùng số
CREATE FUNCTION next_doc_number(p_tenant uuid, p_key text, p_year int) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  n int;
  s doc_sequence_setting%ROWTYPE;
BEGIN
  SELECT * INTO s FROM doc_sequence_setting WHERE tenant_id = p_tenant AND key = p_key;
  IF NOT FOUND THEN RAISE EXCEPTION 'no numbering for %', p_key USING ERRCODE = 'P0002'; END IF;
  INSERT INTO doc_sequence (tenant_id, key, year) VALUES (p_tenant, p_key, p_year) ON CONFLICT DO NOTHING;
  UPDATE doc_sequence SET next_value = next_value + 1 WHERE tenant_id = p_tenant AND key = p_key AND year = p_year RETURNING next_value - 1 INTO n;
  RETURN replace(s.prefix, '{YYYY}', p_year::text) || lpad(n::text, s.pad, '0');
END $$;

-- Outbox: ghi cùng giao dịch với chứng từ; relay đọc bằng FOR UPDATE SKIP LOCKED
CREATE TABLE event_outbox (
  id bigserial PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  type text NOT NULL,
  payload jsonb NOT NULL,
  actor uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);
CREATE INDEX event_outbox_pending ON event_outbox (id) WHERE published_at IS NULL;

-- Consumer ghi lại sự kiện đã xử lý trong cùng giao dịch với việc nó làm (chống xử lý hai lần)
CREATE TABLE processed_event (
  consumer text NOT NULL,
  event_id bigint NOT NULL REFERENCES event_outbox(id),
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (consumer, event_id)
);

-- Idempotency-Key: bấm hai lần không tạo hai chứng từ
CREATE TABLE idempotency (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  key text NOT NULL,
  route text NOT NULL,
  status int NOT NULL,
  response jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, key)
);

CREATE TABLE audit_log (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id bigserial,
  at timestamptz NOT NULL DEFAULT now(),
  actor uuid,
  module text NOT NULL,
  action text NOT NULL,
  target text NOT NULL,
  meta jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (tenant_id, id)
);

-- RLS: mỗi bảng có tenant_id chỉ thấy dòng của tenant đặt trong app.tenant_id
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['app_user', 'user_access', 'partner', 'product', 'doc_sequence_setting', 'doc_sequence', 'event_outbox', 'idempotency', 'audit_log'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
  END LOOP;
END $$;
-- Bảng tenant: chỉ thấy tenant của mình
ALTER TABLE tenant ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_self ON tenant USING (id = current_setting('app.tenant_id', true)::uuid);

GRANT USAGE ON SCHEMA public TO erp_app;
GRANT SELECT ON tenant TO erp_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON app_user, user_access, partner, product, doc_sequence_setting, doc_sequence, idempotency TO erp_app;
GRANT SELECT, INSERT ON event_outbox, audit_log, processed_event TO erp_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO erp_app;
GRANT EXECUTE ON FUNCTION next_doc_number(uuid, text, int) TO erp_app;
