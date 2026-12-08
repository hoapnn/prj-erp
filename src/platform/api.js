// Client of the ERP backend (server/, REST /api/v1). Off unless the build sets VITE_ERP_API: then the tenants listed in
// VITE_ERP_API_TENANTS (default: vvs) keep Sales and Finance on the server, every other tenant keeps its browser store.
//   VITE_ERP_API=http://127.0.0.1:3000 VITE_ERP_API_TENANTS=vvs npm run build:single
// Sign-in is the server's dev mode for now (headers x-tenant / x-user = the person signed in, or the one being previewed).
const BASE = (import.meta.env?.VITE_ERP_API || '').replace(/\/$/, '');
const TENANTS = (import.meta.env?.VITE_ERP_API_TENANTS || 'vvs')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

/** Does this organization keep its Sales/Finance data on the server? */
export const apiEnabled = (tenantId) => !!BASE && TENANTS.includes(tenantId);

/** An error the server answered with: { code, message, details } (status 4xx/5xx), or a network failure (code 'network') */
export class ApiError extends Error {
  constructor(status, body) {
    super(body?.message || `HTTP ${status}`);
    this.status = status;
    this.code = body?.code || 'network';
    this.details = body?.details ?? null;
  }
}

const clients = {};
/**
 * The client of one organization. `who()` returns the user code to act as (read at each call, so a sign-in or a
 * preview switch takes effect at once). Writes go through one queue per organization, in the order they were made:
 * an action on a document waits for the one that created it, and reads the server ids/versions it left behind.
 */
export function apiClient(tenantId, who) {
  const c = (clients[tenantId] ||= {
    who,
    tail: Promise.resolve(),
    refs: null,
    api: null,
  });
  c.who = who || c.who;
  if (c.api) return c.api;
  const call = async (method, path, body, { key } = {}) => {
    let res;
    try {
      res = await fetch(`${BASE}/api/v1${path}`, {
        method,
        headers: {
          'x-tenant': tenantId,
          'x-user': c.who(),
          ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
          ...(key ? { 'idempotency-key': key } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      throw new ApiError(0, {
        code: 'network',
        message: `Không kết nối được máy chủ (${e.message})`,
      });
    }
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) throw new ApiError(res.status, data);
    return data;
  };
  const api = (c.api = {
    tenantId,
    get: (path) => call('GET', path),
    post: (path, body = {}, key) => call('POST', path, body, { key }),
    patch: (path, body) => call('PATCH', path, body),
    del: (path) => call('DELETE', path),
    /** Run fn after every write queued before it; a failure doesn't block the ones after */
    queue(fn) {
      const run = c.tail.then(fn, fn);
      c.tail = run.catch(() => {});
      return run;
    },
    /** Users, customers and products of the organization (code ↔ server id); cached until refresh */
    async refs(refresh = false) {
      if (!c.refs || refresh) c.refs = call('GET', '/refs').catch((e) => ((c.refs = null), Promise.reject(e)));
      return c.refs;
    },
    /** A customer's server id: by the directory id the browser gives it, else by name; added on the server if new */
    async partnerId({ id, name }) {
      const find = (r) => r.partners.find((p) => (id && p.external_ref === id) || p.name === name);
      let p = find(await api.refs());
      if (!p) p = find(await api.refs(true));
      if (p) return p.id;
      const made = await api.post('/partners', {
        code: id || name.slice(0, 60),
        externalRef: id || undefined,
        name,
      });
      c.refs = null;
      return made.id;
    },
    async productId(ref) {
      if (!ref) return undefined;
      const r = await api.refs();
      return r.products.find((p) => p.external_ref === ref || p.code === ref)?.id;
    },
    async userId(code) {
      if (!code) return undefined;
      const r = await api.refs();
      return r.users.find((u) => u.code === code)?.id;
    },
  });
  return api;
}

/** Numbers the server sends as strings (exact decimals) → numbers for the UI */
export const num = (v) => (v === null || v === undefined || v === '' ? 0 : Number(v));
/** 'YYYY-MM-DD' of a date the server sends (date or timestamp) */
export const day = (v) => (v ? String(v).slice(0, 10) : null);
