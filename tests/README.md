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

`bash tests/legacy/run_all.sh [suite ...]` runs each suite at 1512×822 and 390×844 and prints one line per run.
`pip install playwright && python -m playwright install chromium` first.
