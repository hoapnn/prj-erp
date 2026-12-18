-- 0029: phiếu hỗ trợ (service ticket). Gắn khách và (tuỳ chọn) hợp đồng; SLA theo mức ưu tiên; mở → đang xử lý → đã xử lý → đóng (mở lại được khi chưa đóng).
CREATE TABLE service_ticket (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  number text NOT NULL,
  partner_id uuid NOT NULL,
  contract_id uuid,
  title text NOT NULL CHECK (length(btrim(title)) >= 3),
  description text NOT NULL DEFAULT '',
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('urgent', 'high', 'normal', 'low')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  assignee_id uuid,
  inbox_ref text,
  opened_at timestamptz NOT NULL DEFAULT now(),
  due_at timestamptz NOT NULL,
  first_response_at timestamptz,
  resolved_at timestamptz,
  closed_at timestamptz,
  resolution text,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, number),
  FOREIGN KEY (tenant_id, partner_id) REFERENCES partner(tenant_id, id),
  FOREIGN KEY (tenant_id, contract_id) REFERENCES sales_contract(tenant_id, id),
  FOREIGN KEY (tenant_id, assignee_id) REFERENCES app_user(tenant_id, id),
  CHECK (due_at > opened_at),
  CHECK (status NOT IN ('resolved', 'closed') OR resolved_at IS NOT NULL),
  CHECK (status <> 'closed' OR closed_at IS NOT NULL)
);
CREATE INDEX service_ticket_open ON service_ticket (tenant_id, status, due_at);
CREATE TABLE service_ticket_comment (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL,
  author_id uuid,
  internal boolean NOT NULL DEFAULT false,
  body text NOT NULL CHECK (length(btrim(body)) >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, ticket_id) REFERENCES service_ticket(tenant_id, id)
);

CREATE FUNCTION guard_service_ticket() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Phiếu hỗ trợ không xoá' USING ERRCODE = 'VV005'; END IF;
  IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Mỗi lần sửa phiếu hỗ trợ phải tăng version đúng 1' USING ERRCODE = 'VV006'; END IF;
  IF (NEW.number, NEW.partner_id, NEW.opened_at, NEW.due_at) IS DISTINCT FROM (OLD.number, OLD.partner_id, OLD.opened_at, OLD.due_at) THEN
    RAISE EXCEPTION 'Không đổi số, khách hoặc thời hạn của phiếu hỗ trợ' USING ERRCODE = 'VV001';
  END IF;
  IF OLD.status = 'closed' THEN RAISE EXCEPTION 'Phiếu hỗ trợ đã đóng, không sửa' USING ERRCODE = 'VV005'; END IF;
  IF NEW.status <> OLD.status AND NOT ((OLD.status, NEW.status) IN (('open', 'in_progress'), ('open', 'resolved'), ('in_progress', 'resolved'), ('in_progress', 'open'), ('resolved', 'open'), ('resolved', 'closed'))) THEN
    RAISE EXCEPTION 'Phiếu hỗ trợ không chuyển từ % sang %', OLD.status, NEW.status USING ERRCODE = 'VV002';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER service_ticket_guard BEFORE UPDATE OR DELETE ON service_ticket FOR EACH ROW EXECUTE FUNCTION guard_service_ticket();
CREATE FUNCTION service_ticket_comment_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Bình luận chỉ thêm, không sửa hoặc xoá' USING ERRCODE = 'VV005'; END $$;
CREATE TRIGGER service_ticket_comment_immutable BEFORE UPDATE OR DELETE ON service_ticket_comment FOR EACH ROW EXECUTE FUNCTION service_ticket_comment_frozen();

INSERT INTO doc_sequence_setting (tenant_id, key, prefix, pad) SELECT t.id, 'service_ticket', 'TK-{YYYY}-', 4 FROM tenant t ON CONFLICT DO NOTHING;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['service_ticket', 'service_ticket_comment'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
    EXECUTE format('GRANT SELECT ON %I TO erp_app, erp_readonly', t);
  END LOOP;
END $$;
GRANT INSERT ON service_ticket, service_ticket_comment TO erp_app;
GRANT UPDATE (status, assignee_id, description, inbox_ref, first_response_at, resolved_at, closed_at, resolution, version, updated_at, updated_by) ON service_ticket TO erp_app;
