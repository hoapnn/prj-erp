// Projects analysis (pure): portfolio health and money, schedule vs progress, team utilisation, estimate accuracy,
// task throughput and milestones. Projects arrive with their `stats` already worked out by the store (projectStats).
import { bucketMonths, groupSum, monthKeys, share } from '../../platform/report/aggregate';
import { dayDiffISO, plusDays } from '../../platform/report/dates';

const CLOSED = ['done', 'cancelled'];
export const WINDOW_DAYS = 28;
export const WEEK_HOURS = 40;

/** Monday of the week that holds `iso` */
export const mondayOf = (iso) => {
  const dow = new Date(`${iso}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return plusDays(iso, -((dow + 6) % 7));
};

/** How far through its dates a project should be, 0..1 (null without both dates) */
export function plannedShare(p, today) {
  if (!p.start || !p.end) return null;
  const span = dayDiffISO(p.start, p.end);
  if (span <= 0) return today >= p.end ? 1 : 0;
  return Math.min(1, Math.max(0, dayDiffISO(p.start, today) / span));
}

/** projects: [{ ...project, stats }], tasks, milestones, time entries; today as ISO day */
export function projectsReport({ projects, tasks, milestones, time, today, weeks = 8 }) {
  const live = projects.filter((p) => !CLOSED.includes(p.status));
  const ids = new Set(projects.map((p) => p.id));
  const myTasks = tasks.filter((t) => ids.has(t.project));
  const entries = time.filter((e) => ids.has(e.project) && e.status !== 'rejected');
  const from = plusDays(today, -WINDOW_DAYS);
  const recent = entries.filter((e) => e.date > from && e.date <= today);

  const health = { ok: 0, risk: 0, off: 0, closed: 0 };
  for (const p of projects) health[p.stats.health] += 1;
  const money = projects.filter((p) => p.status !== 'cancelled');
  const budget = money.reduce((s, p) => s + (Number(p.budget) || 0), 0);
  const cost = money.reduce((s, p) => s + p.stats.cost, 0);
  const withRevenue = money.filter((p) => p.stats.revenue > 0);
  const revenue = withRevenue.reduce((s, p) => s + p.stats.revenue, 0);
  const margin = withRevenue.reduce((s, p) => s + p.stats.revenue - p.stats.cost, 0);

  const schedule = live
    .map((p) => {
      const plan = plannedShare(p, today);
      return { id: p.id, number: p.number, name: p.name, progress: p.stats.progress, plan, variance: plan === null ? null : p.stats.progress - plan };
    })
    .filter((x) => x.plan !== null)
    .sort((a, b) => a.variance - b.variance);

  const byUser = groupSum(recent, (e) => e.user, (e) => Number(e.hours));
  const utilization = byUser.map((g) => ({ user: g.key, hours: g.value, rate: Math.round((g.value / ((WINDOW_DAYS / 7) * WEEK_HOURS)) * 100) }));

  // estimate accuracy: finished tasks that had an estimate, against the hours booked on them
  const actual = {};
  for (const e of entries) actual[e.task] = (actual[e.task] || 0) + Number(e.hours);
  const measured = myTasks.filter((t) => t.status === 'done' && t.estimate > 0 && actual[t.id] > 0);
  const est = measured.reduce((s, t) => s + t.estimate, 0);
  const act = measured.reduce((s, t) => s + actual[t.id], 0);

  const start = mondayOf(today);
  const weekStarts = Array.from({ length: weeks }, (_, i) => plusDays(start, (i - weeks + 1) * 7));
  const doneByWeek = weekStarts.map((w) => myTasks.filter((t) => t.doneAt && t.doneAt >= w && t.doneAt < plusDays(w, 7)).length);

  const open = myTasks.filter((t) => t.status !== 'done');
  const overdue = open.filter((t) => t.due && t.due < today);
  const months = monthKeys(12, today);
  const liveIds = new Set(live.map((p) => p.id));
  const ms = milestones.filter((m) => liveIds.has(m.project) && !m.done);
  const nameOf = Object.fromEntries(projects.map((p) => [p.id, p.name]));

  return {
    total: projects.length,
    active: live.length,
    health,
    budget, cost, revenue, margin,
    budgetUsed: share(cost, budget),
    schedule,
    behind: schedule.filter((x) => x.variance < -0.15).length,
    utilization,
    avgUtilization: utilization.length ? Math.round(utilization.reduce((s, u) => s + u.rate, 0) / utilization.length) : null,
    hoursByProject: groupSum(recent, (e) => nameOf[e.project], (e) => Number(e.hours)),
    recentHours: recent.reduce((s, e) => s + Number(e.hours), 0),
    months,
    hoursByMonth: bucketMonths(entries, (e) => e.date, (e) => Number(e.hours), months),
    estimate: { tasks: measured.length, estimated: est, actual: act, ratio: est ? Math.round((act / est) * 100) : null },
    tasksByStatus: { todo: myTasks.filter((t) => t.status === 'todo').length, doing: myTasks.filter((t) => t.status === 'doing').length, review: myTasks.filter((t) => t.status === 'review').length, done: myTasks.filter((t) => t.status === 'done').length },
    overdue: overdue.length,
    overdueByUser: groupSum(overdue, (t) => t.assignee || '', () => 1),
    weekStarts,
    doneByWeek,
    lateMilestones: ms.filter((m) => m.due < today).map((m) => ({ ...m, project: nameOf[m.project], daysLate: dayDiffISO(m.due, today) })).sort((a, b) => b.daysLate - a.daysLate),
    nextMilestones: ms.filter((m) => m.due >= today && m.due <= plusDays(today, 30)).map((m) => ({ ...m, project: nameOf[m.project], inDays: dayDiffISO(today, m.due) })).sort((a, b) => a.inDays - b.inDays),
  };
}
