// Connects the lists of a module (kept in its own store, as before) to the server. Off unless the build has VITE_ERP_API and
// the organization is listed in VITE_ERP_API_TENANTS; then the lists are read from the server at start, every change made
// in the pages is sent in order, and changes made elsewhere (the phone app) come in every 30 s and when the tab gets focus.
//   collections: [{ name, path, items, set(items), fromServer?, toServer?, can?: [module, resource] }] in dependency order (projects before tasks).
//   `can` / `gate` ([module, resource]): the list (or the whole module) is only read when the signed-in person may see it, so
//   nobody triggers a 403. Without them everything is read.
//   `items` is the list as the page sees it now; `set` replaces it.
import { useEffect, useRef, useState } from 'react';
import { apiClient, apiEnabled } from '../api';
import { useAccess } from '../store';
import { canon, createCollectionSync } from './collection';

export function useServerSync({ tenantId, who, collections: all, gate, onError, pollMs = 30000 }) {
  const access = useAccess();
  const collections = all.filter((c) => !c.can || access.can(...c.can));
  const enabled = apiEnabled(tenantId) && (!gate || access.can(...gate));
  const names = collections.map((c) => c.name).join(',');
  const key = `${tenantId}|${enabled}|${names}`; // what has been read: another organization, person's access or list set means reading again
  const [loaded, setLoaded] = useState(null);
  const ready = enabled && loaded === key;
  const live = useRef({});
  const syncs = useRef(null);
  const pending = useRef(new Set());
  const [tick, setTick] = useState(0); // bumps when a send ends, so a change made meanwhile is sent now
  const failed = useRef(false);
  live.current = { collections, onError, who };

  // one sync per collection, per organization
  useEffect(() => {
    if (!enabled) return undefined;
    const api = apiClient(tenantId, () => live.current.who);
    const made = Object.fromEntries(collections.map((c) => [c.name, createCollectionSync({ api, path: c.path, fromServer: c.fromServer, toServer: c.toServer })]));
    const mine = { api, made, done: false }; // done: every list has been read; until then nothing is sent
    syncs.current = mine;
    let off = false;
    (async () => {
      try {
        for (const c of live.current.collections) {
          const items = await made[c.name].load();
          if (off) return;
          // the server is the truth: what it returns (even nothing) replaces what the browser kept
          c.set(items);
        }
        failed.current = false;
        if (!off) {
          mine.done = true;
          setLoaded(key);
        }
      } catch (e) {
        if (!failed.current) live.current.onError?.(e);
        failed.current = true;
      }
    })();
    return () => {
      off = true;
    };
  }, [tenantId, enabled, names]); // eslint-disable-line react-hooks/exhaustive-deps

  const current = (name) => live.current.collections.find((c) => c.name === name)?.items || [];

  // send what changed
  useEffect(() => {
    if (!enabled || !ready || !syncs.current?.done) return;
    const { api, made } = syncs.current;
    for (const c of collections) {
      const s = made[c.name];
      if (!s) continue; // list added after the reading started
      for (const op of s.plan(c.items)) {
        const key = `${c.name}:${op.rec.id}`;
        if (pending.current.has(key)) continue;
        pending.current.add(key);
        api
          .queue(() => s.apply(op))
          .then((r) => {
            const cur = current(c.name);
            const mine = cur.find((x) => x.id === r.id);
            // the server's answer (number, totals, state) replaces the local copy, unless the person has edited it again meanwhile
            if (r.server && mine && canon(mine) === r.sent && canon(mine) !== canon(r.server)) c.set(cur.map((x) => (x.id === r.id ? r.server : x)));
          })
          .catch(async (e) => {
            if (e.code === 'network') return; // offline: the next change or poll tries again
            live.current.onError?.(e);
            try {
              c.set(await s.load()); // the server refused: show what the server has
            } catch {
              /* offline */
            }
          })
          .finally(() => {
            pending.current.delete(key);
            setTick((n) => n + 1);
          });
      }
    }
  }, [enabled, ready, tick, ...collections.map((c) => c.items)]); // eslint-disable-line react-hooks/exhaustive-deps

  // bring in what others changed
  useEffect(() => {
    if (!enabled || !ready || !syncs.current?.done) return undefined;
    let busy = false;
    const pull = async () => {
      if (busy || document.visibilityState === 'hidden') return;
      busy = true;
      try {
        for (const c of live.current.collections) {
          const one = syncs.current.made[c.name];
          if (!one) continue;
          const { upserts, removed } = await one.poll(current(c.name));
          if (!upserts.length && !removed.length) continue;
          const drop = new Set(removed);
          const up = new Map(upserts.map((r) => [r.id, r]));
          const cur = current(c.name);
          c.set([...cur.filter((x) => !drop.has(x.id)).map((x) => up.get(x.id) || x), ...upserts.filter((r) => !cur.some((x) => x.id === r.id))]);
        }
      } catch {
        /* offline or a server hiccup: try at the next tick */
      } finally {
        busy = false;
      }
    };
    const t = setInterval(pull, pollMs);
    window.addEventListener('focus', pull);
    return () => {
      clearInterval(t);
      window.removeEventListener('focus', pull);
    };
  }, [enabled, ready, pollMs]); // eslint-disable-line react-hooks/exhaustive-deps

  return { enabled, ready };
}
