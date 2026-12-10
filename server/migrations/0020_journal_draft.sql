-- 0020: bút toán thủ công nháp. Bút toán đã ghi sổ không sửa (0009); nháp lưu riêng, ghi sổ thì sinh journal_entry kind = 'manual'
-- và nháp khoá lại (posted). Số tiền là số nguyên đơn vị nhỏ nhất của tiền hạch toán.
CREATE TABLE journal_draft (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  date date NOT NULL,
  memo text NOT NULL DEFAULT '',
  lines jsonb NOT NULL DEFAULT '[]',                -- [{ account, debit, credit, partnerId?, memo? }]
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'posted', 'discarded')),
  entry_id uuid,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, entry_id) REFERENCES journal_entry(tenant_id, id),
  CHECK ((status = 'posted') = (entry_id IS NOT NULL)),
  CHECK (jsonb_typeof(lines) = 'array')
);
CREATE INDEX journal_draft_status ON journal_draft (tenant_id, status, date);

CREATE FUNCTION guard_journal_draft() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Nháp bút toán không xoá, chỉ bỏ (discarded)' USING ERRCODE = 'VV005'; END IF;
  IF OLD.status <> 'draft' THEN RAISE EXCEPTION 'Nháp đã % không sửa được', OLD.status USING ERRCODE = 'VV003'; END IF;
  IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Nháp bút toán đã bị người khác sửa' USING ERRCODE = 'VV006'; END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER journal_draft_guard BEFORE UPDATE OR DELETE ON journal_draft FOR EACH ROW EXECUTE FUNCTION guard_journal_draft();

ALTER TABLE journal_draft ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_draft FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON journal_draft USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);
GRANT SELECT, INSERT ON journal_draft TO erp_app;
GRANT UPDATE (date, memo, lines, status, entry_id, version) ON journal_draft TO erp_app;
GRANT SELECT ON journal_draft TO erp_readonly;
