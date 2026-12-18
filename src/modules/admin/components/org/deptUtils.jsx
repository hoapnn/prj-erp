// Department tree helpers shared by the Users and Organization admin pages.
import { deptPath, deptSubtree } from '../../../../platform/access';

/** parent id → children, in data order. Departments whose parent is missing count as top level. */
export function childrenOf(departments) {
  const ids = new Set(departments.map((d) => d.id));
  const map = { __top: [] };
  for (const d of departments) {
    const key = d.parent && ids.has(d.parent) ? d.parent : '__top';
    (map[key] ||= []).push(d);
  }
  return map;
}

/** Depth-first [{ dept, depth }] for indented selects and keyboard order. Safe against accidental cycles. */
export function flatTree(departments) {
  const kids = childrenOf(departments);
  const seen = new Set();
  const out = [];
  const walk = (d, depth) => {
    if (seen.has(d.id)) return;
    seen.add(d.id);
    out.push({ dept: d, depth });
    (kids[d.id] || []).forEach((c) => walk(c, depth + 1));
  };
  kids.__top.forEach((r) => walk(r, 0));
  // anything unreachable (a broken parent chain) still shows up at the end
  departments.forEach((d) => !seen.has(d.id) && walk(d, 0));
  return out;
}

/** "Sales · Hanoi" under "Sales" reads as "Hanoi" in a breadcrumb */
export function shortName(dept, parent) {
  if (!dept) return '';
  if (!parent) return dept.name;
  for (const sep of [' · ', ' - ', ' – ', ': ']) if (dept.name.startsWith(parent.name + sep)) return dept.name.slice(parent.name.length + sep.length);
  return dept.name;
}

/** Short breadcrumb (without the company root, unless it is the root itself) and the full path for tooltips */
export function deptCrumbs(id, departments) {
  const path = deptPath(id, departments);
  if (!path.length) return { short: [], full: '' };
  const parts = path.length > 1 ? path.slice(1) : path;
  return { short: parts.map((d, i) => shortName(d, i > 0 ? parts[i - 1] : null)), full: path.map((d) => d.name).join(' › ') };
}

/** Ids of users in the department and everything below it */
export function peopleIn(deptId, departments, users) {
  const sub = deptSubtree(deptId, departments);
  return users.filter((u) => sub.has(u.dept));
}

const PAD = '    ';
/**
 * <option>s for a department <select>, indented by depth. Pass the select's current value as `selected`:
 * that option drops its indent, because a closed native select shows the option text as-is.
 */
export function DeptOptions({ departments, disabled, selected }) {
  return flatTree(departments).map(({ dept, depth }) => (
    <option key={dept.id} value={dept.id} disabled={disabled ? disabled.has(dept.id) : false}>
      {(dept.id === selected ? '' : PAD.repeat(depth)) + dept.name}
    </option>
  ));
}

/** Department breadcrumb: ancestors quiet, the department itself bold */
export function DeptCrumb({ id, departments, className = '' }) {
  const { short, full } = deptCrumbs(id, departments);
  if (!short.length) return <span className={`text-ink-4 ${className}`}>—</span>;
  return (
    <span className={`block truncate ${className}`} title={full}>
      {short.map((s, i) => (
        <span key={i} className={i === short.length - 1 ? 'font-semibold text-ink-2' : 'text-ink-4'}>
          {i > 0 && <span className="px-1 text-ink-4">›</span>}
          {s}
        </span>
      ))}
    </span>
  );
}
