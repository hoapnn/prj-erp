# PROGRESS — Vạn Vật Số ERP

Plan + decisions: https://claude.ai/artifact/Sr9tvM8Kzgh2yuHFHUFk1K (section "Quyết định đã chốt").
Published demo (update in place): artifact slug d7e1ccef-e172-446e-8a08-ee32687411ee (publish_files, mode patch).
Rules: no sub-agents (quota). Work continuously; report to the user (Vietnamese) only when a whole module is done.
Resume: read this file, `git log --oneline | head`, continue from the first unchecked item.

## Key decisions
- SaaS multi-tenant. Platform console (Vạn Vật Số operators): tenants, module subscriptions, seats. Tenant switcher for operators only.
- Micro-frontend-ready: each module = folder with its own manifest + entry, can be built separately (`npm run build:module -- <id>`); shell loads static (demo) or remote (URL) modules.
- Router: own small hash router in platform (`#/<module>/<page>/<id>`). Data: TanStack Query + paged adapters for new modules. Module UI state: Zustand. CRM keeps its reducer store.
- UI: CRM look is the standard. Shell = blue/purple (logo), CRM = emerald. Google-style waffle. Each module owns its topbar. No global Ctrl+K. Account page (Google-Account style) in the identity/admin layer. No PWA.
- Login: demo user picker. Invite-only. One org per user.
- Next modules: Sales → Finance → HR → Inventory. Each must be complete before the next (user says "ok").

## Phase 0 — stabilise
- [x] Users page: dept select indentation, display name (full name + preferred name)
- [x] Org page check (au_flow 56/56)
- [x] CRM button gating by permission (ac_flow 37/37)
- [x] Verify roles (ava, lena, marcus, u-linh, u-vy, u-han, u-bao)

## Phase 1 — platform split
- [ ] src/platform (registry, defineModule, router, access, events, slots, tenant)
- [ ] src/modules/crm, src/modules/admin manifests; routes `#/crm/...`, old hashes redirect
- [ ] Per-module build config

## Phase 2 — shell
- [ ] Login picker, ERP home (launcher), Google-style waffle, account page, notifications, approvals
- [ ] Platform console (tenants × modules × seats), tenant switcher

## Phase 3 — CRM complete as module
- [ ] Shared Partners, products, quotes, events/slots

## Then: Sales module
