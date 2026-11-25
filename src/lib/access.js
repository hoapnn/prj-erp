// Role-based access + data scope helpers shared by every module.
import { PERMISSIONS } from '../data/erp';

export const roleFor = (user, module, roles) => (user?.status === 'suspended' ? null : roles.find((r) => r.id === user?.access?.[module]) || null);
export const canRole = (role, resource, action = 'view') => !!role?.permissions?.[resource]?.includes(action);

/** All actions a module exposes, for "grant everything" helpers and matrices */
export const actionsOf = (module) => [...new Set((PERMISSIONS[module] || []).flatMap((r) => r.actions))];

export function deptSubtree(id, departments) {
  const out = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const d of departments) if (d.parent && out.has(d.parent) && !out.has(d.id)) (out.add(d.id), (grew = true));
  }
  return out;
}
/** The user's division: the ancestor right below the company root (or the root itself). */
export function topDept(id, departments) {
  const byId = Object.fromEntries(departments.map((d) => [d.id, d]));
  let cur = byId[id];
  while (cur && cur.parent && byId[cur.parent]?.parent) cur = byId[cur.parent];
  return cur?.id || id;
}
export function deptPath(id, departments) {
  const byId = Object.fromEntries(departments.map((d) => [d.id, d]));
  const path = [];
  for (let cur = byId[id]; cur; cur = byId[cur.parent]) path.unshift(cur);
  return path;
}

/** Set of user ids whose records this user may see, or null for "everyone". */
export function visibleOwners(user, scope, users, departments) {
  if (!user || scope === 'all') return null;
  if (scope === 'own') return new Set([user.id]);
  const depts = scope === 'team' ? new Set([user.dept]) : deptSubtree(topDept(user.dept, departments), departments);
  return new Set(users.filter((u) => depts.has(u.dept)).map((u) => u.id).concat(user.id));
}

/**
 * Narrow CRM records to what a role's data scope allows.
 * Unassigned conversations stay visible to anyone who can open the inbox (shared queue).
 * Contacts linked to a visible deal, task or conversation stay visible so those records still make sense.
 */
export function scopeCrm(state, owners) {
  if (!owners) return state;
  const deals = state.deals.filter((d) => owners.has(d.owner));
  const tasks = state.tasks.filter((t) => owners.has(t.owner || 'ava'));
  const conversations = state.conversations.filter((c) => !c.assignee || owners.has(c.assignee));
  const linked = new Set([...deals.map((d) => d.contact), ...tasks.map((t) => t.contact), ...conversations.map((c) => c.contact)].filter(Boolean));
  const contacts = state.contacts.filter((c) => owners.has(c.owner) || linked.has(c.id));
  return { ...state, deals, tasks, conversations, contacts };
}
