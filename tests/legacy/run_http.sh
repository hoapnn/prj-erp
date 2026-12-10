#!/usr/bin/env bash
# Runs legacy suites against the real backend (adapter http): Sales and Finance of tenant vvs live in PostgreSQL.
# Needs: PostgreSQL with DATABASE_URL (role that owns the schema), server deps installed (cd server && npm ci).
# Usage: DATABASE_URL=postgres://erp:erp@localhost:5432/erp_dev bash tests/legacy/run_http.sh [suite ...]   (default: erp_sales erp_finance)
# Each run starts from a freshly seeded database (npm run seed), so the suites see the same data as the browser demo.
set -u
cd "$(dirname "$0")/../.."
: "${DATABASE_URL:?set DATABASE_URL}"
PORT=${ERP_API_PORT:-3000}
OUTDIR=${ERP_HTTP_DIST:-/tmp/dist-http}
VITE_ERP_API=http://127.0.0.1:$PORT VITE_ERP_API_TENANTS=vvs npx vite build --mode single --outDir "$OUTDIR" --emptyOutDir >/dev/null || exit 1
# real sign-in suite: a second build that sends the session token instead of the dev headers
OUTDIR_AUTH=${OUTDIR}-auth
case " $* " in *" erp_auth "*) VITE_ERP_AUTH=session VITE_ERP_API=http://127.0.0.1:$PORT VITE_ERP_API_TENANTS=vvs npx vite build --mode single --outDir "$OUTDIR_AUTH" --emptyOutDir >/dev/null || exit 1;; esac
(cd server && npm run -s migrate >/dev/null) || exit 1
(cd server && ERP_AUTH_DEV_TOKENS=1 ERP_TODAY=2026-11-23 ERP_CORS=null PORT=$PORT npx tsx src/server.ts > /tmp/erp-api.log 2>&1) &
API=$!
trap 'kill $API 2>/dev/null' EXIT
for i in $(seq 30); do curl -sf "http://127.0.0.1:$PORT/api/v1/health" >/dev/null && break; sleep 1; done
suites=("$@")
[ ${#suites[@]} -eq 0 ] && suites=(erp_sales erp_finance erp_master erp_purchasing erp_books erp_einvoice erp_auth erp_treasury erp_shell erp_returns erp_contracts erp_tickets)
fail=0
for s in "${suites[@]}"; do
  sizes=("1512 822" "390 844")
  [ "$s" = erp_sales ] && sizes=("1512 822") # written for the desktop table (see run_all.sh)
  for size in "${sizes[@]}"; do
    (cd server && npm run -s seed >/dev/null) || exit 1
    dir=$OUTDIR; [ "$s" = erp_auth ] && dir=$OUTDIR_AUTH
    out=$(cd tests/legacy && ERP_URL="file://$dir/index.html" timeout 600 python3 "$s.py" $size 2>&1)
    line=$(echo "$out" | grep -oE '[0-9]+/[0-9]+ passed' | tail -1)
    echo "$s @ ${size%% *} (http): ${line:-no summary}"
    if [ -z "$line" ] || [ "$(echo "$line" | cut -d/ -f1)" != "$(echo "$line" | cut -d/ -f2 | cut -d' ' -f1)" ]; then
      fail=1; echo "$out" | grep -E '^FAIL|Error|Traceback' | head -8 | sed 's/^/    /'
    fi
  done
done
exit $fail
