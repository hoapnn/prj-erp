// HR lists on the server (adapter for src/platform/sync). The store keeps its own shapes (profiles and attendance are maps);
// here they become lists of records the API understands, and back.
import { HOLIDAYS, RULES } from './data/calc';

const attId = (user, day) => `${user}:${day}`;
const stripKind = ({ kind: _k, version: _v, archivedAt: _a, updatedAt: _u, ...r }) => r;
const plain = ({ version: _v, archivedAt: _a, updatedAt: _u, ...r }) => r;

/** useH: the zustand store of the organization; s: its current slices (so the lists are stable between renders) */
export function hrCollections(useH, s) {
  const set = (patch) => useH.setState(patch);
  return [
    {
      name: 'profiles',
      path: '/hr/profiles',
      items: Object.entries(s.profiles).map(([id, p]) => ({ id, ...p })),
      set: (items) => set({ profiles: Object.fromEntries(items.map(({ id, ...p }) => [id, p])) }),
    },
    { name: 'leave', path: '/hr/leave', items: s.leave, set: (leave) => set({ leave }) },
    {
      name: 'attendance',
      path: '/hr/attendance',
      items: Object.entries(s.attendance).map(([key, v]) => {
        const [user, day] = key.split('|');
        return { id: attId(user, day), user, day, in: v?.[0] || null, out: v?.[1] || null };
      }),
      set: (items) => set({ attendance: Object.fromEntries(items.map((r) => [`${r.user}|${r.day}`, [r.in || null, r.out || null]])) }),
    },
    { name: 'runs', path: '/hr/payroll-runs', items: s.runs, set: (runs) => set({ runs }) },
    {
      name: 'settings',
      path: '/hr/settings',
      items: [{ id: 'rules', ...s.rules }, { id: 'holidays', dates: s.holidays }],
      fromServer: stripKind,
      set: (items) => {
        const rules = items.find((r) => r.id === 'rules');
        const holidays = items.find((r) => r.id === 'holidays');
        set({ ...(rules ? { rules: (({ id: _i, ...x }) => x)(rules) } : {}), ...(holidays ? { holidays: holidays.dates || HOLIDAYS } : {}) });
      },
    },
  ].map((c) => ({ fromServer: plain, ...c }));
}
export { RULES };
