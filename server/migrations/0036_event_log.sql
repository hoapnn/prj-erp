-- Nhật ký sự kiện (event_log): mọi yêu cầu API, đăng nhập, xem/xuất, lỗi và sự kiện hệ thống.
-- Khác audit_log (sổ nghiệp vụ cho kiểm toán, giữ nguyên): bảng này ghi nhiều, phân vùng theo tháng, lưu 12 tháng rồi tách ra kho lưu trữ.
-- Ghi qua hàm log_events (SECURITY DEFINER) vì đăng nhập thất bại và tác vụ nền không thuộc phiên tenant nào.
CREATE SEQUENCE event_log_id_seq;
CREATE TABLE event_log (
  id bigint NOT NULL DEFAULT nextval('event_log_id_seq'),
  at timestamptz NOT NULL DEFAULT now(),
  tenant_id uuid REFERENCES tenant(id),
  actor uuid,
  category text NOT NULL CHECK (category IN ('data', 'access', 'view', 'error', 'system', 'ui')),
  level text NOT NULL DEFAULT 'info' CHECK (level IN ('debug', 'info', 'warn', 'error')),
  module text NOT NULL DEFAULT '',
  action text NOT NULL,
  target text NOT NULL DEFAULT '',
  status int,
  duration_ms int,
  request_id text,
  ip text,
  user_agent text,
  meta jsonb NOT NULL DEFAULT '{}',
  PRIMARY KEY (id, at)
) PARTITION BY RANGE (at);
ALTER SEQUENCE event_log_id_seq OWNED BY event_log.id;
CREATE INDEX event_log_tenant_at ON event_log (tenant_id, at DESC);
CREATE INDEX event_log_cat_at ON event_log (category, at DESC);
CREATE INDEX event_log_request ON event_log (request_id) WHERE request_id IS NOT NULL;
CREATE TABLE event_log_default PARTITION OF event_log DEFAULT;

ALTER TABLE event_log ENABLE ROW LEVEL SECURITY; -- không FORCE: chủ bảng (migrator) và hàm DEFINER ghi được mọi tenant
CREATE POLICY tenant_isolation ON event_log FOR SELECT TO erp_app USING (tenant_id = current_setting('app.tenant_id', true)::uuid);
GRANT SELECT ON event_log TO erp_app;
GRANT SELECT ON event_log TO erp_readonly;
CREATE POLICY readonly_tenant ON event_log FOR SELECT TO erp_readonly USING (tenant_id = current_setting('app.tenant_id', true)::uuid);
-- bản toàn nền tảng cho Console/Portal đọc qua erp_relay (không phụ thuộc tenant)
CREATE POLICY relay_all_tenants ON event_log FOR SELECT TO erp_relay USING (true);
GRANT SELECT ON event_log TO erp_relay;

-- cho ensure_month_partitions biết event_log
CREATE OR REPLACE FUNCTION ensure_month_partitions(p_table text, p_from date, p_months int) RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE m date := date_trunc('month', p_from)::date; i int; made int := 0; part text;
BEGIN
  IF p_table NOT IN ('audit_log', 'event_outbox', 'event_log') THEN RAISE EXCEPTION 'Bảng % không phân vùng theo tháng', p_table; END IF;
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
SELECT ensure_month_partitions('event_log', current_date, 3);

/** Ghi một lô sự kiện (jsonb array). meta.tenant (mã tổ chức) dùng để gán tenant cho sự kiện chưa đăng nhập. */
CREATE FUNCTION log_events(p jsonb) RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  INSERT INTO event_log (at, tenant_id, actor, category, level, module, action, target, status, duration_ms, request_id, ip, user_agent, meta)
  SELECT coalesce((e->>'at')::timestamptz, now()),
         coalesce((e->>'tenantId')::uuid, (SELECT id FROM tenant WHERE code = e->'meta'->>'tenant')),
         (e->>'actor')::uuid, e->>'category', coalesce(e->>'level', 'info'), coalesce(e->>'module', ''), e->>'action', coalesce(e->>'target', ''),
         (e->>'status')::int, (e->>'durationMs')::int, e->>'requestId', e->>'ip', left(e->>'userAgent', 300), coalesce(e->'meta', '{}')
  FROM jsonb_array_elements(p) e;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION log_events(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION log_events(jsonb) TO erp_app;

/** Lưu trữ: tách phân vùng event_log cũ hơn p_before thành bảng event_log_arch_YYYYMM (ngoài đường truy vấn của ứng dụng) */
CREATE FUNCTION archive_event_log(p_before date) RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; n int := 0;
BEGIN
  FOR r IN SELECT c.relname FROM pg_inherits i JOIN pg_class c ON c.oid = i.inhrelid JOIN pg_class p ON p.oid = i.inhparent
           WHERE p.relname = 'event_log' AND c.relname ~ '^event_log_[0-9]{6}$'
             AND to_date(substr(c.relname, 11), 'YYYYMM') + interval '1 month' <= p_before LOOP
    EXECUTE format('ALTER TABLE event_log DETACH PARTITION %I', r.relname);
    EXECUTE format('ALTER TABLE %I RENAME TO %I', r.relname, 'event_log_arch_' || substr(r.relname, 11));
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION archive_event_log(date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION archive_event_log(date) TO erp_relay;
