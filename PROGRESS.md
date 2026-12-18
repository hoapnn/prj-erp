# PROGRESS — Vạn Vật Số ERP

Repo: GitHub `hoapnn/prj-erp`, branch `vanvatso-erp` (one PR per step). Demo: `npm run build:single`; GitHub Pages workflow in `.github/workflows/pages.yml`.
Rules: no sub-agents unless asked. Report to the user in Vietnamese. Tests and CI: `tests/README.md`.
Resume: read `handoff.md`, this file and `git log --oneline | head`, continue from the first unchecked item.
History below is kept as written at the time; where it no longer matches the code, a "Correction" line says so.

## Key decisions
- SaaS multi-tenant. Platform console (Vạn Vật Số operators): tenants, module subscriptions, seats. Tenant switcher for operators only.
- Micro-frontend-ready: each module = folder with its own manifest + entry, can be built separately (`npm run build:module -- <id>`); shell loads static (demo) or remote (URL) modules.
- Router: own small hash router in platform (`#/<module>/<page>/<id>`). Data and module state: one zustand persist store per module and tenant; CRM keeps its reducer store.
  (Correction 29/11: TanStack Query was planned, never added. Paged data adapters come with the backend.)
- UI: CRM look is the standard. Shell = blue/purple (logo), CRM = emerald. Google-style waffle. Each module owns its topbar. No global Ctrl+K. Account page (Google-Account style) in the identity/admin layer. No PWA.
- Login: demo user picker. Invite-only. One org per user.
- Module order (done): Sales → Finance → HR → Inventory → Purchasing → Projects → Documents → Assets.

## Phase 0 — stabilise
- [x] Users page: dept select indentation, display name (full name + preferred name)
- [x] Org page check (au_flow 56/56)
- [x] CRM button gating by permission (ac_flow 37/37)
- [x] Verify roles (ava, lena, marcus, u-linh, u-vy, u-han, u-bao)

## Phase 1 — platform split
- [x] src/platform (registry, defineModule, router, access, events, store, tenants), src/ui, src/shell
- [x] src/modules/crm (own store per tenant), src/modules/admin; manifests; routes `#/crm/...`, old hashes redirect
- [x] scripts/check-boundaries.mjs (0 problems)
- [x] Micro-frontend builds: build:shared, build (host + @vvs/* import map), MODULE=x build:module; modules.remote.json (tested 11/11 over http)

## Phase 2 — shell
- [x] Login picker, ERP home (launcher + cross-module search), Google-style waffle, account page, shared notification bell
- [x] Platform console (tenants × modules × seats, open as admin), operator banner
- [x] Approvals inbox (Home "Approvals" card + each module's overview; shared `approvals` in the platform store)

Tests (now in `tests/legacy/`, use legacy_shim + window.__vvsDispatch, no reloads after writes):
erp_smoke.py 11/11 · ac_flow2.py x 37/37 · au_flow4.py 56/56 · ar_flow2.py 35/35

## Phase 3 — CRM complete as module
- [x] Partner directory (shared), Companies page, products, quotes (VAT, currency, print), discount approvals,
      business settings + numbering, admin Integrations slot, shared tasks/calendar, custom fields
- [x] erp_crm3.py 17/17, erp_cf.py
- [ ] CRM page strings → i18n (still open after the Vietnamese pass, see docs/I18N.md)
- [x] Reported; user said go (21:06)

## Then: Sales module

## Phase 4 — Sales module (in progress)
Design: modules/sales, zustand store per tenant (vvs-sales-v1:<tenant>), module messages via i18n addMessages.
Orders (DH-), deliveries (GH-) numbering from manifest sequences. Slots: crm.deal.actions (create order from
won deal / accepted quote), partner.detail.tabs. Listens crm.deal.won / crm.quote.accepted (handoffs).
- [x] platform: i18n addMessages, manifest sequences, new-module access migration, MODULES/permissions/roles (so-*)
- [x] sales store + seed orders
- [x] pages: dashboard, orders (+drawer, editor), deliveries, price list, customers; topbar
- [x] slots/events/search/badges; erp_sales.py 17/17; all suites green; published
- [x] Reported; user said ok to Finance (21:23)

## Phase 5 — Finance module (done)
Design: modules/finance, zustand store per tenant (vvs-finance-v1:<tenant>): invoices, payments, queue, terms.
Numbering HD-{YYYY}- (given on issue; drafts have none) and PT-{YYYY}- receipts. Roles keep ids finance-admin/
manager/member(Accountant)/viewer, scope all. Ava gets finance-viewer.
- [x] platform: manifest `services` (background listeners mounted for every licensed+enabled module, any user);
      Sales hand-over listeners moved to SalesService; saved module rows keep only licensed/enabled/seats;
      a module that becomes built counts as new (seed access); teal theme; fmtMoney shows cents only when needed
- [x] pages: overview (KPIs, ready-to-invoice queue, overdue, aging, latest payments), invoices (+drawer, editor,
      print, issue, void, delete draft), payments (+record), receivables (aging per customer, CSV, payment terms)
- [x] events: listens sales.order.delivered; publishes finance.invoice.issued/paid, finance.payment.recorded/deleted,
      finance.payments.snapshot (on mount and on finance.payments.request)
- [x] slots: partner.detail.tabs (Finance section, perm-filtered), sales.order.actions (invoice / create invoice)
- [x] CRM Commission page (decision 65): crm/commission.jsx service keeps payment facts (vvs-crm-commission-v1),
      rate 5% default + per rep, own-scope filtering
- [x] erp_finance.py 23/23 (desktop + 390), all suites green, MFE remote crm+sales+finance OK
- NEXT: report, propose HR (Q9 order: Sales → Finance → HR → Inventory), wait for ok

## Phase 6 — HR module (done)
Design: modules/hr, zustand store per tenant (vvs-hr-v1:<tenant>): profiles, leave, attendance, payroll runs, rules.
Employee records come from the shared user directory (one profile per user: salary, contract, dependants, bank).
Visibility: scope all = everyone, scope team = reporting line, otherwise self; pay only for HR (payroll edit) + the person.
- [x] platform: `approvers` on approvals (canDecide honours it), `approval/withdraw`, clay theme, hr roles
      (hr-admin / hr-manager / hr-lead / hr-member / hr-viewer / hr-self), team leads get hr-lead
- [x] pages: overview, employees (+drawer), leave (balances, approve/reject through the approvals inbox), attendance
      (check in/out), payroll (runs: draft → approval → paid, payslips, CSV, editable 2026 VN rules, My payslips)
- [x] HrService: seeds October run + attendance, creates approvals for pending leave, applies decisions; publishes hr.payroll.paid
- [x] payroll maths: BHXH/BHYT/BHTN, PIT, personal + dependant deductions, probation = no insurance
  (Correction 29/11: the code uses the 5-bracket PIT of law 109/2025/QH15, not 7 brackets.)
- [x] erp_hr.py 35/35 (1512 and 390); all earlier suites green; MFE build:all includes hr

## Phase 7 — Inventory module (done)
Design: modules/inventory, zustand store per tenant (vvs-inventory-v1:<tenant>): warehouses, items, documents (moves), issued order ids.
Stock is never typed in: it is the sum of posted documents (receipt, issue, transfer, count adjustment). Moving-average cost on receipts.
Numbering GR- (receipt), GI- (issue), GT- (transfer), KC- (count); sequence keys are prefixed `stock-` because `receipt` belongs to Finance.
- [x] platform: inventory built; PERMISSIONS.inventory gets a dashboard resource; INV_ROLES (admin/manager/member/viewer, scope all); Ava, Marcus, Minh, Trang get inventory-viewer
- [x] pages: overview (KPIs, reorder list, value by warehouse, latest documents), items (+drawer with stock per warehouse and history, editor),
      stock (warehouses + levels per warehouse), documents (receipt / issue / transfer modal, refuses issues without stock), stock counts (count a warehouse)
- [x] counts of 5 units or more on any line wait for approval (approval resource 'stock', kind 'stock.count'); decision posts or rejects the document
- [x] InventoryService: approval requests for pending counts; sales.order.delivered issues stock from the default warehouse (once per order); low-stock notifications; publishes inventory.stock.low
- [x] erp_inv.py 21/21 (1512 and 390); erp_hr 35/35, erp_finance 23/23, erp_sales 17/17, erp_smoke 11/11, erp_crm3 17/17, au_flow4 56/56, ac_flow2 37/37, ar_flow2 21/21
- [x] MFE: build:all includes inventory; remote load verified from dist
- Known gaps: no lot/serial tracking; no stock reservation for confirmed-but-undelivered orders

## Phase 8 — Purchasing module (done, 26/11/2026)
Design: modules/procurement (id `procurement`, theme plum), zustand store per tenant (vvs-procurement-v1:<tenant>): orders, requests, bills,
vendor terms, settings (approval limit), catalog (snapshot from Inventory), handled. Numbering PO-, PR-, HDM- (keys `po`, `po-request`, `po-bill`).
Vendors = suppliers in the shared partner directory. No imports between modules: Purchasing ↔ Inventory ↔ Finance talk through events.
- [x] platform: procurement built + enabled for vvs (10 seats) and licensed for anphu; PERMISSIONS.procurement (dashboard, requests, orders,
      receipts, bills, vendors, settings); PROC_ROLES admin / manager / member (Buyer) / requester (scope own) / viewer; finance gets `payables`;
      plum theme (hidden in CRM settings); LinesEditor takes `catalog` + `catalogKey` (PO lines point at Inventory items)
- [x] pages: overview (decide in place, expected deliveries, reorder suggestions from Inventory, spend by vendor), requests, purchase orders
      (+drawer, editor, receive, vendor bill, print, approval limit), vendors, vendor bills
- [x] approval limit: PO total (VAT incl., in org currency) ≥ limit waits (`ap-proc-<id>`, resource orders); requests always need approval
- [x] Inventory: listens procurement.receipt.posted → GR- receipt once per receipt (`received[]`), publishes inventory.receipt.posted and
      inventory.catalog.snapshot (on start, on request, on change). Fixed missing page padding on all Inventory pages.
- [x] Finance: Payables page (bills from Purchasing, PC- payment vouchers, aging by vendor, CSV); finance.bills.snapshot keeps Purchasing in step
- [x] erp_proc.py 54/54 (1512 and 390); earlier suites re-run green; build:all includes procurement
- Known gaps: no RFQ/vendor quotes, no returns to vendor, no multi-level approval (one limit), vendor price lists not kept

## Phase 9 — Projects module (done, 26/11/2026)
Design: modules/projects (id `projects`, theme violet), zustand store per tenant (vvs-projects-v1:<tenant>): projects, tasks, milestones,
time entries, timesheets (weekly, one per person × project), expenses, settings (default hourly cost), links (deals / orders / bills
received as events), handled, last opened project. Numbering DA- (key `project`); task keys come from the project key (NWS-12).
- [x] platform: projects built; PERMISSIONS.projects (dashboard, projects, tasks, timesheets, budget, settings); PROJ_ROLES admin / manager
      (scope all) / member (scope own = projects they are on, no money) / viewer; anphu licensed (Thảo admin, Quang manager, Dung + Tài members)
- [x] pages: overview (my tasks, health, timesheets to approve in place, milestones, won deals to start, hours by person), projects (cards,
      hourly cost setting), project (overview with client, deal and sales orders; tasks board with drag and drop + list; milestones; time;
      budget with expenses and vendor bills), my tasks, timesheets (week grid, entries, submit week, approvals)
- [x] timesheets: submit week → `ap-proj-<sheet>` (resource timesheets, approvers = project manager); manager's own hours approved on submit;
      rejected hours go back to draft; at most 24 h a day per person; submitted weeks are locked
- [x] costs: hours × member rate (or default rate) + expenses + linked vendor bills (net); revenue = linked sales orders (net); health
      off track when late / over budget, at risk when tasks are overdue or spend runs 25 points ahead of progress
- [x] CRM: CrmDealsService answers crm.deals.request with crm.deals.snapshot; Projects also follows crm.deal.created/moved/won and notifies on a win
- [x] Sales: SalesService publishes sales.orders.snapshot (start, request, change); a new order of a deal with a project is linked automatically
- [x] Purchasing: bills come from procurement.bills.snapshot / procurement.bill.recorded (no change to Purchasing)
- [x] erp_proj.py 60/60 (1512) and 59/59 (390); earlier suites re-run; build:all includes projects
- Known gaps: no Gantt/timeline, no task dependencies or sub-tasks, no comments/attachments on tasks, no billing of hours to the client

## Phase 10 — Documents module (done, 26/11/2026)
Design: modules/docs (id `docs`, theme graphite), zustand store per tenant (vvs-docs-v1:<tenant>): folders (tree, each with a share list),
documents (versions with file details only, tags, category, end date, links, share list, review, review history, activity, stars), links
(deals / orders / projects / employment contracts received as events), handled (expiry notices sent), last opened document. Numbering TL- (key `document`).
- [x] platform: docs built; PERMISSIONS.docs (dashboard, documents incl. `share`, folders, approvals); DOCS_ROLES admin / manager (scope department) / member / viewer
      (scope own); department heads are managers; anphu licensed (8 seats); `share` action added to the admin labels
- [x] access: a person sees a document when they own it, the role scope covers its owner, they are asked to review it, or it is shared with them
      (everyone, a department and its sub-departments, a role, a person; view or edit). Folders are shared the same way; new documents copy their folder's sharing
- [x] pages: overview (KPIs, reviews to decide in place, ending within 45 days, my documents in progress, recent, by category), library (folder tree / select on phones,
      filters, tag and linked-record filters, search, star), document (file, versions + restore, review, details, linked records, access, activity), reviews (waiting / asked / decided)
- [x] reviews: ask → `ap-docs-<doc>-v<n>` (resource approvals, approvers picked, default = nearest department head who can approve); a new version withdraws it;
      decision sets approved / "changes asked" and keeps the history; approved version is kept apart from the current one
- [x] links: customer or supplier (shared directory), CRM deal, project, sales order, employment contract (HR answers hr.contracts.request with type and end date only — never pay);
      links open the other module only when the person has access there
- [x] notices: owners are told once when a document ends within 45 days; people newly added to a share list are told
- [x] events: docs.document.created/shared/linked/approved/rejected/expiring/deleted, docs.version.added, docs.review.submitted; projects.projects.request/snapshot, hr.contracts.request/snapshot
- [x] erp_docs.py 57/57 (1512) and 56/56 (390); earlier suites re-run; build:all includes docs
- Known gaps: no file storage (details only), no preview, no e-signature, no comments on documents, no per-folder inheritance after creation, no retention rules


## Phase 11 — CRM leads and quarter home (done, 26/11/2026)
Ideas taken from a competitor review (features only, no look or labels copied). Lead fields live on the CRM contact record; the host tenant's demo
leads get their extra profile from `data/leads.js` (saved fields win). i18n namespace `crmLeads`.
- [x] Leads page (`#/crm/leads`): open / converted / disqualified, stage filter, search, progress bar, rating, owner; table and phone cards
- [x] Lead record (`#/crm/lead/<id>`): stage bar with progress ring (new, attempted, working, nurturing, qualified), Convert (prospect, partner, optional deal),
      Disqualify with reason and Reopen, Delete (blocked with deals or conversations; audit `contact.deleted`), several emails and mobiles, Do not call,
      address, source, rating, activity timeline (logged notes/calls/meetings/emails + CRM tasks + inbox SMS/chat; kind filter, search, sort, expand),
      Converted records tab, More information (description, owner, industry, annual revenue, employees, company phones, websites, last activity, created, updated)
- [x] This quarter (`#/crm/quarter`): deals won, new leads, opportunities closing, quotes sent; three lists
- [x] Contacts drawer: Do not call pill, Log call locked while it is on, Open lead record link
- [x] Sidebar: navs with more than 9 items use the compact rhythm when the window is shorter than they need; nav `children` highlight their parent
- [x] erp_leads.py 43/43 (1512 and 390); earlier suites re-run
- Not done (proposals in the PR): service tickets, competitors/partners on deals, marketing campaigns, sales contracts, BPMN/automation builder,
  custom objects and role layouts, business-card scan with AI, create order from Inbox


## Phase 12 — Tenant billing and the VVS portal (done, 26/11/2026)
Design: section 3.9 of `ERP-VVS-DB_Plan_v2.md`. Frontend with a mock adapter (no backend). Billing data is a platform slice `state.vvs`
(`platform/data/vvs.js`), pure logic in `platform/billing.js`, scheduled work in `BillingJobs` (idempotent, runs as of the billing date `vvs.asOf`).
- [x] Plans and seats: price book per plan × module (VND per seat per month, VAT 10%), yearly = 10 months, coupons, trial 30 days (reminders 7 and 1 day before)
- [x] Subscriptions: one per organization (trial, active, past_due, suspended); new organizations start on a trial; seat or module changes in a period are prorated
      onto the next invoice (`vvs.changes`); tenant requests (module, seats, plan, period) — more seats apply at once, the rest wait for VVS
- [x] VVS invoices to tenants: own numbering `VVS-YYYY-00001` (not the tenant's `takeCode`), unique key `inv-<tenant>-<period start>`, mock e-invoice code;
      payments (bank transfer with VietQR picture + transfer note, test gateway, recorded by VVS billing); reminders at 3, 7, 14 days late
- [x] Suspension: 30 days late → tenant read-only (`access.can` allows only view/export; banner; people can still sign in and pay); paid → restored;
      VVS can give 7 days' grace or suspend/reactivate by hand
- [x] VVS portal (`#/portal`, module `portal`, operator only): overview (MRR, ARR, overdue, trials ending, to-do), organizations, organization page (profile, plan,
      licences and seats, invoices, history, support session with reason and time limit, suspend), plans & prices, subscriptions + requests + changes,
      invoices, on-premise licences (signed key), VVS staff (owner / billing / support), system (billing date and jobs, rules, gateways, clusters, feedback),
      operations audit (CSV)
- [x] Tenant side: Administration → Plan & billing (`#/admin/billing`): plan, cost per seat, invoices, pay, requests, history; Console shows MRR and opens the portal
- [x] erp_billing.py 56/56 (1512 and 390); earlier suites re-run
- Not done (needs the backend, G2): real VietQR from the bank, VNPay/MoMo, real e-invoice provider, server-side read-only enforcement, payment matching from bank statements

## Phase 13 — Assets module (done, 26/11/2026)
Design: modules/assets (id `assets`, theme lagoon), zustand store per tenant (vvs-assets-v1:<tenant>): categories (kind fixed / tool / subscription,
Circular 200 account, default months), assets (fixed assets and tools, one record per piece, holder, location, department, condition, warranty,
plan {start, months, residual}, disposal, history), subscriptions (monthly or yearly, flat or per seat, seats and who holds them, renewal date,
auto-renew, notice days, paid periods, history), handovers (issue / transfer / return records), maintenance, stock counts, requests, period
closes (runs), settings (capitalisation threshold, reminder windows, asset keeper, locations, selling departments, postedThrough), records from
other modules (vendor bills with lines, employment contracts, documents linked to assets), handled reminders. Pure rules in `assets/logic.js`.
Numbering: TS- `asset`, TB- `asset-sub`, BBBG- `asset-handover`, BBTH- `asset-return`, YCTS- `asset-request`, TLTS- `asset-disposal`,
KKTS- `asset-count`, BTTS- `asset-maint`, KHTS- `asset-dep`.
- [x] platform: assets built (30 seats, enterprise price 250,000/seat); PERMISSIONS.assets; ASSET_ROLES admin / manager / accountant (all),
      lead (department), member (own, default for everyone), viewer; IT and operations admins, warehouse lead manager, accountants, department heads leads
- [x] register: fixed asset at or above the threshold (vvs 1,200 USD, VND tenants 30,000,000), tools below (several pieces at once, one code each),
      unique serials, cost and plan locked once a month is posted; register from vendor bill lines recorded in Purchasing (asset or subscription)
- [x] people: hand over / transfer (BBBG-, the receiver confirms), take back (BBTH-, condition, place), shared equipment placed in a location,
      people leaving (HR contract ends within 30 days, or suspended): keeper told once, `assets.return.due`, "take everything back" (assets and seats)
- [x] subscriptions: monthly / yearly, flat / per seat, seats given and taken back (full = refused), renew (records a paid period), cancel at renewal
      and take it back; the service job records auto-renewals, expires manual ones that passed their date, ends cancelled ones; owner reminded
      `notice` days before (once), told when one ended
- [x] requests: an employee asks for equipment or a seat → `ap-asset-req-<id>` to the nearest department head who can approve → approved ones
      are handed out by an asset manager (asset from stock or a seat)
- [x] disposals: sale / scrap / donation / write-off with reason → `ap-asset-disp-<id>` to people with disposals.approve (not the requester);
      approved = disposed with book value, gain or loss and entries (811 / 711 / 214x / 211x), sent to Finance; withdraw; held assets must come back first
- [x] maintenance and warranty: schedule, start (asset in repair), finish with cost and next visit; warranty and visit reminders to the asset keeper
- [x] stock counts (KKTS-): per location, found with condition / missing; closing can mark missing items lost; lost items can be found again
- [x] period close (KHTS-): straight-line depreciation of fixed assets (last month takes the rounding), tool allocation (242), subscription costs
      (yearly prepaid 242 spread over 12 months, monthly 331); 641x for selling departments, 642x for the rest; posted once and in order,
      not past the current month, not while a disposal dated in the month waits; the latest can be reopened unless a later disposal used its book value; CSV per close; sent to Finance (`assets.period.posted/reopened`)
- [x] reports + CSV: register by category, by department, subscription spend, disposals, next 12 months forecast; settings and categories
- [x] links: Purchasing bill facts now carry their lines; Documents can link a document to an asset (`asset` link type, `assets.assets.request/snapshot`,
      `docs.assets.request/snapshot`, `docs.document.unlinked`); Finance overview shows "Asset costs" from `assets.journal.snapshot`
- [x] erp_assets.py 87/87 (1512 and 390); earlier suites re-run
- Not done: VI/ZH strings (EN through `t()` like the other modules), a real general ledger in Finance (entries are shown, not booked; a
  subscription bought through a vendor bill is also a payable there), purchase requests raised automatically for renewals, barcode / QR labels,
  revaluation and partial disposal, asset photos

## Phase 14 — Hardening (in progress, from 29/11/2026)
No new modules. Order: tests + CI → docs match the code → one demo clock → Vietnamese translation → double-entry ledger with
TT200/TT133 charts of accounts (pure logic + tests) → e-invoice adapter design → backend for Sales → Invoice → Payment (DB plan v2).
- [x] Tests in the repo + CI (PR #9): pure rules moved to `ui/lines.js`, `finance/logic.js`, `inventory/logic.js`; Vitest unit tests;
      Playwright JS smoke + sweep of every page at 1512 and 390; ESLint; legacy Python suites in `tests/legacy/`; `.github/workflows/ci.yml`.
      Bug found and fixed: years of service missed the anniversary day (leave entitlement one day short).
- [x] One demo clock (PR #10): `platform/clock.js` names the demo day; helpers `TODAY_ISO`, `QUARTER_START/END`, `demoAt`, `demoNow`;
      HR check-in uses the demo clock; a unit test blocks hard-coded demo dates outside seed data.
- [x] Docs match the code: handoff, README, spec, structure, memory, this file.
- [x] Vietnamese translation (PR #12): `vi` for every platform namespace and every module (`messages.vi.js`); language picker on
      (Account → Preferences, ZH still disabled); `format.js` day names follow the language (`T2, 23/11`); unit test keeps
      EN/VI keys and `{placeholders}` in step; E2E opens every page in Vietnamese at 1512 and 390 with no missing key.
      Gaps the sweep found and fixed (missing in EN too): numbering kinds, CRM role resources, audit sentences, portal module name.
- [x] Ledger + charts of accounts (PR #13): `platform/accounting/` with TT200 and TT133 charts (levels 1–3), TT200→TT133 map,
      double-entry posting with period lock and reversals, trial balance, account ledger, period-end closing to 911/4212,
      bridge from the module {debit, credit, amount} pairs. Pure logic, no screen yet. See docs/ACCOUNTING.md.
- [x] E-invoice adapter design (PR #14): docs/EINVOICE.md; `platform/einvoice/` with the standard draft (NĐ123/TT78 checks:
      template, series, tax codes, totals by VAT rate, amount in Vietnamese words), the adapter contract, shared error codes,
      retry schedule, an in-memory mock adapter (numbers, lookup code, XML) and the background job step. 27 unit tests.
- [x] Backend first slice (PR #15): `server/` (Fastify + TypeScript + PostgreSQL 16 with RLS): orders, deliveries, invoice queue,
      invoices, receipts, receivables; server-side numbering, idempotency keys, optimistic locking, outbox + consumer.
      16 tests on a real PostgreSQL (flow, tenant isolation, concurrent numbering, API); CI job with a postgres service.
- [ ] Frontend `http` adapter for Sales and Finance; legacy suites against the API

## Sitemap v3 missing features (2026-12-10, stacked PRs into vanvatso-erp, P0 → P1 → P2)
- [x] PR A, accounting screens (P0, tenant on the API): chart of accounts (add detail account, stop/resume), manual journal
      (draft → post → reverse, migration 0020 `journal_draft`), ledger with running balance, trial balance by level + CSV,
      financial statements (balance sheet, income statement, indirect cash flow; pure `platform/accounting/statements.js`),
      fiscal years and periods (create, close in order, reopen with reason; close refuses while manual drafts remain).
      New finance resources `ledger`, `accounts`, `periods`. Server 206 tests, `tests/legacy/erp_books.py` 18/18 at both widths.
      Not in this PR: statement labels are Vietnamese in every locale; cash flow is the indirect short form.
- [x] PR B, e-invoice inbox, tax rates, Import Center (P0): inbox of every submission (all/queued/issued/failed/replaced), retry
      creates a new submission (`:rN` key, failed ones stay immutable), provider configs (several providers, default per purpose),
      error notices 04/SS-HĐĐT, replacement and adjustment invoices (replace / adjust up / down / info) as drafts then issue;
      tax rates by effective date (shared legal list read-only, own rows closed never edited); Import Center 5-step wizard
      (partner, product, opening balance from CSV: template, per-row check, dry run, commit, re-import skips duplicates, file
      sha256 blocks the same file twice). New finance resources `einvoice`, `taxes`, `imports`. Server 211 tests, vitest 197,
      `tests/legacy/erp_einvoice.py` 17/17 at both widths.
      Not in this PR: only the `mock` provider has an adapter; `tax_rate` is not yet read by `priceLine`; the successor route is
      `einvoice/successor` (params), not the sitemap path.
- [x] PR C, real sign-in and roles on the server (P0, migration 0021): scrypt passwords, session tokens (only SHA-256 stored;
      12 h absolute, 2 h idle, revoked on logout/password change/disable), lockout after 5 wrong tries for 15 min, invite and
      forgot/reset links (single use; sent through the outbox event `auth.token.issued`, shown only with ERP_AUTH_DEV_TOKENS=1),
      TOTP two-step verification, SSO bridge (HMAC-signed assertion with ERP_SSO_SECRET), user admin API (invite, role per module,
      disable, reset MFA; role changes apply on the next request). Pure policy `src/platform/auth/policy.js`.
      Frontend (build with VITE_ERP_AUTH=session): real sign-in form with code step, forgot/reset/activation by link, Account →
      Security panel (MFA, change password, sessions), Admin → "Users and roles (server)", expired session returns to sign-in.
      Server 223 tests, vitest 202, `tests/legacy/erp_auth.py` 18/18 at both widths.
      Not in this PR: no mail service (links go to the outbox), no real OIDC code exchange (bridge only), users invited on the
      server are not yet created in the browser workspace store (sign-in says so), dev header sign-in stays for demos.
- [x] PR D, bank reconciliation, exchange rates, entities and branches (P1, migration 0022): bank accounts (add, stop, default),
      CSV statement import (columns detected from Vietnamese or English headers by `platform/bank/csvMap.js`, closing balance
      suggested, same file refused), per-line matching with scored suggestions (receipt by number/amount/date, invoice → create
      receipt), undo with a reason (reversing row); exchange rates list, manual rate with reason (manager), fetch log; legal
      entities and branches (add, stop/resume; default entity and head office stay; branch tax code must extend the entity's).
      New finance resources `bank`, `fx`, `org`. Server 227 tests, vitest 204, `tests/legacy/erp_treasury.py` 23/23 at both widths.
      Not in this PR: money-out lines match only through journal entries (no UI yet), no bank-feed API (CSV only), analytic
      dimensions screen, branch pick on documents.
- [x] PR E, shell error screens, approvals, printed documents (P1, migration 0023): unknown address → "Page not found" screen,
      a module that is off / not licensed / without a role → module-off screen, API unreachable → api-down card with Retry.
      Approvals engine on the server: rules (`approval_rule` + steps: person, role, line manager, department head, quorum) now
      enforced at four gates (issue invoice, void issued invoice, post a manual entry, reopen a period). A gated action
      saves a request and returns `{ approvalRequired }` (HTTP 200, nothing changes); once approved, the sender repeats the
      action and the request is marked used. The sender cannot approve; reject needs a reason; decisions are append-only.
      Only signed-in people are gated (system consumers and seeds pass). Screen "Approvals" (waiting for me / sent by me / all /
      rules) in Finance, new resource `approvals`. Printed A4 documents (invoice, receipt per payment, journal entry) with amount
      in words and signature boxes, pure `platform/books/printDocs.js`. Server 232 tests, vitest 207,
      `tests/legacy/erp_shell.py` 18/18 at both widths.
      Not in this PR: gates on sales orders / purchase orders / credit limit, delegation of approvals, notification when a
      request is waiting, printing of server invoices from the E-invoice screen.
- [x] PR F, assets on the ledger (P1, migration 0024, server only): buying an asset posts Dr 211x/213x (or 242) + Dr 1331 /
      Cr 331 (with the supplier), 112 or 111 (`POST /assets/items/:id/acquire`, once per asset); registering an asset already in
      use takes opening accumulated depreciation and posts Dr cost / Cr 2141 (2143) / Cr the opening-equity account the user
      picks; the depreciation run then spreads only the remaining value, and disposal uses opening + posted depreciation.
      Pure `assetAcquisitionLines` / `assetOpeningLines`. Server tests in `assetledger.test.ts`.
      Not in this PR: screens (the Assets screen on the API is in #35, still open), link to a purchase order or vendor bill,
      maintenance and subscriptions on the server, expense account by department (627/641/642).
- [x] PR H, sales return / credit note (P1, migration 0025): `sales_return` (draft → received → credited, or cancelled) against an
      issued invoice; quantity capped at sold minus already returned. "Receive" puts goods back into stock at the latest issue
      cost and posts Dr 156 / Cr 632 (stock_gl); "Credit" raises an adjust-down draft through the invoice successor flow (only for
      invoices already sent to CQT, otherwise cancel and re-issue). Screen Sales → Returns, resource `returns`. Server 240 tests,
      `tests/legacy/erp_returns.py` 7/7 at both widths.
      Not in this PR: purchase return (own PR, must tie into vendor-bill balances), refund payment, return of non-stock services.
- [x] PR G, Assets screen: ledger actions (P1): "Record purchase" on an asset (source: on credit / bank / cash, supplier, input VAT,
      date) and opening balance fields on "Register asset" (accumulated depreciation, cut-off date, opening equity account, next
      depreciation month, months left); the drawer shows whether the asset is on the ledger. `erp_purchasing.py` 15/15 at both widths.
- [x] PR I, purchase return (P1, migration 0026): `purchase_return` against a vendor bill; goods go out of stock (issue move, counter
      account 3388) and the entry is Dr 331 / Cr 3388 (156 when stock_gl is off) or expense / Cr 1331, pure `purchaseReturnLines`
      (the bill entry reversed). `vendor_bill.returned`; amount owed = total − paid − returned, payables and pay() follow.
      Limits: a return cannot exceed the amount still owed (refund from a supplier of an already paid bill is not supported);
      quantity capped per bill line. Bill drawer has "Return goods". Server 244 tests, `erp_purchasing` 16/16 at both widths.
      Not in this PR: supplier refund, debit-note document for the supplier, return against a bill-less receipt.
- [x] PR J, BHXH profile + declaration data (P1): employee profile gets social-insurance book no., insured salary (empty = base salary;
      payslip insurance base, capped as before), registration date, health card no., clinic. Payroll run exports insurance
      (per person, employee + employer parts) and personal income tax CSV; pure `hr/data/declare.js`. Finance → "VAT declaration data"
      (`GET /finance/vat-data?period=`): sales invoices with adjustments, supplier bills less purchase returns, VAT payable; CSV export.
      CSV only, no XML for the tax office (decision D2). Server 245 tests, vitest 217, `erp_hr` 38/38 and `erp_returns` 10/10 at both widths.
      Not in this PR: HR on the server, quarterly VAT split, sales/purchase ledger forms in the official layout.
- [x] PR K, asset maintenance on the server (P1, migration 0027): `asset_maintenance` (scheduled → in progress → done / cancelled,
      append-only history, DB guard on transitions). Completing with a cost posts Dr 6427 (+ 1331) / Cr 331, 112 or 111; the
      next visit is planned in one step (repair/warranty → inspection, preventive stays). `?dueDays=N` lists what is due or overdue
      (reminders). Tab "Maintenance" in Assets on the API. Server +4 tests, `erp_purchasing` 20/20 at both widths.
      Not in this PR: subscriptions on the server, expense by department (627/641/642), changing the asset status to "in repair".
- [x] PR L, sales contracts (P2, migration 0028): `sales_contract` (draft → active → terminated / expired), lines, one billing row per
      period (unique, so a period is never invoiced twice). Pure schedule `platform/contracts/schedule.js` (month, quarter, year;
      month-end clamping; periods counted from the start date so they do not drift). "Invoice due periods" and "run all due"
      create DRAFT invoices (sales manager allowed without finance rights; issuing stays with finance and its approval). Renew,
      terminate with a reason, auto-renew for a year, expire when the periods run out. Screen Sales → Contracts.
      Server +4 tests, vitest 225, `erp_contracts` 7/7 at both widths.
      Not in this PR: from a won deal or accepted quote, price changes mid-contract, proration of a first partial period, scheduled auto-run (the run is a button).
- [x] PR M, service tickets (P2, migration 0029): `service_ticket` + append-only comments; priority sets the due time (urgent 4 h, high 8 h,
      normal 24 h, low 72 h; pure `platform/service/sla.js`: ok / at risk / breached / met / missed); assign, public reply (first
      reply stamps the first response) or internal note, start, resolve (needs a note), reopen, close (final). Optional customer
      contract link and Inbox reference. Screen Sales → Service tickets with a conversation drawer.
      Server +4 tests, vitest unit +5, `erp_tickets` 8/8 at both widths.
      Not in this PR: SLA in business hours, email in/out, the CRM module's own screens (CRM stays local), auto-assign rules.
- [x] PR N, notification center (P2, front end only): page `#/notifications` (shell) with the full history, unread filter, module filter,
      open / mark read, and Preferences: per kind of event (deals, tasks, approvals, billing, renewals, maintenance …) an in-app and an
      email switch, saved in the person's preferences. Switching a kind off in-app hides it from the bell, its unread count and the
      page. The bell has a "See all" link. `erp_shell` 22/22 at both widths; erp_smoke, erp_crm3, erp_hr re-run green.
      Not in this PR: sending email (the choice is saved, real sending needs an email service), push, per-module rules for who is told.
- [x] PR O, new-organization wizard (P2, front end): `#/console/new` (and the Console "New" button) opens a 4-step wizard: organization + first
      admin → plan and modules → books (chart TT99/TT200/TT133, default TT99 per E1; fiscal year mandatory per E5, start month) →
      legal entity (name, tax code) and first branch. Rules are pure in `platform/tenant/setup.js`; the choice is stored on the tenant
      record (`tenant.setup`). `erp_wizard` 9/9 at both widths, vitest unit +5.
      Not in this PR: creating the tenant on the server (no endpoint; tenants are still created by `create_tenant` SQL), sending the invitation email.
- [x] PR P, asset subscriptions (migration 0030, option A decided by Hòa): a subscription is a chain of paid terms. Each term becomes a
      "tool" asset in category SUB and is acquired Dr 242 (+ 1331) / Cr 331, 112 or 111, then amortised monthly to 6423 by the existing
      amortisation run. Renew (new term, price can change), auto-renew expired subscriptions (button / `renew-due`), stop renewing
      (what was paid keeps amortising, no refund on the books), reminders with `?dueDays=N`. Pure date rules in `platform/assets/subscription.js`.
      Screen Assets → Subscriptions. Server +6 tests (264), vitest unit +4, `erp_purchasing` 24/24 at both widths.
      Not in this PR: refund on early cancellation, proration of a partial first month, scheduled auto-run (button).

## After PR P (#52 → #65, 10–18/12/2026), summary written 18/12
- [x] #52 server: deploy runbook (Ubuntu, systemd, nginx, smoke.sh), session auth by default in production, full demo seed (tenant anphu), OpenAPI + drift test
- [x] `npm run dev:full`: embedded PostgreSQL + migrate + seed + API + web in one command
- [x] #53–#62 reports and CSV export in every module (Sales, Finance, HR, Inventory, Purchasing, Projects, Docs), access review page (Admin), portal revenue report, Home business pulse
- [x] #63 refresh tokens (rotation, reuse detection) + CRM API for mobile (migration 0032)
- [x] #64 HR, Projects, Documents API for mobile (migration 0033)
- [x] #65 8 operations modules from the ERP blueprint: Production (BOM, routing, MRP/CRP, orders, OEE), Quality (AQL, quarantine, NCR/CAPA, SPC),
      Maintenance (EAM, PM, IoT rules), Service (field service, warranty/AMC, dispatch), Logistics (WMS lots, FEFO, TMS, e-POD), Marketing (consent,
      scoring, campaigns, ROI), Insight (BI, forecast, anomalies), Controlling (budgets, allocation, CO-PA); Admin master-data quality; event wiring
      with the old modules; record tables on the server (migration 0034) with browser sync; zh dictionaries. E2E flows: production, quality, insight, admin-mdm.
- Uncommitted on 18/12: `server/src/stubs/lucide-react.ts` adds the icons of the new modules (vitest aliases lucide-react to this stub).

- [x] 18/12 production ledger (migration 0035): a finished production order posts Dr 154 / Cr 152 (material issued), Dr 154 / Cr 3388 (conversion at work-centre rates),
      Dr 155 / Cr 154 (standard cost × good quantity), the gap to actual goes to 632 (over standard: Dr 632, saving: Cr 632). One entry per order, reversible once.
      API `POST /api/v1/ops/production/orders/:id/post-ledger | reverse-ledger`, `GET …/ledger`; pure `productionOrderLines` in `platform/accounting/posting.js`;
      finance manager only. Server 314 tests (38 files), vitest posting +3. Not done: button in the Production screen, Controlling postings (internal cost-centre
      accounting, not general ledger), field-service billing to the ledger, stock moves on the server for production receipts.
- [x] 18/12 anphu now has the 8 operations modules on the server (Vietnamese names, anphu people), `seedOpsVietnam`. E2E flows for maintenance, service, logistics,
      marketing, controlling already existed (an earlier note here said they were missing: wrong); all 10 pass at 1512 and 390. Smoke test 27/27 against the API in session mode.
- [x] 18/12 `main` merged with `vanvatso-erp` (unrelated histories; backup tag `backup/main-before-merge-2026-12-18`).
- [x] 18/12 Dark mode in the app: `platform/scheme.js` (light | dark | system, default light, saved in `vvs-scheme`), Tailwind neutrals are CSS variables, dark overrides at the end of `src/index.css` (the block between the BEGIN/END markers is generated by `node scripts/gen-dark-colors.mjs` from the `bg-[#hex]`/`text-[#hex]` classes: rerun it after adding literal colours), accent scale flips in `applyTheme`. Toggle: sidebar footer, account menu, Account → Preferences → Appearance. Tests: `tests/unit/scheme.test.js`, `tests/e2e/dark-mode.spec.js`.
- [x] 18/12 User guide `docs/user-guide/index.html`: 19 modules, VI/EN/ZH (`content-zh.js` overlays the VI/EN data by position, so keep page and task order in step), light/dark toggle, 60 screenshots in `img/`.
- [x] 18/12 Event log (migrations 0036-0037): `event_log` partitioned by month, written in batches by `platform/eventlog.ts` + hook `eventlog-hook.ts` (every API request, sign-in, view/export, error; list views aggregated per minute; secrets dropped, salary/bank/tax masked by `redact.ts`), optional raw JSONL in `ERP_LOG_DIR`, archived after 12 months by daily maintenance. Viewer: Admin → Event log (own organization) and Portal → Platform event log (`ERP_PLATFORM_TENANT`, default vvs); alerts for repeated failed sign-ins, bulk deletes, 5xx spikes; before/after of CRM/HR/project/doc record edits; browser errors and exports reported by `UiEventReporter`. Update a live demo with `bash server/deploy/update-demo.sh`.

## Next (18/12, in order)
1. Deploy the demo at erp.vanvatso.vn with Cloudflare Tunnel (guide artifact), then run `smoke.sh` and a click-through on the real URL.
2. Decide which `anphu` is canonical (web "An Phú Foods" vs server "Công ty CP An Phú"); then write the web-matching seed and add `anphu` to `VITE_ERP_API_TENANTS`. Until then the web uses the API for `vvs` only.
3. Production screen: button "Post to ledger" on a finished order (calls the new endpoint, shows the entry), then the same for Service billing and Controlling if accounting wants them in the ledger.
4. Integrations still mocked: mail service (invites, resets, notification email), real e-invoice provider, VietQR/VNPay/MoMo, OIDC code exchange.
5. Server endpoints still missing: create tenant (wizard is front end only), scheduled jobs for contract invoicing and subscription renewals (buttons today).
6. Approvals: gates on sales orders, purchase orders, credit limit; delegation; notify the approver.
7. Smaller: CRM hard-coded strings → i18n, zh for the older modules, Tết and adjacent holidays in `HOLIDAYS`, enable GitHub Pages.
