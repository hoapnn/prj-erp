-- Truy vấn nhật ký sự kiện cho event viewer. Một hàm dùng cho cả hai phạm vi:
--   erp_app (admin tenant): app.tenant_id đã đặt, hàm CHỈ trả tenant đó dù tham số truyền gì;
--   erp_relay (master/Portal): không có app.tenant_id, được xem mọi tenant hoặc lọc theo p_tenant.
CREATE FUNCTION query_events(p_tenant uuid, p_category text, p_level text, p_actor uuid, p_module text, p_q text, p_request text,
                             p_from timestamptz, p_to timestamptz, p_before bigint, p_limit int)
RETURNS TABLE (id bigint, at timestamptz, tenant_id uuid, tenant_code text, actor uuid, actor_name text, actor_code text, category text, level text,
               module text, action text, target text, status int, duration_ms int, request_id text, ip text, user_agent text, meta jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE forced text := nullif(current_setting('app.tenant_id', true), '');
BEGIN
  IF forced IS NOT NULL THEN p_tenant := forced::uuid; END IF;
  RETURN QUERY
  SELECT e.id, e.at, e.tenant_id, t.code, e.actor, u.name, u.code, e.category, e.level, e.module, e.action, e.target, e.status, e.duration_ms,
         e.request_id, e.ip, e.user_agent, e.meta
  FROM event_log e
  LEFT JOIN tenant t ON t.id = e.tenant_id
  LEFT JOIN app_user u ON u.id = e.actor AND u.tenant_id = e.tenant_id
  WHERE (p_tenant IS NULL OR e.tenant_id = p_tenant)
    AND (p_category IS NULL OR e.category = p_category)
    AND (p_level IS NULL OR e.level = p_level)
    AND (p_actor IS NULL OR e.actor = p_actor)
    AND (p_module IS NULL OR e.module = p_module)
    AND (p_request IS NULL OR e.request_id = p_request)
    AND (p_from IS NULL OR e.at >= p_from) AND (p_to IS NULL OR e.at < p_to)
    AND (p_before IS NULL OR e.id < p_before)
    AND (p_q IS NULL OR e.action ILIKE '%' || p_q || '%' OR e.target ILIKE '%' || p_q || '%' OR e.meta::text ILIKE '%' || p_q || '%' OR coalesce(u.name, '') ILIKE '%' || p_q || '%')
  ORDER BY e.at DESC, e.id DESC
  LIMIT least(greatest(p_limit, 1), 10000);
END $$;
REVOKE ALL ON FUNCTION query_events(uuid, text, text, uuid, text, text, text, timestamptz, timestamptz, bigint, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION query_events(uuid, text, text, uuid, text, text, text, timestamptz, timestamptz, bigint, int) TO erp_app, erp_relay;

/** Đếm theo nhóm và mức trong 24 giờ + cảnh báo bất thường (cùng quy tắc phạm vi như query_events) */
CREATE FUNCTION event_overview(p_tenant uuid, p_hours int)
RETURNS TABLE (kind text, subject text, tenant_code text, n bigint, first_at timestamptz, last_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE forced text := nullif(current_setting('app.tenant_id', true), '');
BEGIN
  IF forced IS NOT NULL THEN p_tenant := forced::uuid; END IF;
  RETURN QUERY
  -- số liệu: kind = 'count:<category>' / 'level:<level>'
  SELECT 'count:' || e.category, e.level, NULL::text, count(*), min(e.at), max(e.at)
    FROM event_log e WHERE e.at >= now() - make_interval(hours => p_hours) AND (p_tenant IS NULL OR e.tenant_id = p_tenant) GROUP BY e.category, e.level
  UNION ALL
  -- cảnh báo: đăng nhập sai ≥ 5 lần trong 15 phút cho cùng tên đăng nhập hoặc cùng IP
  SELECT 'alert:failed_logins', coalesce(e.meta->>'login', e.ip), t.code, count(*), min(e.at), max(e.at)
    FROM event_log e LEFT JOIN tenant t ON t.id = e.tenant_id
    WHERE e.action = 'auth.login' AND e.status >= 400 AND e.at >= now() - interval '15 minutes' AND (p_tenant IS NULL OR e.tenant_id = p_tenant)
    GROUP BY coalesce(e.meta->>'login', e.ip), t.code HAVING count(*) >= 5
  UNION ALL
  -- xoá/lưu trữ hàng loạt: ≥ 20 yêu cầu DELETE trong 10 phút của một người
  SELECT 'alert:bulk_delete', coalesce(u.name, e.actor::text), t.code, count(*), min(e.at), max(e.at)
    FROM event_log e LEFT JOIN tenant t ON t.id = e.tenant_id LEFT JOIN app_user u ON u.id = e.actor AND u.tenant_id = e.tenant_id
    WHERE e.category = 'data' AND e.action LIKE 'delete.%' AND e.status < 400 AND e.at >= now() - interval '10 minutes' AND (p_tenant IS NULL OR e.tenant_id = p_tenant)
    GROUP BY coalesce(u.name, e.actor::text), t.code HAVING count(*) >= 20
  UNION ALL
  -- lỗi máy chủ tăng đột biến: ≥ 10 lỗi 5xx trong 15 phút
  SELECT 'alert:server_errors', e.target, t.code, count(*), min(e.at), max(e.at)
    FROM event_log e LEFT JOIN tenant t ON t.id = e.tenant_id
    WHERE e.category = 'error' AND e.action = 'api.error' AND e.at >= now() - interval '15 minutes' AND (p_tenant IS NULL OR e.tenant_id = p_tenant)
    GROUP BY e.target, t.code HAVING count(*) >= 10;
END $$;
REVOKE ALL ON FUNCTION event_overview(uuid, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION event_overview(uuid, int) TO erp_app, erp_relay;

/** Tra id tenant theo mã cho master lọc theo tổ chức (erp_relay không đọc được bảng tenant trực tiếp) */
CREATE FUNCTION tenant_code_id(p_code text) RETURNS TABLE (id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT t.id FROM tenant t WHERE t.code = p_code $$;
REVOKE ALL ON FUNCTION tenant_code_id(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION tenant_code_id(text) TO erp_relay;
