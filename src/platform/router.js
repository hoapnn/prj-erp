// Hash router shared by the shell and every module: #/<module>/<page path>[/<record id>]
// e.g. #/crm (CRM home), #/crm/deals, #/admin/users, #/home, #/account, #/console.
// Old single-app links (#deals, #admin-users) still resolve: their hash is a page id.
import { findPage, getModule } from './registry';

/** Pages owned by the shell itself rather than by a module */
export const SHELL_PAGES = ['home', 'account', 'notifications', 'console', 'login', 'notfound'];
// addresses that belong to the sign-in screen, not to a page
const AUTH_HASHES = ['login', 'reset', 'invite'];

/** { page, id } for a hash, or { page: null } when it points nowhere we know */
export function parseHash(hash = typeof window !== 'undefined' ? window.location.hash : '') {
  const h = decodeURIComponent(hash.replace(/^#/, '').split('?')[0]);
  if (!h || h === '/') return { page: null };
  if (!h.startsWith('/')) return findPage(h) || SHELL_PAGES.includes(h) ? { page: h, legacy: true } : { page: null };
  const [first, ...rest] = h.slice(1).split('/').filter(Boolean);
  if (SHELL_PAGES.includes(first)) return { page: first, id: rest.join('/') || null };
  const m = getModule(first);
  if (!m) return AUTH_HASHES.includes(first) ? { page: null } : { page: 'notfound', id: h.slice(1) };
  // longest page path that prefixes the rest; what follows is the record id
  const tail = rest.join('/');
  let best = null;
  for (const [id, p] of Object.entries(m.pages)) {
    const path = p.path || '';
    if (tail === path || (path && tail.startsWith(`${path}/`)) || (!path && !best)) if (!best || path.length > (best.path || '').length) best = { id, path };
  }
  if (!best) return { page: m.home || Object.keys(m.pages)[0] };
  const rec = tail.slice(best.path.length).replace(/^\//, '');
  return { page: best.id, id: rec || null };
}

/** The hash for a page id (and optional record id) */
export function hrefFor(pageId, recordId) {
  if (SHELL_PAGES.includes(pageId)) return `#/${pageId}${recordId ? `/${encodeURIComponent(recordId)}` : ''}`;
  const f = findPage(pageId);
  if (!f) return '#/home';
  const path = f.page.path ? `/${f.page.path}` : '';
  return `#/${f.module.id}${path}${recordId ? `/${encodeURIComponent(recordId)}` : ''}`;
}

/** Module id that owns a page id ('home', 'account' … belong to the shell) */
export const moduleOf = (pageId) => findPage(pageId)?.module.id || 'shell';

/** Ask the shell to navigate from anywhere (toasts, stores, other modules) */
export function navigateTo(page, params = null) {
  window.dispatchEvent(new CustomEvent('vvs:navigate', { detail: { page, params } }));
}
