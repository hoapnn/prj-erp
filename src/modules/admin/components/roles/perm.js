// Pure helpers for editing a role's permission map ({resource: [actions]}).
// Rule: 'view' is required for any other action on a resource — granting anything grants view,
// revoking view revokes the whole row.
import { PERMISSIONS } from '../../../../platform/data/erp';
import { actionsOf } from '../../../../platform/access';

export const resourcesOf = (module) => PERMISSIONS[module] || [];
export const columnsOf = (module) => actionsOf(module);

/** Catalog order, unknown resources/actions dropped, empty rows removed */
export function clean(module, perms) {
  const out = {};
  for (const r of resourcesOf(module)) {
    const acts = r.actions.filter((a) => perms?.[r.id]?.includes(a));
    if (acts.length) out[r.id] = acts;
  }
  return out;
}

const withRow = (module, perms, resource, acts) => clean(module, { ...perms, [resource]: acts });

export function setCell(module, perms, resource, action, on) {
  const r = resourcesOf(module).find((x) => x.id === resource);
  if (!r || !r.actions.includes(action)) return perms;
  const cur = new Set(perms[resource] || []);
  if (on) {
    cur.add(action);
    cur.add('view');
  } else if (action === 'view') cur.clear();
  else cur.delete(action);
  return withRow(module, perms, resource, [...cur]);
}

export function rowState(module, perms, resource) {
  const r = resourcesOf(module).find((x) => x.id === resource);
  const have = (perms[resource] || []).filter((a) => r?.actions.includes(a)).length;
  return !r || have === 0 ? false : have === r.actions.length ? true : 'mixed';
}
export function setRow(module, perms, resource, on) {
  const r = resourcesOf(module).find((x) => x.id === resource);
  return r ? withRow(module, perms, resource, on ? [...r.actions] : []) : perms;
}

export function columnState(module, perms, action) {
  const rs = resourcesOf(module).filter((r) => r.actions.includes(action));
  const have = rs.filter((r) => perms[r.id]?.includes(action)).length;
  return have === 0 ? false : have === rs.length ? true : 'mixed';
}
export function setColumn(module, perms, action, on) {
  let next = perms;
  for (const r of resourcesOf(module)) if (r.actions.includes(action)) next = setCell(module, next, r.id, action, on);
  return next;
}

export function allState(module, perms) {
  const total = resourcesOf(module).reduce((n, r) => n + r.actions.length, 0);
  const have = countGranted(module, perms);
  return have === 0 ? false : have === total ? true : 'mixed';
}
export const setAll = (module, on) => (on ? Object.fromEntries(resourcesOf(module).map((r) => [r.id, [...r.actions]])) : {});

export function countGranted(module, perms) {
  return resourcesOf(module).reduce((n, r) => n + r.actions.filter((a) => perms?.[r.id]?.includes(a)).length, 0);
}

export const clonePerms = (p) => Object.fromEntries(Object.entries(p || {}).map(([k, v]) => [k, [...v]]));
