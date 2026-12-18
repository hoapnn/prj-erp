-- Đăng nhập dev (và về sau: tra phiên từ Keycloak): tìm tenant, người dùng và vai trò theo mã.
-- SECURITY DEFINER vì lúc này chưa biết tenant nên RLS chưa đặt được; hàm chỉ trả đúng một người.
CREATE FUNCTION resolve_session(p_tenant_code text, p_user_code text)
RETURNS TABLE (tenant_id uuid, user_id uuid, access jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.id, u.id, coalesce((SELECT jsonb_object_agg(a.module, a.role) FROM user_access a WHERE a.tenant_id = t.id AND a.user_id = u.id), '{}'::jsonb)
  FROM tenant t JOIN app_user u ON u.tenant_id = t.id
  WHERE t.code = p_tenant_code AND u.code = p_user_code
$$;
REVOKE ALL ON FUNCTION resolve_session(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_session(text, text) TO erp_app;
