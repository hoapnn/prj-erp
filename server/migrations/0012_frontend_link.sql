-- 0012: những gì giao diện Bán hàng/Tài chính cần để chạy trên API thật (adapter http).
--   1. Mã tham chiếu của client (external_ref) duy nhất theo tenant: giao diện đặt id trước khi gửi, gửi lại không trùng.
--   2. Thông tin liên kết hiển thị: người liên hệ, cơ hội CRM, báo giá; người bán trên hoá đơn (CRM tính hoa hồng);
--      số tham chiếu ngân hàng trên phiếu thu.
--   3. Giao hàng hai bước: phiếu giao 'shipped' (đã xuất kho, đã cộng số đã giao) → 'delivered' (khách đã nhận).
--      Đơn chỉ 'delivered' khi giao đủ số lượng và mọi phiếu đã được nhận. Phiếu giao một bước (mặc định) như cũ.
--   4. Đơn nháp sửa được dòng và xoá được (trigger 0005 vẫn chặn khi đã rời nháp).

-- 1. external_ref đã duy nhất theo tenant từ 0006; ở đây chỉ dùng thêm cho mã của giao diện

-- 2. thông tin liên kết
ALTER TABLE sales_order
  ADD COLUMN contact_name text NOT NULL DEFAULT '',
  ADD COLUMN deal_ref text,
  ADD COLUMN quote_ref text;
ALTER TABLE invoice
  ADD COLUMN owner_id uuid,
  ADD COLUMN contact_name text NOT NULL DEFAULT '',
  ADD COLUMN deal_ref text,
  ADD CONSTRAINT invoice_owner_fk FOREIGN KEY (tenant_id, owner_id) REFERENCES app_user(tenant_id, id);
ALTER TABLE receipt ADD COLUMN ref text NOT NULL DEFAULT '';

GRANT UPDATE (contact_name, deal_ref, quote_ref, external_ref) ON sales_order TO erp_app;
GRANT INSERT (owner_id, contact_name, deal_ref) ON invoice TO erp_app;
GRANT UPDATE (contact_name, due_date) ON invoice TO erp_app;
GRANT INSERT (ref) ON receipt TO erp_app;

-- 3. giao hàng hai bước
ALTER TABLE delivery
  ADD COLUMN status text NOT NULL DEFAULT 'delivered' CHECK (status IN ('shipped', 'delivered')),
  ADD COLUMN delivered_at date,
  ADD COLUMN version int NOT NULL DEFAULT 1;
UPDATE delivery SET delivered_at = date WHERE delivered_at IS NULL;
ALTER TABLE delivery ADD CONSTRAINT delivery_delivered_at CHECK ((status = 'delivered') = (delivered_at IS NOT NULL));
GRANT UPDATE (status, delivered_at, version) ON delivery TO erp_app;

/** Phiếu giao (thay bản 0005): thêm như cũ; sửa chỉ được 'shipped' → 'delivered' (ngày nhận trong kỳ mở); không xoá */
CREATE OR REPLACE FUNCTION guard_delivery() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE st text;
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Phiếu giao không xoá' USING ERRCODE = 'VV005'; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF TG_TABLE_NAME <> 'delivery' THEN RAISE EXCEPTION 'Dòng phiếu giao không sửa' USING ERRCODE = 'VV005'; END IF;
    IF (NEW.tenant_id, NEW.id, NEW.number, NEW.order_id, NEW.date, NEW.created_at, NEW.created_by, NEW.legal_entity_id, NEW.branch_id, NEW.external_ref)
       IS DISTINCT FROM (OLD.tenant_id, OLD.id, OLD.number, OLD.order_id, OLD.date, OLD.created_at, OLD.created_by, OLD.legal_entity_id, OLD.branch_id, OLD.external_ref) THEN
      RAISE EXCEPTION 'Phiếu giao % không sửa nội dung', OLD.number USING ERRCODE = 'VV001';
    END IF;
    IF NOT (OLD.status = 'shipped' AND NEW.status = 'delivered') THEN
      RAISE EXCEPTION 'Phiếu giao % chỉ chuyển từ đang giao sang đã nhận', OLD.number USING ERRCODE = 'VV002';
    END IF;
    IF NEW.version <> OLD.version + 1 THEN RAISE EXCEPTION 'Mỗi lần sửa phải tăng version đúng 1' USING ERRCODE = 'VV006'; END IF;
    IF NEW.delivered_at < NEW.date THEN RAISE EXCEPTION 'Ngày nhận trước ngày xuất' USING ERRCODE = 'VV001'; END IF;
    PERFORM assert_period_open(NEW.tenant_id, NEW.delivered_at, 'Phiếu giao');
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME = 'delivery' THEN
    SELECT status INTO st FROM sales_order WHERE tenant_id = NEW.tenant_id AND id = NEW.order_id;
    IF st NOT IN ('confirmed', 'delivering') THEN RAISE EXCEPTION 'Chỉ giao đơn đã xác nhận' USING ERRCODE = 'VV002'; END IF;
    PERFORM assert_period_open(NEW.tenant_id, NEW.date, 'Phiếu giao');
  END IF;
  RETURN NEW;
END $$;

/** Lúc COMMIT: đơn 'delivered' thì đã giao đủ và không còn phiếu đang giao */
CREATE FUNCTION check_order_delivered() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'delivered' AND (
       EXISTS (SELECT 1 FROM sales_order_line l WHERE l.tenant_id = NEW.tenant_id AND l.order_id = NEW.id AND l.delivered_qty < l.qty)
    OR EXISTS (SELECT 1 FROM delivery d WHERE d.tenant_id = NEW.tenant_id AND d.order_id = NEW.id AND d.status = 'shipped')) THEN
    RAISE EXCEPTION 'Đơn % chưa giao đủ hoặc còn phiếu giao chưa nhận', NEW.number USING ERRCODE = 'VV003';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER sales_order_delivered AFTER INSERT OR UPDATE ON sales_order DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_order_delivered();

-- 4. Nháp: erp_app vẫn không có quyền DELETE (0005); xoá dòng nháp / đơn nháp chỉ qua hai hàm dưới, tự kiểm tenant + trạng thái
/** Xoá dòng của đơn nháp (p_whole: xoá cả đơn) thuộc tenant đang đăng nhập */
CREATE FUNCTION draft_order_delete(p_order uuid, p_whole boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tenant uuid := current_setting('app.tenant_id', true)::uuid; st text;
BEGIN
  SELECT status INTO st FROM sales_order WHERE tenant_id = v_tenant AND id = p_order FOR UPDATE;
  IF st IS NULL THEN RAISE EXCEPTION 'Đơn bán không tồn tại' USING ERRCODE = 'P0002'; END IF;
  IF st <> 'draft' THEN RAISE EXCEPTION 'Đơn đã xác nhận không xoá được, chỉ huỷ' USING ERRCODE = 'VV005'; END IF;
  DELETE FROM sales_order_line WHERE tenant_id = v_tenant AND order_id = p_order;
  IF p_whole THEN DELETE FROM sales_order WHERE tenant_id = v_tenant AND id = p_order; END IF;
END $$;
/** Xoá dòng của hoá đơn nháp thuộc tenant đang đăng nhập (sửa nháp = thay toàn bộ dòng) */
CREATE FUNCTION draft_invoice_lines_delete(p_invoice uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tenant uuid := current_setting('app.tenant_id', true)::uuid; st text;
BEGIN
  SELECT status INTO st FROM invoice WHERE tenant_id = v_tenant AND id = p_invoice FOR UPDATE;
  IF st IS NULL THEN RAISE EXCEPTION 'Hoá đơn không tồn tại' USING ERRCODE = 'P0002'; END IF;
  IF st <> 'draft' THEN RAISE EXCEPTION 'Hoá đơn đã rời nháp: dòng không sửa được' USING ERRCODE = 'VV001'; END IF;
  DELETE FROM invoice_line WHERE tenant_id = v_tenant AND invoice_id = p_invoice;
END $$;
REVOKE ALL ON FUNCTION draft_order_delete(uuid, boolean), draft_invoice_lines_delete(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION draft_order_delete(uuid, boolean), draft_invoice_lines_delete(uuid) TO erp_app;
