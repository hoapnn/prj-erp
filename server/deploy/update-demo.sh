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
rsync -a --delete --exclude /guide/ dist-single/ /var/www/erp-demo/
mkdir -p /var/www/erp-demo/guide
rsync -a --delete docs/user-guide/ /var/www/erp-demo/guide/   # tài liệu hướng dẫn: $URL/guide/
echo "   đã chép web vào /var/www/erp-demo và tài liệu vào /var/www/erp-demo/guide"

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

echo "== 3. nginx: /guide/ phải trả về tài liệu, không rơi vào ứng dụng"
NG="$(readlink -f /etc/nginx/sites-enabled/erp* 2>/dev/null | head -1)"
if [ -n "$NG" ] && ! grep -q 'try_files $uri $uri/index.html /index.html' "$NG"; then
  sudo sed -i 's|try_files $uri /index.html;|try_files $uri $uri/index.html /index.html;|' "$NG"
  sudo nginx -t && sudo systemctl reload nginx && echo "   đã sửa $NG và nạp lại nginx"
else
  echo "   nginx đã đúng (hoặc không tìm thấy file cấu hình)"
fi

echo "== 4. Khởi động lại API"
sudo systemctl restart erp-api
for i in $(seq 1 20); do curl -fsS "http://127.0.0.1:3000/api/v1/health" >/dev/null 2>&1 && break; sleep 1; done
curl -fsS "http://127.0.0.1:3000/api/v1/health" && echo
systemctl is-active erp-api
echo "== Xong. Mở $URL"
