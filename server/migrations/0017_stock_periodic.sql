-- 0017: giá vốn bình quân theo kỳ (business_settings.costing_method = 'periodic_avg', Q10)
--   Trong tháng, phiếu xuất vẫn ghi giá tạm (bình quân di động) để tồn kho và sổ cái luôn khớp.
--   Cuối tháng "chốt giá vốn": tính bình quân tháng của từng (kho, hàng) rồi lập MỘT phiếu điều chỉnh giá trị
--   (kind 'revalue', số lượng 0) mỗi kho để đưa giá xuất về đúng bình quân kỳ. Phiếu này sinh bút toán 632 / 156 (nếu stock_gl bật).
--   Sau khi chốt, kỳ đó không nhận phiếu kho mới (VV026); phiếu revalue không đảo được.

ALTER TABLE stock_move DROP CONSTRAINT stock_move_kind_check;
ALTER TABLE stock_move ADD CONSTRAINT stock_move_kind_check CHECK (kind IN ('receipt', 'issue', 'transfer', 'adjust', 'reversal', 'revalue'));
ALTER TABLE stock_move ADD CONSTRAINT stock_move_revalue_reason CHECK (kind <> 'revalue' OR length(btrim(reason)) >= 3);

-- dòng phiếu: revalue có số lượng 0 và chiều tăng/giảm giá trị
ALTER TABLE stock_move_line DROP CONSTRAINT stock_move_line_qty_check;
ALTER TABLE stock_move_line ADD COLUMN value_sign smallint NOT NULL DEFAULT 1 CHECK (value_sign IN (1, -1));

-- sổ kho: cho phép dòng chỉ đổi giá trị (qty 0) khác 0
ALTER TABLE stock_ledger DROP CONSTRAINT stock_ledger_qty_delta_check;
ALTER TABLE stock_ledger DROP CONSTRAINT stock_ledger_check;
ALTER TABLE stock_ledger ADD CONSTRAINT stock_ledger_sign_check CHECK (
  (qty_delta > 0 AND value_delta >= 0) OR (qty_delta < 0 AND value_delta <= 0) OR (qty_delta = 0 AND value_delta <> 0));

CREATE TABLE stock_period_close (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  period text NOT NULL CHECK (period ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  closed_at timestamptz NOT NULL DEFAULT now(),
  closed_by uuid,
  moves int NOT NULL DEFAULT 0,
  total_delta numeric(18,2) NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, period)
);

CREATE OR REPLACE FUNCTION guard_stock_move() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE w record; orig text;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Phiếu kho không sửa, không xoá: lập phiếu đảo' USING ERRCODE = 'VV001'; END IF;
  PERFORM assert_period_open(NEW.tenant_id, NEW.move_date, 'Phiếu kho');
  IF NEW.kind <> 'revalue' AND EXISTS (SELECT 1 FROM stock_period_close c WHERE c.tenant_id = NEW.tenant_id AND c.period = to_char(NEW.move_date, 'YYYY-MM')) THEN
    RAISE EXCEPTION 'Kỳ % đã chốt giá vốn: không lập thêm phiếu kho trong kỳ', to_char(NEW.move_date, 'YYYY-MM') USING ERRCODE = 'VV026';
  END IF;
  IF NEW.kind = 'reversal' THEN
    SELECT kind INTO orig FROM stock_move WHERE tenant_id = NEW.tenant_id AND id = NEW.reversal_of;
    IF orig = 'revalue' THEN RAISE EXCEPTION 'Phiếu điều chỉnh giá vốn kỳ không đảo được' USING ERRCODE = 'VV026'; END IF;
  END IF;
  FOR w IN SELECT id, active, code FROM warehouse WHERE tenant_id = NEW.tenant_id AND id IN (NEW.warehouse_id, NEW.to_warehouse_id) LOOP
    IF NOT w.active AND NEW.kind NOT IN ('reversal', 'revalue') THEN RAISE EXCEPTION 'Kho % đã ngừng sử dụng', w.code USING ERRCODE = 'VV023'; END IF;
  END LOOP;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION guard_stock_line() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p record; k text;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Dòng phiếu kho không sửa, không xoá' USING ERRCODE = 'VV001'; END IF;
  SELECT kind, code, active INTO p FROM product WHERE tenant_id = NEW.tenant_id AND id = NEW.product_id;
  SELECT kind INTO k FROM stock_move WHERE tenant_id = NEW.tenant_id AND id = NEW.move_id;
  IF p.kind <> 'goods' THEN RAISE EXCEPTION '% là dịch vụ, không nhập xuất kho', p.code USING ERRCODE = 'VV024'; END IF;
  IF NOT p.active AND k NOT IN ('reversal', 'revalue') THEN RAISE EXCEPTION 'Hàng % đã ngừng', p.code USING ERRCODE = 'VV024'; END IF;
  IF NEW.qty = 0 AND k <> 'revalue' THEN RAISE EXCEPTION 'Số lượng khác 0' USING ERRCODE = 'VV001'; END IF;
  IF NEW.qty <> 0 AND k = 'revalue' THEN RAISE EXCEPTION 'Phiếu điều chỉnh giá vốn không có số lượng' USING ERRCODE = 'VV001'; END IF;
  IF NEW.value_sign < 0 AND k <> 'revalue' THEN RAISE EXCEPTION 'Chiều giảm giá trị chỉ dùng cho phiếu điều chỉnh giá vốn' USING ERRCODE = 'VV001'; END IF;
  IF NEW.qty < 0 AND k <> 'adjust' THEN RAISE EXCEPTION 'Số lượng âm chỉ dùng cho phiếu điều chỉnh' USING ERRCODE = 'VV001'; END IF;
  RETURN NEW;
END $$;

DO $$
BEGIN
  ALTER TABLE stock_period_close ENABLE ROW LEVEL SECURITY;
  ALTER TABLE stock_period_close FORCE ROW LEVEL SECURITY;
  CREATE POLICY tenant_isolation ON stock_period_close USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);
END $$;
GRANT SELECT ON stock_period_close TO erp_app, erp_readonly;
GRANT INSERT ON stock_period_close TO erp_app;
