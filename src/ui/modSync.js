// Keeps an operations module's store (see createModStore) in step with the server when the build has VITE_ERP_API:
// each list in MOD_COLLECTIONS is a record collection (/ops/<module>/<name>), every other key of the store is one "kv" record
// ({ id: key, value }) at /ops/<module>/kv. Without the API nothing happens and the module stays local, as before.
import { useMemo } from 'react';
import { errText } from '../platform/master/kit';
import { MOD_COLLECTIONS, kebab } from '../platform/sync/modCollections';
import { useServerSync } from '../platform/sync/useServerSync';
import { useAccess, useStore as usePlatform, useUi } from '../platform/store';

export function useModSync(moduleId, useS, seedFn) {
  const { state } = usePlatform();
  const access = useAccess();
  const { toast } = useUi();
  const tenantId = state.tenant.id;
  const s = useS((x) => x);
  const lists = MOD_COLLECTIONS[moduleId] || [];
  const kvKeys = useMemo(() => Object.keys(seedFn(tenantId)).filter((k) => !lists.includes(k) && typeof seedFn(tenantId)[k] !== 'function'), [tenantId]); // eslint-disable-line react-hooks/exhaustive-deps
  const kvDeps = kvKeys.map((k) => s[k]);
  const kvItems = useMemo(() => kvKeys.map((k) => ({ id: k, value: s[k] })), kvDeps); // eslint-disable-line react-hooks/exhaustive-deps
  const allowed = !!MOD_COLLECTIONS[moduleId] && !!access.role(moduleId); // no role in the module: nothing to read (the server would answer 403)
  const collections = useMemo(
    () =>
      !allowed
        ? []
        : [
            ...lists.map((name) => ({ name, path: `/ops/${moduleId}/${kebab(name)}`, items: s[name] || [], set: (items) => useS.getState().put({ [name]: items }) })),
            {
              name: 'kv',
              path: `/ops/${moduleId}/kv`,
              items: kvItems,
              // a key the server does not have yet keeps its local value (the first change sends it)
              set: (items) => useS.getState().put(Object.fromEntries(items.filter((i) => kvKeys.includes(i.id)).map((i) => [i.id, i.value]))),
            },
          ],
    [allowed, tenantId, ...lists.map((n) => s[n]), kvItems], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useServerSync({ tenantId, who: state.session.viewAs || state.session.userId, collections, onError: (e) => toast(errText(e), { tone: 'error' }) });
}
