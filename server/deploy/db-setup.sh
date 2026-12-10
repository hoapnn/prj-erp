#!/usr/bin/env bash
# Dựng vai trò + CSDL PostgreSQL cho ERP (Ubuntu). Chạy bằng người dùng postgres, hai pha:
#   sudo -u postgres env ERP_OWNER_PW='...' bash db-setup.sh pre      # trước migrate: vai trò chủ schema + CSDL
#   (npm run migrate bằng erp_owner)
#   sudo -u postgres env ERP_API_PW='...'   bash db-setup.sh post     # sau migrate: vai trò chạy API + quyền cho seed
# Biến tuỳ chọn: ERP_DB (mặc định erp). Chạy lại nhiều lần an toàn (bỏ qua cái đã có, đặt lại mật khẩu).
set -euo pipefail
DB="${ERP_DB:-erp}"
phase="${1:-}"
psqlx() { psql -X -v ON_ERROR_STOP=1 "$@"; }

case "$phase" in
  pre)
    : "${ERP_OWNER_PW:?Đặt ERP_OWNER_PW}"
    # erp_owner: chủ schema, chạy migration + seed (CREATEROLE: migration tạo erp_app/erp_relay/...; BYPASSRLS: migration/seed ghi dữ liệu dùng chung).
    # KHÔNG dùng cho API.
    psqlx -v pw="$ERP_OWNER_PW" -d postgres <<'SQL'
SELECT format('CREATE ROLE erp_owner LOGIN CREATEROLE BYPASSRLS PASSWORD %L', :'pw') WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_owner') \gexec
SELECT format('ALTER ROLE erp_owner LOGIN CREATEROLE BYPASSRLS PASSWORD %L', :'pw') WHERE EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_owner') \gexec
SQL
    psqlx -d postgres -v db="$DB" <<'SQL'
SELECT format('CREATE DATABASE %I OWNER erp_owner ENCODING ''UTF8'' LC_COLLATE ''C.UTF-8'' LC_CTYPE ''C.UTF-8'' TEMPLATE template0', :'db')
  WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'db') \gexec
SQL
    echo "OK: erp_owner + CSDL $DB. Bước tiếp: DATABASE_URL=postgres://erp_owner:<mk>@localhost:5432/$DB npm run migrate"
    ;;
  post)
    : "${ERP_API_PW:?Đặt ERP_API_PW}"
    # erp_api: vai trò duy nhất API dùng; không superuser, không BYPASSRLS nên RLS luôn áp dụng. Là thành viên các vai trò do migration tạo.
    psqlx -d "$DB" -v pw="$ERP_API_PW" <<'SQL'
SELECT format('CREATE ROLE erp_api LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE PASSWORD %L', :'pw') WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_api') \gexec
SELECT format('ALTER ROLE erp_api LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE PASSWORD %L', :'pw') WHERE EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_api') \gexec
GRANT erp_app, erp_relay, erp_fx TO erp_api;
-- seed chạy bằng erp_owner nhưng phải SET ROLE erp_app/erp_relay/erp_fx: PostgreSQL 16 cần WITH SET TRUE, bản cũ không có cú pháp này
DO $$ BEGIN
  IF current_setting('server_version_num')::int >= 160000 THEN
    EXECUTE 'GRANT erp_app, erp_relay, erp_fx TO erp_owner WITH SET TRUE, INHERIT TRUE';
  ELSE
    EXECUTE 'GRANT erp_app, erp_relay, erp_fx TO erp_owner';
  END IF;
END $$;
SQL
    echo "OK: erp_api. DATABASE_URL của API: postgres://erp_api:<mk>@localhost:5432/$DB"
    ;;
  *) echo "Dùng: $0 pre|post" >&2; exit 2 ;;
esac
