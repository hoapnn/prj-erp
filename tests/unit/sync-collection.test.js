import { describe, expect, it } from 'vitest';
import { canon, createCollectionSync } from '../../src/platform/sync/collection.js';

// A tiny in-memory server with the semantics of server/src/platform/records.ts
function fakeApi() {
  const rows = new Map();
  let clock = 0;
  const stamp = () => new Date(Date.UTC(2026, 10, 23, 0, 0, ++clock)).toISOString();
  const err = (status) => Object.assign(new Error(`HTTP ${status}`), { status });
  const log = [];
  return {
    rows,
    log,
    async get(url) {
      log.push(`GET ${url}`);
      const [p, q] = url.split('?');
      const id = p.split('/')[2];
      if (id) {
        const r = rows.get(decodeURIComponent(id));
        if (!r) throw err(404);
        return { ...r };
      }
      const since = new URLSearchParams(q).get('since');
      return [...rows.values()].filter((r) => (since ? r.updatedAt > since : !r.archivedAt)).map((r) => ({ ...r }));
    },
    async post(url, body) {
      log.push(`POST ${url}`);
      if (rows.has(body.id)) throw err(409);
      const r = { ...body, number: `N-${rows.size + 1}`, version: 1, updatedAt: stamp() };
      rows.set(body.id, r);
      return { ...r };
    },
    async patch(url, body) {
      log.push(`PATCH ${url}`);
      const r = rows.get(decodeURIComponent(url.split('/')[2]));
      if (body.version !== r.version) throw err(409);
      const n = { ...r, ...body, version: r.version + 1, updatedAt: stamp() };
      rows.set(r.id, n);
      return { ...n };
    },
    async del(url) {
      log.push(`DEL ${url}`);
      const r = rows.get(decodeURIComponent(url.split('?')[0].split('/')[2]));
      if (!r) throw err(404);
      if (Number(url.split('version=')[1]) !== r.version) throw err(409);
      rows.set(r.id, { ...r, version: r.version + 1, archivedAt: stamp(), updatedAt: stamp() });
    },
  };
}
const run = async (s, items) => {
  const out = [];
  for (const op of s.plan(items)) out.push(await s.apply(op));
  return out;
};

describe('canon', () => {
  it('ignores key order, server fields and empty values', () => {
    expect(canon({ b: 1, a: { y: 2, x: [1, { q: 1, p: 2 }] }, updatedAt: 'x' })).toBe(canon({ a: { x: [1, { p: 2, q: 1 }], y: 2 }, b: 1, note: '', gone: null }));
    expect(canon({ a: 1 })).not.toBe(canon({ a: 2 }));
  });
});

describe('collection sync', () => {
  it('uploads local records the server does not have, takes numbers back, then is quiet', async () => {
    const api = fakeApi();
    const s = createCollectionSync({ api, path: '/quotes' });
    expect(await s.load()).toEqual([]);
    const res = await run(s, [{ id: 'q1', company: 'A' }]);
    expect(res).toHaveLength(1);
    expect(res[0].server).toMatchObject({ id: 'q1', number: 'N-1' });
    expect(s.plan([res[0].server])).toEqual([]);
  });
  it('sends only changed records, with the known version', async () => {
    const api = fakeApi();
    api.rows.set('a', { id: 'a', name: 'A', version: 4, updatedAt: '2026-01-01T00:00:00.000Z' });
    api.rows.set('b', { id: 'b', name: 'B', version: 1, updatedAt: '2026-01-01T00:00:00.000Z' });
    const s = createCollectionSync({ api, path: '/x' });
    const items = await s.load();
    expect(s.plan(items)).toEqual([]);
    const ops = s.plan([{ ...items[0], name: 'A2' }, items[1]]);
    expect(ops).toEqual([{ type: 'update', rec: { id: 'a', name: 'A2' }, version: 4 }]);
    await s.apply(ops[0]);
    expect(api.rows.get('a')).toMatchObject({ name: 'A2', version: 5 });
  });
  it('archives what was removed locally; a record already gone on the server is fine', async () => {
    const api = fakeApi();
    api.rows.set('a', { id: 'a', version: 2, updatedAt: '2026-01-01T00:00:00.000Z' });
    api.rows.set('b', { id: 'b', version: 1, updatedAt: '2026-01-01T00:00:00.000Z' });
    const s = createCollectionSync({ api, path: '/x' });
    await s.load();
    api.rows.delete('b');
    const ops = s.plan([]);
    expect(ops.map((o) => o.type)).toEqual(['delete', 'delete']);
    for (const o of ops) await s.apply(o);
    expect(api.rows.get('a').archivedAt).toBeTruthy();
    expect(s.plan([])).toEqual([]);
  });
  it('a version conflict: the server copy is read again and the local edit goes on top', async () => {
    const api = fakeApi();
    api.rows.set('a', { id: 'a', name: 'A', version: 1, updatedAt: '2026-01-01T00:00:00.000Z' });
    const s = createCollectionSync({ api, path: '/x' });
    const [a] = await s.load();
    api.rows.set('a', { ...api.rows.get('a'), other: 'by phone', version: 2 }); // someone else saved
    const [op] = s.plan([{ ...a, name: 'mine' }]);
    const r = await s.apply(op);
    expect(r.server).toMatchObject({ name: 'mine', other: 'by phone' });
    expect(api.rows.get('a').version).toBe(3);
  });
  it('a create whose id exists already continues as an update (retry after a lost answer)', async () => {
    const api = fakeApi();
    const s = createCollectionSync({ api, path: '/x' });
    await s.load();
    api.rows.set('n', { id: 'n', name: 'old', version: 1, updatedAt: '2026-01-01T00:00:00.000Z' });
    const r = await s.apply({ type: 'create', rec: { id: 'n', name: 'new' } });
    expect(r.server).toMatchObject({ name: 'new' });
    expect(api.rows.get('n').version).toBe(2);
  });
  it('poll brings in changes from elsewhere but never overwrites an unsent local edit', async () => {
    const api = fakeApi();
    api.rows.set('a', { id: 'a', name: 'A', version: 1, updatedAt: '2026-01-01T00:00:00.000Z' });
    api.rows.set('b', { id: 'b', name: 'B', version: 1, updatedAt: '2026-01-01T00:00:00.000Z' });
    api.rows.set('c', { id: 'c', name: 'C', version: 1, updatedAt: '2026-01-01T00:00:00.000Z' });
    const s = createCollectionSync({ api, path: '/x' });
    const items = await s.load();
    api.rows.set('a', { ...api.rows.get('a'), name: 'A-phone', version: 2, updatedAt: '2026-11-23T00:00:01.000Z' });
    api.rows.set('b', { ...api.rows.get('b'), name: 'B-phone', version: 2, updatedAt: '2026-11-23T00:00:02.000Z' });
    api.rows.set('c', { ...api.rows.get('c'), archivedAt: '2026-11-23T00:00:03.000Z', version: 2, updatedAt: '2026-11-23T00:00:03.000Z' });
    api.rows.set('d', { id: 'd', name: 'D', version: 1, updatedAt: '2026-11-23T00:00:04.000Z' });
    const local = items.map((r) => (r.id === 'b' ? { ...r, name: 'B-typing' } : r));
    const { upserts, removed } = await s.poll(local);
    expect(upserts.map((r) => [r.id, r.name]).sort()).toEqual([['a', 'A-phone'], ['d', 'D']]);
    expect(removed).toEqual(['c']);
    const merged = [...local.filter((r) => r.id !== 'c' && !upserts.some((u) => u.id === r.id)), ...upserts];
    expect(s.plan(merged)).toMatchObject([{ type: 'update', rec: { id: 'b', name: 'B-typing' } }]);
    expect((await s.poll(merged)).upserts).toEqual([]);
  });
  it('maps between the page shape and the server shape', async () => {
    const api = fakeApi();
    const s = createCollectionSync({ api, path: '/docs', fromServer: ({ docVersion, version: _v, updatedAt: _u, ...r }) => ({ ...r, version: docVersion }), toServer: ({ version, ...r }) => ({ ...r, docVersion: version }) });
    await s.load();
    const [r] = await run(s, [{ id: 'd1', name: 'x', version: 3 }]);
    expect(api.rows.get('d1').docVersion).toBe(3);
    expect(r.server).toMatchObject({ id: 'd1', version: 3 });
  });
});
