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
- **slots** (`manifest.slots`): `partner.detail.tabs`, `crm.deal.actions`, `admin.integrations`…
- **shared data** in the platform store: partners, products, business settings, numbering, approvals, tasks.

Multi-tenant: each tenant has its own directory and master data; module stores persist per tenant
(`vvs-crm-v2:<tenant>`). Vạn Vật Số operators manage tenants and licences in the Console.

Builds: `build:single` (artifact demo, one file) · `build:shared` + `build` (micro-frontend host with an import
map for React and `@vvs/platform/*`, `@vvs/ui/*`) · `MODULE=crm npm run build:module` (separately deployable
module). The host loads remote modules listed in `modules.remote.json`.
