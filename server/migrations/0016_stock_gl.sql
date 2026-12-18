-- 0016: hạch toán kho vào sổ cái (Plan v3 Q7 = B, Q10; Report P1 "kho không vào sổ cái")
--   Mỗi phiếu kho (nhập, xuất, điều chỉnh, đảo) sinh một bút toán tự động trong cùng giao dịch khi tenant bật stock_gl:
--     nhập:        Nợ hàng hoá (156/1561) / Có phải trả khác chờ hoá đơn (3388)
--     xuất:        Nợ giá vốn (632) / Có hàng hoá
--     điều chỉnh:  thừa Nợ hàng hoá / Có tài sản thừa chờ giải quyết (3381); thiếu Nợ tài sản thiếu chờ xử lý (1381) / Có hàng hoá
--     chuyển kho:  không bút toán (cùng một tài khoản hàng hoá)
--     đảo:         bút toán đảo của bút toán gốc
--   CSDL kiểm lúc COMMIT: phiếu có bút toán và Nợ đúng bằng giá trị phiếu (VV017). Số dư tài khoản hàng hoá = tổng stock_balance.value.
--   stock_gl chỉ đổi khi chưa có phiếu kho (cờ nghiệp vụ chỉ mở rộng, VV008), để mọi phiếu đều có bút toán hoặc không phiếu nào có.
-- Logic định khoản là hàm thuần src/platform/accounting/posting.js (stockLines).

-- ───────────────────────── Vai trò tài khoản mới ─────────────────────────
ALTER TABLE gl_posting_rule DROP CONSTRAINT gl_posting_rule_role_check;
ALTER TABLE gl_posting_rule ADD CONSTRAINT gl_posting_rule_role_check CHECK (role IN
  ('receivable', 'revenue', 'vat_out', 'cash', 'bank', 'cash_fx', 'bank_fx', 'fx_gain', 'fx_loss', 'fx_reval', 'inventory', 'cogs', 'stock_offset', 'stock_gain', 'stock_loss'));
INSERT INTO gl_posting_rule (chart_id, role, account_code) VALUES
  ('tt99', 'inventory', '156'), ('tt200', 'inventory', '1561'), ('tt133', 'inventory', '156'),
  ('tt99', 'cogs', '632'), ('tt200', 'cogs', '632'), ('tt133', 'cogs', '632'),
  ('tt99', 'stock_offset', '3388'), ('tt200', 'stock_offset', '3388'), ('tt133', 'stock_offset', '3388'),
  ('tt99', 'stock_gain', '3381'), ('tt200', 'stock_gain', '3381'), ('tt133', 'stock_gain', '3381'),
  ('tt99', 'stock_loss', '1381'), ('tt200', 'stock_loss', '1381'), ('tt133', 'stock_loss', '1381');

ALTER TABLE journal_entry DROP CONSTRAINT journal_entry_source_type_check;
ALTER TABLE journal_entry ADD CONSTRAINT journal_entry_source_type_check CHECK (source_type IN ('invoice', 'receipt', 'manual', 'fx_revaluation', 'import', 'stock_move'));

-- ───────────────────────── Cờ tenant ─────────────────────────
ALTER TABLE business_settings ADD COLUMN stock_gl boolean NOT NULL DEFAULT false;
CREATE FUNCTION guard_stock_gl_flag() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.stock_gl IS DISTINCT FROM OLD.stock_gl AND EXISTS (SELECT 1 FROM stock_move WHERE tenant_id = NEW.tenant_id) THEN
    RAISE EXCEPTION 'Đã có phiếu kho: không đổi được cờ hạch toán kho (stock_gl)' USING ERRCODE = 'VV008';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER business_settings_stock_gl BEFORE UPDATE OF stock_gl ON business_settings FOR EACH ROW EXECUTE FUNCTION guard_stock_gl_flag();

-- ───────────────────────── Phiếu kho phải có bút toán (lúc COMMIT) ─────────────────────────
CREATE FUNCTION check_stock_move_posted() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE dr bigint; want bigint; k text;
BEGIN
  IF NOT (SELECT stock_gl FROM business_settings WHERE tenant_id = NEW.tenant_id) OR NEW.kind = 'transfer' THEN RETURN NULL; END IF;
  SELECT coalesce(sum(value), 0) INTO want FROM stock_move_line WHERE tenant_id = NEW.tenant_id AND move_id = NEW.id;
  want := base_minor(NEW.tenant_id, want);
  IF want = 0 THEN RETURN NULL; END IF;
  k := CASE WHEN NEW.kind = 'reversal' THEN 'reversal' ELSE 'auto' END;
  IF NEW.kind = 'reversal' AND (SELECT t.kind FROM stock_move t WHERE t.tenant_id = NEW.tenant_id AND t.id = NEW.reversal_of) = 'transfer' THEN RETURN NULL; END IF;
  SELECT sum(l.debit) INTO dr FROM journal_entry e JOIN journal_line l ON l.tenant_id = e.tenant_id AND l.entry_id = e.id
   WHERE e.tenant_id = NEW.tenant_id AND e.source_type = 'stock_move' AND e.source_id = NEW.id AND e.kind = k;
  IF dr IS NULL THEN RAISE EXCEPTION 'Phiếu kho % chưa có bút toán (%)', NEW.number, k USING ERRCODE = 'VV017'; END IF;
  IF dr <> want THEN RAISE EXCEPTION 'Phiếu kho %: bút toán Nợ % khác giá trị phiếu %', NEW.number, dr, want USING ERRCODE = 'VV017'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER stock_move_posted AFTER INSERT ON stock_move DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_stock_move_posted();
