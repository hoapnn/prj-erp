#!/usr/bin/env bash
# Runs every legacy suite at desktop (1512×822) and phone (390×844) width and prints one summary line each.
# Usage: npm run build:single && bash tests/legacy/run_all.sh [suite ...]
cd "$(dirname "$0")"
suites=("$@")
[ ${#suites[@]} -eq 0 ] && suites=(erp_smoke erp_crm3 erp_leads erp_sales erp_finance erp_hr erp_inv erp_proc erp_proj erp_docs erp_assets erp_billing au_flow4 ac_flow2 ar_flow2)
fail=0
for s in "${suites[@]}"; do
  for size in "1512 822" "390 844"; do
    extra=""; [ "$s" = ac_flow2 ] && extra="x"
    out=$(timeout 600 python3 "$s.py" $size $extra 2>&1)
    line=$(echo "$out" | grep -E '^[0-9]+/[0-9]+ passed' | tail -1)
    echo "$s @ ${size%% *}: ${line:-no summary}"
    if [ -z "$line" ] || [ "$(echo "$line" | cut -d/ -f1)" != "$(echo "$line" | cut -d/ -f2 | cut -d' ' -f1)" ]; then
      fail=1; echo "$out" | grep -E '^FAIL|Error|Traceback' | head -8 | sed 's/^/    /'
    fi
  done
done
exit $fail
