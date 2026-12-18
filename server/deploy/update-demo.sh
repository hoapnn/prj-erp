#!/usr/bin/env bash
# Cập nhật bản demo đang chạy từ code hiện tại: build web, áp migration còn thiếu, khởi động lại API, kiểm tra nhanh.
#   bash server/deploy/update-demo.sh            # đủ các bước (cần sudo cho migration và khởi động lại)
#   SKIP_DB=1 bash server/deploy/update-demo.sh  # chỉ build + chép web (không cần sudo)
# Migration chạy bằng `postgres` rồi SET ROLE erp_owner: đối tượng mới thuộc erp_owner như các migration trước, không cần biết mật khẩu erp_owner.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
URL="${DEMO_URL:-https://sub-erp.vanvatso.vn}"
DB="${ERP_DB:-erp}"

echo "== 1. Build web (build:single, API $URL)"
cd "$ROOT"
VITE_ERP_API="$URL" VITE_ERP_AUTH=session VITE_ERP_API_TENANTS=vvs npm run build:single >/dev/null
rsync -a --delete dist-single/ /var/www/erp-demo/
echo "   đã chép vào /var/www/erp-demo"

[ "${SKIP_DB:-}" = 1 ] && { echo "SKIP_DB=1: bỏ qua migration và khởi động lại"; exit 0; }

echo "== 2. Migration còn thiếu"
psqlx() { sudo -u postgres psql -d "$DB" -v ON_ERROR_STOP=1 "$@"; }
applied="$(psqlx -Atc 'SELECT name FROM schema_migration')"
n=0
for f in $(ls "$ROOT"/server/migrations/*.sql | sort); do
  name="$(basename "$f")"
  grep -qx "$name" <<<"$applied" && continue
  echo "   áp $name"
  { echo "SET ROLE erp_owner;"; cat "$f"; echo "RESET ROLE; INSERT INTO schema_migration (name) VALUES ('$name');"; } | psqlx -1 -q
  n=$((n + 1))
done
echo "   $n migration mới"

echo "== 3. Khởi động lại API"
sudo systemctl restart erp-api
for i in $(seq 1 20); do curl -fsS "http://127.0.0.1:3000/api/v1/health" >/dev/null 2>&1 && break; sleep 1; done
curl -fsS "http://127.0.0.1:3000/api/v1/health" && echo
systemctl is-active erp-api
echo "== Xong. Mở $URL"
