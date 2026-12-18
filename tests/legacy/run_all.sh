#!/usr/bin/env bash
# Runs every legacy suite at desktop (1512×822) and phone (390×844) width and prints one summary line each.
# Usage: npm run build:single && bash tests/legacy/run_all.sh [suite ...]
# Suites listed in API_SUITES (erp_shell) need the API: with DATABASE_URL set they are delegated to run_http.sh, otherwise skipped.
cd "$(dirname "$0")"
suites=("$@")
[ ${#suites[@]} -eq 0 ] && suites=(erp_smoke erp_crm3 erp_leads erp_sales erp_finance erp_hr erp_inv erp_proc erp_proj erp_docs erp_assets erp_billing au_flow4 ac_flow2 ar_flow2)
fail=0
# suites that need the API server (a few checks talk to it): run through run_http.sh when DATABASE_URL is set, else skip
API_SUITES=" erp_shell "
for s in "${suites[@]}"; do
  case "$API_SUITES" in *" $s "*)
    if [ -n "${DATABASE_URL:-}" ]; then bash ./run_http.sh "$s" || fail=1; else echo "$s: skipped (needs the API: set DATABASE_URL to run it through run_http.sh)"; fi
    continue;;
  esac
  sizes=("1512 822" "390 844")
  # written for desktop only: clicks rows that the phone layout turns into cards
  [ "$s" = erp_sales ] && sizes=("1512 822")
  for size in "${sizes[@]}"; do
    extra=""; [ "$s" = ac_flow2 ] && extra="x"
    out=$(timeout 600 python3 "$s.py" $size $extra 2>&1)
    line=$(echo "$out" | grep -oE '[0-9]+/[0-9]+ passed' | tail -1)
    # older suites print only PASS/FAIL lines: count them
    if [ -z "$line" ] && echo "$out" | grep -q '^PASS'; then
      p=$(echo "$out" | grep -c '^PASS'); f=$(echo "$out" | grep -c '^FAIL')
      echo "$out" | grep -q Traceback || line="$p/$((p + f)) passed"
    fi
    echo "$s @ ${size%% *}: ${line:-no summary}"
    if [ -z "$line" ] || [ "$(echo "$line" | cut -d/ -f1)" != "$(echo "$line" | cut -d/ -f2 | cut -d' ' -f1)" ]; then
      fail=1; echo "$out" | grep -E '^FAIL|Error|Traceback' | head -8 | sed 's/^/    /'
    fi
  done
done
exit $fail
