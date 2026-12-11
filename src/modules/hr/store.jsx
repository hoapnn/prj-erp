// HR module store: one zustand store per organization, persisted as vvs-hr-v1:<tenant>.
// People themselves (name, title, department, manager) live in the platform directory; HR adds what only HR
// knows (pay, contract, dependants), leave, attendance and payroll runs. Leave and payroll approvals go through
// the platform approvals, so they show up on Home for whoever may decide.
import { createContext, useContext, useEffect, useMemo } from 'react';
import { useServerSync } from '../../platform/sync/useServerSync';
import { errText } from '../../platform/master/kit';
import { hrCollections } from './serverSync';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { publish, useEvent } from '../../platform/events';
import { TODAY_ISO } from '../../platform/format';
import { personById } from '../../platform/people';
import { demoNow } from '../../platform/clock';
import { useAccess, useAudit, useNotifications, useStore as usePlatform, useUi } from '../../platform/store';
import { HOLIDAYS, LEAVE_TYPES, RULES, annualEntitlement, monthRange, payslip, workDays } from './data/calc';
import { seedAttendance, seedHr } from './data/seed';

const fresh = (tenantId) => ({ ...seedHr(tenantId), attendance: {}, runs: [], rules: RULES, holidays: HOLIDAYS, seeded: false });
const num = (n) => Math.round(n);

const stores = {};
export function hrStore(tenantId) {
  stores[tenantId] ||= create(
    persist(
      (set) => ({
        ...fresh(tenantId),
        setProfile: (id, p) => set((s) => ({ profiles: { ...s.profiles, [id]: { ...(s.profiles[id] || {}), ...p } } })),
        addLeave: (l) => set((s) => ({ leave: [l, ...s.leave] })),
        patchLeave: (id, p) => set((s) => ({ leave: s.leave.map((l) => (l.id === id ? { ...l, ...p } : l)) })),
        punch: (key, v) => set((s) => ({ attendance: { ...s.attendance, [key]: v } })),
        upsertRun: (r) => set((s) => ({ runs: s.runs.some((x) => x.id === r.id) ? s.runs.map((x) => (x.id === r.id ? r : x)) : [r, ...s.runs] })),
        removeRun: (id) => set((s) => ({ runs: s.runs.filter((r) => r.id !== id) })),
        setRules: (rules) => set({ rules }),
        seed: (attendance, runs) => set({ attendance, runs, seeded: true }),
        reset: () => set(fresh(tenantId)),
      }),
      { name: `vvs-hr-v1:${tenantId}`, partialize: (s) => ({ profiles: s.profiles, leave: s.leave, attendance: s.attendance, runs: s.runs, rules: s.rules, holidays: s.holidays, seeded: s.seeded }) },
    ),
  );
  return stores[tenantId];
}

export const NEW_PROFILE = { salary: 0, allowance: 0, contract: 'indefinite', contractEnd: '', dependents: 0, bank: '', taxCode: '', siBookNo: '', siSalary: 0, siRegisteredAt: '', hiCardNo: '', siPlace: '' };
export const employeeCode = (users, id) => `NV-${String([...users].sort((a, b) => a.joined.localeCompare(b.joined) || a.id.localeCompare(b.id)).findIndex((u) => u.id === id) + 1).padStart(4, '0')}`;

/** Working days a leave request takes inside a date range */
export function leaveDaysIn(l, from, to, holidays) {
  const a = l.from > from ? l.from : from;
  const b = l.to < to ? l.to : to;
  if (a > b) return 0;
  return l.half && l.from === l.to ? 0.5 : workDays(a, b, holidays);
}

/** Payroll for a month: every active employee on pay, with unpaid leave and a late start taken off */
export function computeRun(users, profiles, leave, month, rules, holidays) {
  const [from, to] = monthRange(month);
  const slips = {};
  for (const u of users.filter((x) => x.status === 'active' && x.joined <= to && profiles[x.id]?.salary > 0)) {
    const unpaidLeave = leave.filter((l) => l.user === u.id && l.status === 'approved' && !LEAVE_TYPES[l.type].paid).reduce((s, l) => s + leaveDaysIn(l, from, to, holidays), 0);
    const notYet = u.joined > from ? workDays(from, u.joined > to ? to : new Date(new Date(`${u.joined}T00:00:00Z`).getTime() - 864e5).toISOString().slice(0, 10), holidays) : 0;
    slips[u.id] = payslip(profiles[u.id], Math.min(rules.stdDays, unpaidLeave + notYet), rules);
  }
  return slips;
}
export const runTotals = (run) => {
  const l = Object.values(run.slips);
  const sum = (k) => l.reduce((s, x) => s + x[k], 0);
  return { count: l.length, gross: sum('gross'), net: sum('net'), tax: sum('tax'), insEmp: sum('insEmp'), insEr: sum('insEr'), cost: sum('cost') };
};

/** Background service: sample data on first run, approvals for waiting requests, decisions coming back */
export function HrService() {
  const { state, dispatch } = usePlatform();
  const tenantId = state.tenant.id;
  const useH = hrStore(tenantId);
  const users = state.erp.users;
  const approvals = state.erp.approvals;
  const leave = useH((s) => s.leave);
  const seeded = useH((s) => s.seeded);
  // adapter http: leave, payroll, attendance and the pay rules live on the server when the build and organization say so
  const hr = { profiles: useH((s) => s.profiles), attendance: useH((s) => s.attendance), runs: useH((s) => s.runs), rules: useH((s) => s.rules), holidays: useH((s) => s.holidays) };
  const { toast } = useUi();
  const collections = useMemo(() => hrCollections(useH, { ...hr, leave }), [hr.profiles, hr.attendance, hr.runs, hr.rules, hr.holidays, leave]); // eslint-disable-line react-hooks/exhaustive-deps
  useServerSync({ tenantId, who: state.session.viewAs || state.session.userId, collections, onError: (e) => toast(errText(e), { tone: 'error' }) });
  useEffect(() => {
    if (seeded) return;
    const h = useH.getState();
    const month = '2026-10';
    const slips = computeRun(users, h.profiles, h.leave, month, h.rules, h.holidays);
    const run = { id: 'run-2026-10', month, status: 'paid', slips, createdBy: 'u-han', createdAt: '2026-10-28', paidAt: '2026-11-05' };
    h.seed(seedAttendance(users, h.leave, '2026-11-02', '2026-11-20'), Object.keys(slips).length ? [run] : []);
  }, [seeded, tenantId]); // eslint-disable-line react-hooks/exhaustive-deps
  // every waiting request has an approval for the manager (sample requests included)
  useEffect(() => {
    for (const l of leave.filter((x) => x.status === 'pending')) {
      const id = `ap-hr-${l.id}`;
      if (approvals.some((a) => a.id === id)) continue;
      const u = users.find((x) => x.id === l.user);
      dispatch({ type: 'approval/add', approval: leaveApproval(l, u, users) });
    }
  }, [leave, approvals]); // eslint-disable-line react-hooks/exhaustive-deps
  useEvent('platform.approval.decided', (e) => {
    const ap = e.payload.approval;
    if (e.payload.tenantId !== tenantId || ap.module !== 'hr') return;
    const h = useH.getState();
    if (ap.payload?.leaveId) h.patchLeave(ap.payload.leaveId, { status: ap.status === 'approved' ? 'approved' : 'rejected', decidedBy: ap.decidedBy, note: ap.note || '' });
    if (ap.payload?.runId) {
      const run = h.runs.find((r) => r.id === ap.payload.runId);
      if (run) h.upsertRun({ ...run, status: ap.status === 'approved' ? 'approved' : 'draft', note: ap.note || '', approval: null });
    }
  });
  useEvent('platform.reset', () => useH.getState().reset());
  // Documents links employment contracts to people: only the contract type and end date leave HR, never pay
  useEvent('hr.contracts.request', (e) => {
    if (e.payload.tenantId !== tenantId) return;
    const profiles = useH.getState().profiles;
    publish('hr.contracts.snapshot', { tenantId, contracts: users.filter((u) => profiles[u.id]).map((u) => ({ user: u.id, contract: profiles[u.id].contract || 'indefinite', contractEnd: profiles[u.id].contractEnd || '' })) });
  });
  return null;
}

function leaveApproval(l, u, users) {
  const mgr = u?.manager ? [u.manager] : [];
  const hr = users.filter((x) => ['hr-admin', 'hr-member'].includes(x.access?.hr)).map((x) => x.id);
  return {
    id: `ap-hr-${l.id}`, status: 'pending', at: demoNow(), requester: l.user, module: 'hr', resource: 'leave', kind: 'leave.request',
    title: `${u?.name || l.user}: ${l.days} day${l.days === 1 ? '' : 's'} ${l.type} leave`,
    detail: `${l.from}${l.to !== l.from ? ` → ${l.to}` : ''}${l.reason ? ` · ${l.reason}` : ''}`,
    ref: { page: 'hr-leave', params: { request: l.id } }, payload: { leaveId: l.id }, approvers: [...new Set([...mgr, ...hr])].filter((x) => x !== l.user),
  };
}

const Ctx = createContext(null);
export function HrProvider({ children }) {
  const { state } = usePlatform();
  return <Ctx.Provider value={hrStore(state.tenant.id)}>{children}</Ctx.Provider>;
}
const EMPTY = { profiles: {}, leave: [], attendance: {}, runs: [], rules: RULES, holidays: HOLIDAYS, seeded: true };
export const useHr = (selector = (s) => s) => {
  const useH = useContext(Ctx);
  return useH ? useH(selector) : selector(EMPTY); // eslint-disable-line react-hooks/rules-of-hooks -- the provider is there or not for the whole life of a component
};

/** People the signed-in person may see in HR: everyone (HR roles), their reporting line (team leads) or themselves */
export function useStaff() {
  const { state } = usePlatform();
  const access = useAccess();
  const profiles = useHr((s) => s.profiles);
  const users = state.erp.users;
  const role = access.role('hr');
  return useMemo(() => {
    const me = access.me.id;
    let ids = null;
    if (!role) ids = new Set();
    else if (role.scope === 'team') {
      ids = new Set([me]);
      for (let grew = true; grew; ) {
        grew = false;
        for (const u of users) if (u.manager && ids.has(u.manager) && !ids.has(u.id)) (ids.add(u.id), (grew = true));
      }
    } else if (role.scope !== 'all') ids = new Set([me]);
    const rows = users.filter((u) => !ids || ids.has(u.id)).map((u) => ({ ...u, deptName: state.erp.departments.find((d) => d.id === u.dept)?.name || '', profile: { ...NEW_PROFILE, ...(profiles[u.id] || {}) }, code: employeeCode(users, u.id) }));
    return { rows, ids, all: users, canPay: (id) => id === me || access.can('hr', 'payroll', 'edit') };
  }, [users, profiles, role, access, state.erp.departments]);
}

/** Annual-leave balance for the year */
export function useBalance(userId) {
  const { state } = usePlatform();
  const leave = useHr((s) => s.leave);
  const u = state.erp.users.find((x) => x.id === userId);
  const year = TODAY_ISO.slice(0, 4);
  const mine = leave.filter((l) => l.user === userId && l.from.startsWith(year));
  const sum = (f) => mine.filter(f).reduce((s, l) => s + l.days, 0);
  const total = u ? annualEntitlement(u.joined, TODAY_ISO) : 12;
  const used = sum((l) => l.type === 'annual' && l.status === 'approved');
  const pending = sum((l) => l.type === 'annual' && l.status === 'pending');
  return { total, used, pending, left: total - used - pending, sick: sum((l) => l.type === 'sick' && l.status === 'approved') };
}

export function useHrActions() {
  const useH = useContext(Ctx);
  const { dispatch, state } = usePlatform();
  const access = useAccess();
  const audit = useAudit();
  const notes = useNotifications('hr');
  const { toast } = useUi();
  return useMemo(() => {
    const S = () => useH.getState();
    const name = (id) => personById(id)?.name || id;
    return {
      saveProfile(id, p) {
        S().setProfile(id, { ...p, salary: num(p.salary), allowance: num(p.allowance || 0), dependents: Math.max(0, num(p.dependents || 0)), siSalary: Math.max(0, num(p.siSalary || 0)) });
        audit('employee.updated', name(id), 'hr');
        toast(`${name(id)} saved`);
      },
      requestLeave(f) {
        const l = { id: `l${Date.now().toString(36)}`, user: access.me.id, status: 'pending', createdAt: TODAY_ISO, ...f };
        S().addLeave(l);
        const u = state.erp.users.find((x) => x.id === l.user);
        const ap = leaveApproval(l, u, state.erp.users);
        dispatch({ type: 'approval/add', approval: ap });
        for (const to of ap.approvers.slice(0, 1)) notes.add({ kind: 'approval', title: ap.title, page: 'hr-leave', params: { request: l.id }, to });
        audit('leave.requested', ap.title, 'hr');
        toast('Leave request sent for approval');
        return l;
      },
      cancelLeave(l) {
        S().patchLeave(l.id, { status: 'cancelled' });
        dispatch({ type: 'approval/withdraw', id: `ap-hr-${l.id}` });
        audit('leave.cancelled', `${name(l.user)} · ${l.from}`, 'hr');
        toast('Request cancelled');
      },
      punch(kind) {
        const key = `${access.me.id}|${TODAY_ISO}`;
        const d = new Date(demoNow()); // the demo clock, not the machine's
        const t = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        const cur = S().attendance[key];
        S().punch(key, kind === 'in' ? [t, null] : [cur?.[0] || t, t]);
        toast(kind === 'in' ? `Checked in at ${t}` : `Checked out at ${t}`);
      },
      fixPunch(userId, day, v) {
        S().punch(`${userId}|${day}`, v);
        audit('attendance.edited', `${name(userId)} · ${day}`, 'hr');
      },
      createRun(month) {
        const h = S();
        const slips = computeRun(state.erp.users, h.profiles, h.leave, month, h.rules, h.holidays);
        const run = { id: `run-${month}`, month, status: 'draft', slips, createdBy: access.me.id, createdAt: TODAY_ISO };
        h.upsertRun(run);
        audit('payroll.drafted', month, 'hr');
        return run;
      },
      recalc(run) {
        const h = S();
        h.upsertRun({ ...run, slips: computeRun(state.erp.users, h.profiles, h.leave, run.month, h.rules, h.holidays) });
        toast(`Payroll ${run.month} recalculated`);
      },
      submitRun(run) {
        const t = runTotals(run);
        const ap = {
          id: `ap-hr-${run.id}-${Date.now().toString(36)}`, status: 'pending', at: demoNow(), requester: access.me.id, module: 'hr', resource: 'payroll', kind: 'payroll.run',
          title: `Payroll ${run.month} · ${t.count} employees`, detail: `Net pay ${Math.round(t.net).toLocaleString('vi-VN')} ₫ · company cost ${Math.round(t.cost).toLocaleString('vi-VN')} ₫`,
          ref: { page: 'hr-payroll', params: { run: run.id } }, payload: { runId: run.id },
        };
        dispatch({ type: 'approval/add', approval: ap });
        S().upsertRun({ ...run, status: 'pending', approval: ap.id });
        audit('payroll.submitted', run.month, 'hr');
        toast(`Payroll ${run.month} sent for approval`);
      },
      markPaid(run) {
        S().upsertRun({ ...run, status: 'paid', paidAt: TODAY_ISO });
        audit('payroll.paid', run.month, 'hr');
        publish('hr.payroll.paid', { tenantId: state.tenant.id, month: run.month, totals: runTotals(run) });
        toast(`Payroll ${run.month} marked as paid`);
      },
      removeRun(run) {
        S().removeRun(run.id);
        audit('payroll.deleted', run.month, 'hr');
      },
      saveRules(rules) {
        S().setRules(rules);
        audit('payroll.rules', 'Payroll rules updated', 'hr');
        toast('Payroll rules saved');
      },
    };
  }, [useH, dispatch, state.erp.users, state.tenant.id, access, audit, notes, toast]);
}
