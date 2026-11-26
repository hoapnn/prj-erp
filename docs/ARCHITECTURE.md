# Vạn Vật Số ERP — architecture

```
src/
  shell/      ERP shell: sign-in, Home, Account, Console (operators), waffle, notification bell, layout
  platform/   shared core: store (tenants, directory, master data, approvals, tasks, notifications),
              registry (module manifests), router (#/<module>/<page>/<id>), events, access, i18n, format
  ui/         shared UI kit (Button, Modal, Drawer, Toasts, charts…)
  modules/    one folder per module, each with manifest.jsx (contract: platform/contracts.ts)
    crm/      CRM: own store per tenant (contacts, deals, quotes, inbox); tasks/calendar live in the platform
    sales/    Sales: zustand store per tenant; orders, deliveries, price list; listens to crm.deal.won /
              crm.quote.accepted; adds 'Create sales order' to CRM deals and orders to company records
    admin/    Administration: users, org, roles, licences, business settings, integrations, security, audit
```

Rules (checked by `npm run check`): a module never imports another module; platform and ui never import
modules or the shell; the shell imports only manifests. Modules talk through:
- **events** (`platform/events.js`): `crm.deal.won`, `crm.quote.accepted`, `platform.approval.decided`…
- **Inventory additions**: listens `sales.order.delivered` (issues stock once per order) and `platform.approval.decided` (applies or rejects a stock count); publishes `inventory.stock.low`. Stock counts over the threshold request approval (module `inventory`, resource `stock`, kind `stock.count`). Sequence keys are prefixed `stock-` to avoid clashing with Finance's `receipt`.
- **HR additions**: `hr.payroll.paid` event; approvals may carry `approvers` (restricts who can decide) and can be withdrawn (`approval/withdraw`, silent). HR leave and payroll runs both go through the shared approvals inbox.
- **slots** (`manifest.slots`): `partner.detail.tabs`, `crm.deal.actions`, `admin.integrations`…
- **shared data** in the platform store: partners, products, business settings, numbering, approvals, tasks.

Multi-tenant: each tenant has its own directory and master data; module stores persist per tenant
(`vvs-crm-v2:<tenant>`). Vạn Vật Số operators manage tenants and licences in the Console.

Builds: `build:single` (artifact demo, one file) · `build:shared` + `build` (micro-frontend host with an import
map for React and `@vvs/platform/*`, `@vvs/ui/*`) · `MODULE=crm npm run build:module` (separately deployable
module). The host loads remote modules listed in `modules.remote.json`.

## Background services (manifest.services)
Components listed in a manifest's `services` are mounted by the shell for every module the organization has
licensed and switched on, whoever is signed in (their Provider only mounts for people with a role). Cross-module
events are handled there so none are missed: SalesService (CRM hand-overs), FinanceService (delivered orders,
payment snapshots), CommissionService in the CRM (payments from Finance). In production these are server-side
event handlers with the same event names.

## Finance events
- listens `sales.order.delivered` → ready-to-invoice queue + notification
- publishes `finance.invoice.issued`, `finance.invoice.paid`, `finance.payment.recorded` {payment: {id, number, date,
  amount, currency, company, invoice, invoiceNumber, owner, deal, net}}, `finance.payment.deleted`,
  `finance.payments.snapshot` (answer to `finance.payments.request`)
