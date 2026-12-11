-- 0031: refresh token cho API (mobile). Chỉ lưu SHA-256; xoay vòng mỗi lần dùng; dùng lại token cũ = thu hồi cả phiên.
ALTER TABLE auth_session
  ADD COLUMN refresh_hash text UNIQUE,
  ADD COLUMN prev_refresh_hash text,
  ADD COLUMN refresh_expires_at timestamptz,
  ADD COLUMN refreshed_at timestamptz;
CREATE INDEX auth_session_prev_refresh ON auth_session (prev_refresh_hash) WHERE prev_refresh_hash IS NOT NULL;

/** Mở phiên kèm refresh token (thay auth_create_session cho đường đăng nhập) */
CREATE FUNCTION auth_create_session_rt(p_tenant uuid, p_user uuid, p_token_hash text, p_refresh_hash text, p_method text,
                                       p_ttl_minutes int, p_idle_minutes int, p_refresh_days int, p_ua text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid uuid;
BEGIN
  sid := auth_create_session(p_tenant, p_user, p_token_hash, p_method, p_ttl_minutes, p_idle_minutes, p_ua);
  UPDATE auth_session SET refresh_hash = p_refresh_hash, refresh_expires_at = now() + make_interval(days => p_refresh_days)
   WHERE tenant_id = p_tenant AND id = sid;
  RETURN sid;
END $$;

/** Đổi refresh token lấy cặp token mới. Trả 0 dòng nếu không hợp lệ; dùng lại token đã xoay thì thu hồi phiên. */
CREATE FUNCTION auth_refresh_session(p_old_refresh_hash text, p_new_token_hash text, p_new_refresh_hash text, p_ttl_minutes int)
RETURNS TABLE (tenant_id uuid, user_id uuid, session_id uuid, expires_at timestamptz, refresh_expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s auth_session%ROWTYPE;
BEGIN
  -- dùng lại refresh token cũ: nghi bị lộ, thu hồi phiên
  UPDATE auth_session x SET revoked_at = now() WHERE x.prev_refresh_hash = p_old_refresh_hash AND x.revoked_at IS NULL;
  SELECT * INTO s FROM auth_session x WHERE x.refresh_hash = p_old_refresh_hash AND x.revoked_at IS NULL AND x.refresh_expires_at > now()
     AND EXISTS (SELECT 1 FROM app_user u WHERE u.tenant_id = x.tenant_id AND u.id = x.user_id AND u.status = 'active')
   FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE auth_session x SET token_hash = p_new_token_hash, refresh_hash = p_new_refresh_hash, prev_refresh_hash = p_old_refresh_hash,
         expires_at = LEAST(now() + make_interval(mins => p_ttl_minutes), s.refresh_expires_at), last_seen_at = now(), refreshed_at = now()
   WHERE x.tenant_id = s.tenant_id AND x.id = s.id
   RETURNING x.expires_at INTO expires_at;
  tenant_id := s.tenant_id; user_id := s.user_id; session_id := s.id; refresh_expires_at := s.refresh_expires_at;
  RETURN NEXT;
END $$;

REVOKE ALL ON FUNCTION auth_create_session_rt(uuid, uuid, text, text, text, int, int, int, text), auth_refresh_session(text, text, text, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_create_session_rt(uuid, uuid, text, text, text, int, int, int, text), auth_refresh_session(text, text, text, int) TO erp_app;
