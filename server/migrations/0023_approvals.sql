-- 0023: phê duyệt chứng từ (Part 8.5): yêu cầu duyệt + quyết định của từng người duyệt.
-- Quy tắc (approval_rule/approval_step) có từ 0008. Cổng chặn ở máy chủ: phát hành/huỷ hoá đơn, ghi sổ nháp, mở lại kỳ.
CREATE TABLE approval_request (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  doc_type text NOT NULL CHECK (doc_type IN ('invoice_issue', 'invoice_void', 'journal_post', 'period_reopen')),
  doc_id uuid NOT NULL,
  doc_number text,
  amount numeric(18,2) NOT NULL DEFAULT 0,
  rule_id uuid NOT NULL,
  current_step int NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled', 'used')),
  requested_by uuid NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  used_at timestamptz,
  memo text,
  version int NOT NULL DEFAULT 1,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, rule_id) REFERENCES approval_rule(tenant_id, id),
  FOREIGN KEY (tenant_id, requested_by) REFERENCES app_user(tenant_id, id)
);
-- mỗi chứng từ chỉ có một yêu cầu đang chờ hoặc đã duyệt chưa dùng
CREATE UNIQUE INDEX approval_request_active ON approval_request (tenant_id, doc_type, doc_id) WHERE status IN ('pending', 'approved');
CREATE INDEX approval_request_status ON approval_request (tenant_id, status, requested_at DESC);

CREATE TABLE approval_decision (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL,
  step int NOT NULL,
  user_id uuid NOT NULL,
  decision text NOT NULL CHECK (decision IN ('approve', 'reject')),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, request_id, step, user_id),
  FOREIGN KEY (tenant_id, request_id) REFERENCES approval_request(tenant_id, id),
  FOREIGN KEY (tenant_id, user_id) REFERENCES app_user(tenant_id, id)
);

CREATE FUNCTION approval_decision_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Quyết định duyệt chỉ ghi thêm, không sửa hoặc xoá' USING ERRCODE = 'VV005'; END $$;
CREATE TRIGGER approval_decision_immutable BEFORE UPDATE OR DELETE ON approval_decision FOR EACH ROW EXECUTE FUNCTION approval_decision_append_only();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['approval_request', 'approval_decision'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
  END LOOP;
END $$;
GRANT SELECT, INSERT ON approval_request, approval_decision TO erp_app;
GRANT UPDATE (current_step, status, decided_at, used_at, version) ON approval_request TO erp_app;
GRANT SELECT ON approval_request, approval_decision TO erp_readonly;
