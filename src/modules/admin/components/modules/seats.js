// Seat usage per ERP module: people holding a role in the module, suspended accounts excluded.
import { useMemo } from 'react';
import { useDirectory } from '../common';

export const NEAR_LIMIT = 0.9;

export function seatStats(module, users, roles) {
  const ids = new Set(roles.filter((r) => r.module === module.id).map((r) => r.id));
  const holders = users.filter((u) => u.status !== 'suspended' && ids.has(u.access?.[module.id]));
  const used = holders.length;
  const licensed = module.seats ?? null;
  const ratio = licensed ? used / licensed : 0;
  return {
    used,
    holders,
    licensed,
    pct: licensed ? Math.round(ratio * 100) : null,
    near: licensed != null && ratio >= NEAR_LIMIT,
    over: licensed != null && used > licensed,
  };
}

/** { [moduleId]: seatStats } for every module, plus totals over enabled modules that are licensed per seat */
export function useSeats() {
  const { modules, users, roles } = useDirectory();
  return useMemo(() => {
    const by = Object.fromEntries(modules.map((m) => [m.id, seatStats(m, users, roles)]));
    const licensed = modules.filter((m) => m.enabled && m.seats != null);
    const total = licensed.reduce((n, m) => n + m.seats, 0);
    const used = licensed.reduce((n, m) => n + by[m.id].used, 0);
    return { by, totals: { used, total, modules: licensed.length, pct: total ? Math.round((used / total) * 100) : 0 } };
  }, [modules, users, roles]);
}

/** Thin usage bar: brand colour, amber from 90%, red when over the licence */
export function seatTone(s) {
  return s.over ? '#d24545' : s.near ? '#e3a13b' : 'rgb(var(--b-500))';
}
