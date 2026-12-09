# Tests

| Layer | Where | Run | In CI |
|---|---|---|---|
| Lint (undefined names, hook order) | `eslint.config.js` | `npm run lint` | yes |
| Module boundaries | `scripts/check-boundaries.mjs` | `npm run check` | yes |
| Unit — pure business rules (payroll and PIT, depreciation, subscriptions, moving average cost, invoice lines and balances, tenant billing) | `tests/unit/*.test.js` (Vitest) | `npm test` | yes |
| E2E smoke — sign in, console, every page of every module at 1512 and 390 px, no console errors, no sideways scroll | `tests/e2e/*.spec.js` (Playwright) | `npm run build:single && npm run test:e2e` | yes |
| Legacy E2E — the long per-module suites written while building each module | `tests/legacy/*.py` (Python Playwright) | `npm run build:single && npm run test:legacy` | on demand (Actions → CI → Run workflow → legacy) |

## Unit tests
Pure rules live in plain `.js` files with no React or storage, so the backend can reuse them:
`modules/hr/data/calc.js`, `modules/assets/logic.js`, `modules/inventory/logic.js`, `modules/finance/logic.js`, `ui/lines.js`,
`platform/billing.js`. New money or tax logic goes in such a file with a test next to the others.

## E2E (Playwright, JavaScript)
`playwright.config.js` starts `vite preview` on `dist-single/` (port 4179) unless `ERP_URL` points at a running build.
Tests change data through `window.__vvsDispatch(...)` (the platform store), never by writing localStorage and reloading.

## Legacy suites (Python)
Copied from the build sessions' tool folder; only the suites that test the current ERP are kept (debug and CRM-era
scripts were dropped). `tests/legacy/legacy_env.py` sets where they look:
- `ERP_URL` — default `file://<repo>/dist-single/index.html`
- `ERP_OUT` — screenshots, default `tests/legacy/out/` (git-ignored)
- `PW_CHROMIUM` — a Chromium binary to use instead of Playwright's own

`bash tests/legacy/run_http.sh [suite ...]` (or `npm run test:legacy:http`) runs suites against the real backend: it builds with
`VITE_ERP_API`, starts `server/` on PostgreSQL (`DATABASE_URL`) and reseeds before every run. Last run 08/12/2026:
erp_sales 17/17 (1512), erp_finance 23/23 (1512 and 390), erp_master 12/12 (1512 and 390: partners, products and price lists, warehouses and stock, only visible to server-backed tenants); the e2e smoke (every page at 1512 and 390) also passes on that build.

`bash tests/legacy/run_all.sh [suite ...]` runs each suite at 1512×822 and 390×844 and prints one line per run.
`pip install playwright && python -m playwright install chromium` first.
`erp_sales` runs at 1512 only (it was written for the desktop table). Suites that print no `N/M passed` line are
counted from their `PASS`/`FAIL` lines.

### Last full run (29/11/2026, branch of PR #9 to #12, English interface)
| Suite | 1512 | 390 |
|---|---|---|
| erp_smoke | 11/11 | 11/11 |
| erp_crm3 | 17/17 | 17/17 |
| erp_leads | 43/43 | 43/43 |
| erp_sales | 17/17 | — |
| erp_finance | 23/23 | 23/23 |
| erp_hr | 35/35 | 35/35 |
| erp_inv | 21/21 | 21/21 |
| erp_proc | 54/54 | 54/54 |
| erp_proj | 60/60 | 59/59 |
| erp_docs | 57/57 | 56/56 |
| erp_assets | 87/87 | 87/87 |
| erp_billing | 56/56 | 56/56 |
| au_flow4 | 56/56 | 55/55 |
| ac_flow2 | 37/37 | 37/37 |
| ar_flow2 | 35/35 | 33/33 |
