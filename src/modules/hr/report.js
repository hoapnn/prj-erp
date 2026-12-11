// People analytics (pure): headcount, tenure, contracts due, leave, attendance and labour cost.
import { bucketMonths, groupSum, monthKeys, share } from '../../platform/report/aggregate';
import { dayDiffISO } from '../../platform/report/dates';
import { LEAVE_TYPES, isWorkDay, monthRange, yearsOfService } from './data/calc';

const sumSlips = (run, key) => Object.values(run.slips || {}).reduce((s, x) => s + (x[key] || 0), 0);

/** Totals of one payroll run (gross, net, tax, employee/employer insurance, total company cost) */
export function runSummary(run) {
  const count = Object.keys(run.slips || {}).length;
  const cost = sumSlips(run, 'cost');
  return { id: run.id, month: run.month, status: run.status, count, gross: sumSlips(run, 'gross'), net: sumSlips(run, 'net'), tax: sumSlips(run, 'tax'), insEmp: sumSlips(run, 'insEmp'), insEr: sumSlips(run, 'insEr'), cost, perHead: count ? Math.round(cost / count) : 0 };
}

/**
 * rows: staff rows ({ id, name, status, joined, deptName, profile: { contract, contractEnd } }), leave: requests,
 * attendance: { 'user|day': [in, out] }, runs: payroll runs. `month` (YYYY-MM) is the attendance month.
 */
export function hrReport({ rows, leave, attendance, runs, holidays, today, month = today.slice(0, 7), dueWithin = 60 }) {
  const active = rows.filter((r) => r.status === 'active');
  const year = today.slice(0, 4);

  const tenure = { lt1: 0, y1: 0, y3: 0, y5: 0 };
  let tenureSum = 0;
  for (const r of active) {
    const y = yearsOfService(r.joined, today);
    tenureSum += y;
    tenure[y < 1 ? 'lt1' : y < 3 ? 'y1' : y < 5 ? 'y3' : 'y5'] += 1;
  }

  const contractsDue = active
    .filter((r) => r.profile.contract !== 'indefinite' && r.profile.contractEnd)
    .map((r) => ({ id: r.id, name: r.name, deptName: r.deptName, contract: r.profile.contract, end: r.profile.contractEnd, daysLeft: dayDiffISO(today, r.profile.contractEnd) }))
    .filter((c) => c.daysLeft <= dueWithin)
    .sort((a, b) => a.daysLeft - b.daysLeft || a.name.localeCompare(b.name));

  const approved = leave.filter((l) => l.status === 'approved' && l.from.startsWith(year));
  const names = Object.fromEntries(rows.map((r) => [r.id, r.name]));
  const months = monthKeys(12, today);
  const leaveReport = {
    byType: groupSum(approved, (l) => l.type, (l) => l.days),
    byMonth: bucketMonths(approved, (l) => l.from, (l) => l.days, months),
    pending: leave.filter((l) => l.status === 'pending').length,
    unpaidDays: approved.filter((l) => !LEAVE_TYPES[l.type]?.paid).reduce((s, l) => s + l.days, 0),
    top: groupSum(approved, (l) => l.user, (l) => l.days).slice(0, 5).map((g) => ({ ...g, name: names[g.key] || g.key })),
  };

  // attendance of one month, the way the Attendance screen colours it: late = in after 09:00, absent = past working day with no record
  const [from, to] = monthRange(month);
  let ok = 0;
  let late = 0;
  let absent = 0;
  let onLeave = 0;
  let hours = 0;
  let timed = 0;
  for (const r of active) {
    for (let d = from; d <= to; d = new Date(Date.parse(`${d}T00:00:00Z`) + 864e5).toISOString().slice(0, 10)) {
      if (!isWorkDay(d, holidays) || d < r.joined) continue;
      if (leave.some((l) => l.user === r.id && l.status === 'approved' && l.from <= d && d <= l.to)) {
        onLeave += 1;
        continue;
      }
      const rec = attendance[`${r.id}|${d}`];
      if (rec) {
        if (rec[0] > '09:00') late += 1;
        else ok += 1;
        if (rec[1]) {
          hours += (Number(rec[1].slice(0, 2)) * 60 + Number(rec[1].slice(3)) - Number(rec[0].slice(0, 2)) * 60 - Number(rec[0].slice(3))) / 60;
          timed += 1;
        }
      } else if (d < today) absent += 1;
    }
  }
  const worked = ok + late;

  const summaries = runs.map(runSummary).sort((a, b) => a.month.localeCompare(b.month));
  const latest = summaries.at(-1) || null;
  const deptOf = Object.fromEntries(rows.map((r) => [r.id, r.deptName || '—']));
  const latestRun = latest && runs.find((r) => r.id === latest.id);
  const costByDept = latestRun ? groupSum(Object.entries(latestRun.slips || {}), ([id]) => deptOf[id], ([, s]) => s.cost) : [];

  return {
    headcount: { active: active.length, invited: rows.filter((r) => r.status === 'invited').length, suspended: rows.filter((r) => r.status === 'suspended').length, total: rows.length },
    hires90: active.filter((r) => dayDiffISO(r.joined, today) <= 90 && r.joined <= today).length,
    hiresByMonth: { months, values: bucketMonths(rows, (r) => r.joined, () => 1, months) },
    tenure: { ...tenure, avg: active.length ? Math.round((tenureSum / active.length) * 10) / 10 : null },
    byDept: groupSum(active, (r) => r.deptName),
    byContract: groupSum(active, (r) => r.profile.contract),
    contractsDue,
    leave: leaveReport,
    attendance: { month, ok, late, absent, onLeave, worked, rate: share(worked, worked + absent), punctuality: share(ok, worked), avgHours: timed ? Math.round((hours / timed) * 10) / 10 : null },
    payroll: { runs: summaries, latest, costByDept },
  };
}
