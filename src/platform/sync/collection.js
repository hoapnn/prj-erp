// Keeps one list of records of a module in step with the server (REST /api/v1/<module>/<collection>, see server/src/platform/records.ts).
// The pages and stores are unchanged: they edit the local list as before; this class compares it with what the server last
// confirmed and turns the differences into create / update / archive calls, one at a time, in order. The server's answer
// (number, totals, state) comes back and replaces the local copy. Pure logic, no React: the hook in useServerSync.js drives it.

const VOLATILE = ['archivedAt', 'updatedAt'];

/** The page's copy of a server record: without the fields the server owns (row version, update time, archive mark) */
const plain = (r) => {
  const { version: _v, archivedAt: _a, updatedAt: _u, ...rest } = r;
  return rest;
};

/** Stable text of a record without the fields the server owns, for comparing */
export function canon(rec) {
  const sort = (v) => (Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v);
  const r = { ...rec };
  for (const k of VOLATILE) delete r[k];
  // undefined / null / '' are the same "empty" to the server
  const clean = (v) => (Array.isArray(v) ? v.map(clean) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && x !== null && x !== '').map(([k, x]) => [k, clean(x)])) : v);
  return JSON.stringify(sort(clean(r)));
}

const uuid = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `sync-${Date.now()}-${Math.random().toString(36).slice(2)}`);

/**
 * fromServer(record) → the page's record (default: drop the server's own fields). toServer(record) → body to send
 * (default: as is). A module whose own field clashes with the row `version` (documents) maps it both ways.
 */
export function createCollectionSync({ api, path, fromServer = plain, toServer = (r) => r }) {
  const known = new Map(); // id → { canon, version }
  const inflight = new Set();
  let since = null;

  const remember = (rec, version) => known.set(rec.id, { canon: canon(rec), version });

  const apply = async (op) => {
    const { id } = op.rec;
    inflight.add(id);
    try {
      if (op.type === 'delete') {
        try {
          await api.del(`${path}/${encodeURIComponent(id)}?version=${op.version}`);
        } catch (e) {
          if (e.status === 404) {
            known.delete(id);
            return { id, type: 'delete', server: null };
          }
          if (e.status !== 409) throw e;
          const fresh = await api.get(`${path}/${encodeURIComponent(id)}`);
          await api.del(`${path}/${encodeURIComponent(id)}?version=${fresh.version}`);
        }
        known.delete(id);
        return { id, type: 'delete', server: null };
      }
      const sent = canon(op.rec);
      let res;
      if (op.type === 'create') {
        try {
          res = await api.post(path, toServer(op.rec), uuid());
        } catch (e) {
          if (e.status !== 409) throw e;
          // id taken: it exists on the server (another device made it, or an earlier try got through): continue as an update
          const fresh = await api.get(`${path}/${encodeURIComponent(id)}`);
          res = await update(id, op.rec, fresh.version);
        }
      } else res = await update(id, op.rec, op.version);
      const server = fromServer(res);
      remember(server, res.version);
      return { id, type: op.type, sent, server };
    } finally {
      inflight.delete(id);
    }
  };

  /** PATCH; on a version conflict read the record again and try once more with the local copy on top (local wins) */
  async function update(id, rec, version) {
    const url = `${path}/${encodeURIComponent(id)}`;
    try {
      return await api.patch(url, { ...toServer(rec), version });
    } catch (e) {
      if (e.status !== 409) throw e;
      const fresh = await api.get(url);
      if (canon(fromServer(fresh)) === canon(rec)) return fresh;
      return api.patch(url, { ...toServer(rec), version: fresh.version });
    }
  }

  return {
    known,
    inflight,
    /** First read: everything the server has. Fills the known map, returns the records for the pages. */
    async load() {
      const list = await api.get(`${path}?limit=1000`);
      known.clear();
      const items = list.map((r) => {
        const rec = fromServer(r);
        remember(rec, r.version);
        return rec;
      });
      since = list.reduce((m, r) => (r.updatedAt > m ? r.updatedAt : m), '1970-01-01T00:00:00.000Z');
      return items;
    },
    /** What to send so the server matches `items`: new records, changed records, records gone */
    plan(items) {
      const ops = [];
      const seen = new Set();
      for (const rec of items) {
        if (!rec?.id) continue;
        seen.add(rec.id);
        if (inflight.has(rec.id)) continue;
        const k = known.get(rec.id);
        if (!k) ops.push({ type: 'create', rec });
        else if (k.canon !== canon(rec)) ops.push({ type: 'update', rec, version: k.version });
      }
      for (const [id, k] of known) if (!seen.has(id) && !inflight.has(id)) ops.push({ type: 'delete', rec: { id }, version: k.version });
      return ops;
    },
    apply,
    /** Changes made on the server by others (mobile, another browser) since the last read. Records being edited here are left alone. */
    async poll(items) {
      const list = await api.get(`${path}?since=${encodeURIComponent(since || '1970-01-01T00:00:00Z')}&limit=1000`);
      const local = new Map(items.map((r) => [r.id, r]));
      const upserts = [];
      const removed = [];
      for (const r of list) {
        if (r.updatedAt > since) since = r.updatedAt;
        const id = r.id;
        const mine = local.get(id);
        const k = known.get(id);
        if (inflight.has(id) || (mine && k && k.canon !== canon(mine))) continue; // local edit not sent yet
        if (r.archivedAt) {
          if (mine) removed.push(id);
          known.delete(id);
          continue;
        }
        const rec = fromServer(r);
        if (k && k.canon === canon(rec)) {
          k.version = r.version;
          continue;
        }
        remember(rec, r.version);
        upserts.push(rec);
      }
      return { upserts, removed };
    },
  };
}
