# Test helpers for the ERP build: read the old single-store shape from the platform + CRM stores.
# Tests change data through window.__vvsDispatch (the platform store) — never by writing storage and reloading.
SHIM = r"""
window.__v1 = () => { const p = JSON.parse(localStorage['vvs-platform-v2']); const t = p.session.tenantId; const erp = p.data[t]; const c = JSON.parse(localStorage['vvs-crm-v2:' + t] || 'null') || {};
  return { ...c, tasks: (erp.tasks || []).filter((x) => x.module === 'crm'), events: (erp.events || []).filter((x) => x.module === 'crm'), erp, session: p.session }; };
try { if (!localStorage['vvs-platform-v2'] && !localStorage['vvs-erp-v1']) localStorage['vvs-erp-v1'] = JSON.stringify({ session: { userId: 'ava' } }); } catch (e) {}
"""
