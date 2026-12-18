-- Đăng nhập thật (P0, sitemap v3): mật khẩu, phiên, khoá sau nhiều lần sai, mời / quên mật khẩu, MFA (TOTP), cầu nối SSO.
-- Mật khẩu băm scrypt ở tầng ứng dụng; token (phiên, mời, đặt lại) chỉ lưu SHA-256, không lưu bản gốc.
ALTER TABLE app_user
  ADD COLUMN password_hash text,
  ADD COLUMN password_changed_at timestamptz,
  ADD COLUMN failed_logins int NOT NULL DEFAULT 0,
  ADD COLUMN locked_until timestamptz,
  ADD COLUMN mfa_secret text,
  ADD COLUMN mfa_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN last_login_at timestamptz,
  ADD CONSTRAINT app_user_mfa_secret CHECK (NOT mfa_enabled OR mfa_secret IS NOT NULL);

CREATE TABLE auth_session (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  method text NOT NULL DEFAULT 'password' CHECK (method IN ('password', 'sso')),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,           -- hết hạn tuyệt đối
  idle_minutes int NOT NULL DEFAULT 120,     -- hết hạn khi không hoạt động
  revoked_at timestamptz,
  user_agent text,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, user_id) REFERENCES app_user(tenant_id, id)
);
CREATE INDEX auth_session_user ON auth_session (tenant_id, user_id) WHERE revoked_at IS NULL;

CREATE TABLE auth_token (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('invite', 'reset')),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, user_id) REFERENCES app_user(tenant_id, id)
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['auth_session', 'auth_token'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
  END LOOP;
END $$;
GRANT SELECT, INSERT, UPDATE ON auth_session, auth_token TO erp_app;

-- Phần dùng chung: vai trò, quyền, phạm vi của một người (giống resolve_session, không cần cờ dev_login)
CREATE FUNCTION session_context(p_tenant uuid, p_user uuid)
RETURNS TABLE (tenant_id uuid, user_id uuid, access jsonb, perms jsonb, scopes jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p_tenant, p_user,
    coalesce((SELECT jsonb_object_agg(m.module_id, r.level) FROM user_module_role m JOIN role r ON r.id = m.role_id WHERE m.tenant_id = p_tenant AND m.user_id = p_user AND r.active), '{}'::jsonb),
    coalesce((SELECT jsonb_agg(DISTINCT rp.permission_id ORDER BY rp.permission_id) FROM user_module_role m JOIN role r ON r.id = m.role_id JOIN role_permission rp ON rp.role_id = r.id
               WHERE m.tenant_id = p_tenant AND m.user_id = p_user AND r.active), '[]'::jsonb),
    coalesce((SELECT jsonb_object_agg(m.module_id, r.scope) FROM user_module_role m JOIN role r ON r.id = m.role_id WHERE m.tenant_id = p_tenant AND m.user_id = p_user AND r.active), '{}'::jsonb)
$$;

/** Tra phiên theo token (đã băm): còn hạn, chưa thu hồi, người dùng còn hoạt động; mỗi lần dùng gia hạn thời gian nhàn rỗi */
CREATE FUNCTION resolve_bearer(p_token_hash text)
RETURNS TABLE (tenant_id uuid, user_id uuid, session_id uuid, access jsonb, perms jsonb, scopes jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s auth_session%ROWTYPE;
BEGIN
  SELECT * INTO s FROM auth_session x WHERE x.token_hash = p_token_hash AND x.revoked_at IS NULL AND x.expires_at > now()
     AND x.last_seen_at + make_interval(mins => x.idle_minutes) > now()
     AND EXISTS (SELECT 1 FROM app_user u WHERE u.tenant_id = x.tenant_id AND u.id = x.user_id AND u.status = 'active');
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE auth_session SET last_seen_at = now() WHERE auth_session.tenant_id = s.tenant_id AND auth_session.id = s.id AND last_seen_at < now() - interval '30 seconds';
  RETURN QUERY SELECT c.tenant_id, c.user_id, s.id, c.access, c.perms, c.scopes FROM session_context(s.tenant_id, s.user_id) c;
END $$;

/** Người dùng theo mã tổ chức và tên đăng nhập (mã hoặc email), cho bước kiểm mật khẩu */
CREATE FUNCTION auth_find_user(p_tenant_code text, p_login text)
RETURNS TABLE (tenant_id uuid, user_id uuid, code text, name text, email text, status text, password_hash text, failed_logins int, locked_until timestamptz, mfa_enabled boolean, mfa_secret text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.id, u.id, u.code, u.name, u.email, u.status, u.password_hash, u.failed_logins, u.locked_until, u.mfa_enabled, u.mfa_secret
    FROM tenant t JOIN app_user u ON u.tenant_id = t.id
   WHERE t.code = p_tenant_code AND (u.code = p_login OR lower(u.email) = lower(p_login))
   LIMIT 1
$$;

/** Ghi một lần đăng nhập sai; đủ p_max lần thì khoá p_lock_minutes phút. Trả về thời điểm hết khoá (nếu đang khoá). */
CREATE FUNCTION auth_record_failure(p_tenant uuid, p_user uuid, p_max int, p_lock_minutes int) RETURNS timestamptz
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int; lu timestamptz;
BEGIN
  UPDATE app_user SET failed_logins = failed_logins + 1 WHERE tenant_id = p_tenant AND id = p_user RETURNING failed_logins INTO n;
  IF n >= p_max THEN
    UPDATE app_user SET locked_until = now() + make_interval(mins => p_lock_minutes), failed_logins = 0 WHERE tenant_id = p_tenant AND id = p_user RETURNING locked_until INTO lu;
  END IF;
  RETURN lu;
END $$;

CREATE FUNCTION auth_create_session(p_tenant uuid, p_user uuid, p_token_hash text, p_method text, p_ttl_minutes int, p_idle_minutes int, p_ua text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sid uuid;
BEGIN
  UPDATE app_user SET failed_logins = 0, locked_until = NULL, last_login_at = now() WHERE tenant_id = p_tenant AND id = p_user;
  INSERT INTO auth_session (tenant_id, user_id, token_hash, method, expires_at, idle_minutes, user_agent)
  VALUES (p_tenant, p_user, p_token_hash, p_method, now() + make_interval(mins => p_ttl_minutes), p_idle_minutes, left(p_ua, 300)) RETURNING id INTO sid;
  RETURN sid;
END $$;

/** Dùng token mời / đặt lại: một lần, còn hạn. Đổi mật khẩu thì mọi phiên cũ bị thu hồi và gỡ khoá. */
CREATE FUNCTION auth_consume_token(p_token_hash text, p_password_hash text) RETURNS TABLE (tenant_id uuid, user_id uuid, kind text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k auth_token%ROWTYPE;
BEGIN
  UPDATE auth_token SET used_at = now() WHERE token_hash = p_token_hash AND used_at IS NULL AND expires_at > now() RETURNING * INTO k;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE app_user SET password_hash = p_password_hash, password_changed_at = now(), failed_logins = 0, locked_until = NULL,
         status = CASE WHEN status = 'invited' THEN 'active' ELSE status END
   WHERE app_user.tenant_id = k.tenant_id AND id = k.user_id AND status IN ('invited', 'active', 'locked');
  UPDATE auth_session SET revoked_at = now() WHERE auth_session.tenant_id = k.tenant_id AND auth_session.user_id = k.user_id AND revoked_at IS NULL;
  UPDATE auth_token SET used_at = coalesce(used_at, now()) WHERE auth_token.tenant_id = k.tenant_id AND auth_token.user_id = k.user_id AND auth_token.kind = k.kind AND used_at IS NULL;
  RETURN QUERY SELECT k.tenant_id, k.user_id, k.kind;
END $$;

/** SSO: tìm người dùng theo 'sub' của IdP, hoặc theo email trong tổ chức (lần đầu thì gắn sub) */
CREATE FUNCTION auth_find_sso_user(p_tenant_code text, p_subject text, p_email text) RETURNS TABLE (tenant_id uuid, user_id uuid, status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  SELECT t.id AS tid, u.id AS uid, u.status AS st, u.idp_subject AS sub INTO r
    FROM tenant t JOIN app_user u ON u.tenant_id = t.id
   WHERE t.code = p_tenant_code AND (u.idp_subject = p_subject OR (u.idp_subject IS NULL AND p_email IS NOT NULL AND lower(u.email) = lower(p_email)))
   ORDER BY (u.idp_subject = p_subject) DESC NULLS LAST LIMIT 1;
  IF NOT FOUND THEN RETURN; END IF;
  IF r.sub IS NULL THEN UPDATE app_user SET idp_subject = p_subject WHERE app_user.tenant_id = r.tid AND id = r.uid; END IF;
  RETURN QUERY SELECT r.tid, r.uid, r.st;
END $$;

REVOKE ALL ON FUNCTION session_context(uuid, uuid), resolve_bearer(text), auth_find_user(text, text), auth_record_failure(uuid, uuid, int, int),
  auth_create_session(uuid, uuid, text, text, int, int, text), auth_consume_token(text, text), auth_find_sso_user(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION session_context(uuid, uuid), resolve_bearer(text), auth_find_user(text, text), auth_record_failure(uuid, uuid, int, int),
  auth_create_session(uuid, uuid, text, text, int, int, text), auth_consume_token(text, text), auth_find_sso_user(text, text, text) TO erp_app;
