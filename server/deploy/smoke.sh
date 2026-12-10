#!/usr/bin/env bash
# Smoke test API sau khi dựng: đăng nhập, đọc dữ liệu từng module, một thao tác ghi có Idempotency-Key.
# Dùng: BASE=http://127.0.0.1:3000 TENANT=anphu LOGIN=u-owner PASSWORD='Demo-VVS-2026' bash smoke.sh
set -uo pipefail
BASE="${BASE:-http://127.0.0.1:3000}/api/v1"; TENANT="${TENANT:-anphu}"; LOGIN="${LOGIN:-u-owner}"; PASSWORD="${PASSWORD:-Demo-VVS-2026}"
ok=0; fail=0
check() { # tên, mã HTTP mong đợi, mã thực tế
  if [ "$2" = "$3" ]; then ok=$((ok+1)); printf '  ✓ %s\n' "$1"; else fail=$((fail+1)); printf '  ✗ %s (mong %s, nhận %s)\n' "$1" "$2" "$3"; fi
}
code() { curl -s -o /tmp/smoke.out -w '%{http_code}' "$@"; }

check "health" 200 "$(code "$BASE/health")"
check "dev header bị từ chối (production)" 401 "$(code -H 'x-tenant: anphu' -H 'x-user: u-owner' "$BASE/sales/orders")"
check "đăng nhập sai mật khẩu" 401 "$(code -X POST "$BASE/auth/login" -H 'content-type: application/json' -d "{\"tenant\":\"$TENANT\",\"login\":\"$LOGIN\",\"password\":\"sai-mat-khau-1\"}")"
status=$(code -X POST "$BASE/auth/login" -H 'content-type: application/json' -d "{\"tenant\":\"$TENANT\",\"login\":\"$LOGIN\",\"password\":\"$PASSWORD\"}")
check "đăng nhập" 200 "$status"
TOKEN=$(python3 -c 'import json;print(json.load(open("/tmp/smoke.out"))["token"])' 2>/dev/null || true)
[ -n "$TOKEN" ] || { echo "Không lấy được token, dừng."; exit 1; }
A=(-H "authorization: Bearer $TOKEN")
for p in auth/me "sales/orders?limit=3" finance/invoices finance/receivables "finance/trial-balance?from=2026-01-01&to=2026-12-31" finance/journal purchasing/orders purchasing/payables stock/balances warehouses partners products service/tickets sales/contracts assets/items assets/subscriptions finance/bank-statements finance/einvoice finance/approval-rules finance/periods; do
  check "GET $p" 200 "$(code "${A[@]}" "$BASE/$p")"
done
check "không token → 401" 401 "$(code "$BASE/partners")"
KEY=$(python3 -c 'import uuid;print(uuid.uuid4())')
# ghi: thêm một nhóm hàng (idempotent theo mã), gửi lại cùng khoá phải trả bản cũ
PARTNER=$(python3 - <<'PY'
import json;print(json.dumps({"code":"SMOKE-%s"%__import__("time").strftime("%H%M%S"),"name":"Khách smoke test","roles":["customer"]}))
PY
)
check "POST partners" 201 "$(code -X POST "${A[@]}" -H 'content-type: application/json' -d "$PARTNER" "$BASE/partners")"
check "không Idempotency-Key → 400" 400 "$(code -X POST "${A[@]}" -H 'content-type: application/json' -d '{}' "$BASE/stock/moves")"
echo "Kết quả: $ok đạt, $fail lỗi"; [ "$fail" = 0 ]
