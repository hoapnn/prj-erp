// Portal search: organizations (name, domain, id) and invoices (number, organization).
import { stripAccents } from '../../platform/clock';

const norm = (s) => stripAccents(String(s || '')).toLowerCase();
export function searchPortal(vvs, tenants, q) {
  const n = norm(q.trim());
  if (n.length < 2) return [];
  const name = (id) => tenants.find((x) => x.id === id)?.name || id;
  const orgs = tenants.filter((x) => [x.name, x.domain, x.id].some((v) => norm(v).includes(n))).map((x) => ({ key: `t-${x.id}`, label: x.name, meta: x.domain, page: 'portal-tenant', params: { tenant: x.id } }));
  const invs = vvs.invoices.filter((i) => [i.number, name(i.tenantId), i.tenantId].some((v) => norm(v).includes(n))).map((i) => ({ key: `i-${i.id}`, label: i.number || i.id, meta: name(i.tenantId), page: 'portal-invoices', params: { invoice: i.id } }));
  return [...orgs, ...invs];
}
