import { describe, expect, it } from 'vitest';
import { HOLIDAYS } from '../../src/modules/hr/data/calc';
import { hrReport, runSummary } from '../../src/modules/hr/report';

const TODAY = '2026-11-23'; // a Monday
const P = (contract = 'indefinite', contractEnd = '') => ({ contract, contractEnd });
const rows = [
  { id: 'a', name: 'An', status: 'active', joined: '2019-03-01', deptName: 'Sales', profile: P() },
  { id: 'b', name: 'Bình', status: 'active', joined: '2026-10-01', deptName: 'Sales', profile: P('probation', '2026-12-01') },
  { id: 'c', name: 'Chi', status: 'active', joined: '2024-06-15', deptName: 'Ops', profile: P('fixed', '2026-11-20') },
  { id: 'd', name: 'Dũng', status: 'suspended', joined: '2022-01-10', deptName: 'Ops', profile: P() },
  { id: 'e', name: 'Em', status: 'invited', joined: '2026-11-20', deptName: 'Ops', profile: P() },
  { id: 'f', name: 'Phúc', status: 'active', joined: '2025-01-01', deptName: 'Ops', profile: P('fixed', '2027-06-01') },
];
const leave = [
  { id: 1, user: 'a', type: 'annual', from: '2026-08-03', to: '2026-08-07', days: 5, status: 'approved' },
  { id: 2, user: 'c', type: 'unpaid', from: '2026-11-18', to: '2026-11-18', days: 1, status: 'approved' },
  { id: 3, user: 'a', type: 'sick', from: '2026-11-10', to: '2026-11-11', days: 2, status: 'approved' },
  { id: 4, user: 'b', type: 'annual', from: '2026-12-07', to: '2026-12-09', days: 3, status: 'pending' },
];
const attendance = {
  'a|2026-11-02': ['08:50', '18:00'], 'a|2026-11-03': ['09:20', '18:10'], 'a|2026-11-04': ['08:55', null],
  'b|2026-11-02': ['08:45', '17:45'],
};
const slip = (gross, net, tax, insEmp, insEr) => ({ gross, net, tax, insEmp, insEr, cost: gross + insEr });
const runs = [
  { id: 'r1', month: '2026-09', status: 'paid', slips: { a: slip(10, 8, 1, 1, 2), c: slip(20, 16, 2, 2, 4) } },
  { id: 'r2', month: '2026-10', status: 'paid', slips: { a: slip(10, 8, 1, 1, 2), c: slip(20, 16, 2, 2, 4), f: slip(30, 24, 3, 3, 6) } },
];
const r = hrReport({ rows, leave, attendance, runs, holidays: HOLIDAYS, today: TODAY });

describe('hrReport', () => {
  it('counts people by status and splits the active ones', () => {
    expect(r.headcount).toEqual({ active: 4, invited: 1, suspended: 1, total: 6 });
    expect(r.byDept.map((g) => [g.key, g.value])).toEqual([['Ops', 2], ['Sales', 2]]);
    expect(Object.fromEntries(r.byContract.map((g) => [g.key, g.value]))).toEqual({ indefinite: 1, probation: 1, fixed: 2 });
  });
  it('buckets tenure in whole years and averages it', () => {
    expect(r.tenure).toMatchObject({ lt1: 1, y1: 2, y3: 0, y5: 1 }); // An 7y, Bình 0y, Chi 2y, Phúc 1y
    expect(r.tenure.avg).toBe(2.5);
  });
  it('counts hires in the last 90 days and by month', () => {
    expect(r.hires90).toBe(1);
    expect(r.hiresByMonth.values.at(-1)).toBe(1); // Em, invited, joins in November
    expect(r.hiresByMonth.values.at(-2)).toBe(1); // Bình in October
  });
  it('lists contracts ending within 60 days, expired ones first', () => {
    expect(r.contractsDue.map((c) => [c.id, c.daysLeft])).toEqual([['c', -3], ['b', 8]]);
  });
  it('sums approved leave of the year only', () => {
    expect(Object.fromEntries(r.leave.byType.map((g) => [g.key, g.value]))).toEqual({ annual: 5, sick: 2, unpaid: 1 });
    expect(r.leave.pending).toBe(1);
    expect(r.leave.unpaidDays).toBe(3); // days the company does not pay: sick (social insurance) 2 + unpaid 1
    expect(r.leave.top[0]).toMatchObject({ key: 'a', name: 'An', value: 7 });
    expect(r.leave.byMonth.at(-1)).toBe(3); // November: sick 2 + unpaid 1
  });
  it('rates attendance like the Attendance screen', () => {
    // An: 2 Nov on time, 3 Nov late, 4 Nov on time (no check-out); 10-11 Nov sick leave; the other past working days absent
    expect(r.attendance.late).toBe(1);
    expect(r.attendance.ok).toBe(3); // An 2 and 4 Nov, Bình 2 Nov
    expect(r.attendance.onLeave).toBeGreaterThan(0);
    expect(r.attendance.absent).toBeGreaterThan(0);
    expect(r.attendance.rate).toBe(Math.round((4 / (4 + r.attendance.absent)) * 100));
    expect(r.attendance.punctuality).toBe(75);
    expect(r.attendance.avgHours).toBe(9); // 9h10, 8h50 and 9h00
  });
  it('summarises payroll runs and the latest cost by department', () => {
    expect(r.payroll.runs.map((x) => x.month)).toEqual(['2026-09', '2026-10']);
    expect(r.payroll.latest).toMatchObject({ month: '2026-10', count: 3, gross: 60, cost: 72, perHead: 24 });
    expect(Object.fromEntries(r.payroll.costByDept.map((g) => [g.key, g.value]))).toEqual({ Sales: 12, Ops: 60 });
    expect(runSummary({ id: 'x', month: '2026-01', slips: {} })).toMatchObject({ count: 0, perHead: 0, cost: 0 });
  });
  it('copes with nobody', () => {
    const e = hrReport({ rows: [], leave: [], attendance: {}, runs: [], holidays: HOLIDAYS, today: TODAY });
    expect(e.tenure.avg).toBe(null);
    expect(e.attendance.avgHours).toBe(null);
    expect(e.payroll.latest).toBe(null);
  });
});
