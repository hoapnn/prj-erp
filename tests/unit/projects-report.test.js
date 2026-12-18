import { describe, expect, it } from 'vitest';
import { mondayOf, plannedShare, projectsReport } from '../../src/modules/projects/report';

const today = '2026-11-23'; // Monday
const stats = (o) => ({ health: 'ok', progress: 0, cost: 0, revenue: 0, ...o });
const projects = [
  { id: 'a', number: 'A', name: 'Alpha', status: 'active', start: '2026-11-01', end: '2026-12-01', budget: 1000, stats: stats({ progress: 0.2, cost: 600, revenue: 2000, health: 'risk' }) },
  { id: 'b', number: 'B', name: 'Beta', status: 'active', start: '2026-11-13', end: '2026-12-23', budget: 500, stats: stats({ progress: 0.5, cost: 100 }) },
  { id: 'c', number: 'C', name: 'Gamma', status: 'done', start: '2026-10-01', end: '2026-10-31', budget: 300, stats: stats({ progress: 1, cost: 400, revenue: 1000, health: 'closed' }) },
  { id: 'x', number: 'X', name: 'Dropped', status: 'cancelled', budget: 9999, stats: stats({ cost: 9999, health: 'closed' }) },
];
const tasks = [
  { id: 't1', project: 'a', status: 'done', estimate: 10, doneAt: '2026-11-20', assignee: 'u1' },
  { id: 't2', project: 'a', status: 'doing', estimate: 4, due: '2026-11-20', assignee: 'u1' },
  { id: 't3', project: 'b', status: 'todo', estimate: 0, due: '2026-11-30', assignee: 'u2' },
  { id: 't4', project: 'b', status: 'done', estimate: 8, doneAt: '2026-11-10', assignee: 'u2' },
  { id: 't9', project: 'zzz', status: 'todo', due: '2026-01-01', assignee: 'u3' },
];
const E = (id, project, task, user, date, hours, status = 'approved') => ({ id, project, task, user, date, hours, status });
const time = [
  E('1', 'a', 't1', 'u1', '2026-11-18', 12),
  E('2', 'a', 't2', 'u1', '2026-11-19', 20),
  E('3', 'b', 't4', 'u2', '2026-11-11', 6),
  E('4', 'b', 't4', 'u2', '2026-10-01', 4),
  E('5', 'b', 't3', 'u2', '2026-11-12', 50, 'rejected'),
];
const milestones = [
  { id: 'm1', project: 'a', name: 'Pilot', due: '2026-11-18', done: false },
  { id: 'm2', project: 'b', name: 'Go-live', due: '2026-12-10', done: false },
  { id: 'm3', project: 'b', name: 'Kick-off', due: '2026-11-13', done: true },
  { id: 'm4', project: 'b', name: 'Far', due: '2027-03-01', done: false },
  { id: 'm5', project: 'c', name: 'Closed project', due: '2026-10-01', done: false },
];
const r = projectsReport({ projects, tasks, milestones, time, today });

describe('projectsReport', () => {
  it('finds Monday and planned share', () => {
    expect(mondayOf('2026-11-23')).toBe('2026-11-23');
    expect(mondayOf('2026-11-29')).toBe('2026-11-23'); // Sunday
    expect(mondayOf('2026-11-25')).toBe('2026-11-23');
    expect(plannedShare({ start: '2026-11-01', end: '2026-12-01' }, today)).toBeCloseTo(22 / 30);
    expect(plannedShare({ start: '2026-11-01', end: '2026-12-01' }, '2027-01-01')).toBe(1);
    expect(plannedShare({ start: '2026-11-01' }, today)).toBeNull();
  });
  it('counts health and portfolio money without cancelled projects', () => {
    expect(r.total).toBe(4);
    expect(r.active).toBe(2);
    expect(r.health).toEqual({ ok: 1, risk: 1, off: 0, closed: 2 });
    expect(r.budget).toBe(1800);
    expect(r.cost).toBe(1100);
    expect(r.revenue).toBe(3000);
    expect(r.margin).toBe(1400 + 600);
    expect(r.budgetUsed).toBe(61);
  });
  it('compares progress with the calendar and ranks the worst first', () => {
    expect(r.schedule.map((x) => x.id)).toEqual(['a', 'b']);
    expect(r.schedule[0].variance).toBeCloseTo(0.2 - 22 / 30);
    expect(r.behind).toBe(1); // b: 0.5 vs 10/40 = 0.25 is ahead
  });
  it('measures utilisation on the last four weeks, rejected hours excluded', () => {
    expect(r.utilization).toEqual([{ user: 'u1', hours: 32, rate: 20 }, { user: 'u2', hours: 6, rate: 4 }]);
    expect(r.avgUtilization).toBe(12);
    expect(r.recentHours).toBe(38);
    expect(r.hoursByProject.map((g) => [g.key, g.value])).toEqual([['Alpha', 32], ['Beta', 6]]);
  });
  it('compares estimates with hours on finished tasks', () => {
    // t1: est 10, actual 12; t4: est 8, actual 10 → 22 / 18
    expect(r.estimate).toMatchObject({ tasks: 2, estimated: 18, actual: 22, ratio: 122 });
  });
  it('counts tasks, overdue work and weekly throughput', () => {
    expect(r.tasksByStatus).toEqual({ todo: 1, doing: 1, review: 0, done: 2 });
    expect(r.overdue).toBe(1);
    expect(r.overdueByUser.map((g) => [g.key, g.value])).toEqual([['u1', 1]]);
    expect(r.weekStarts).toHaveLength(8);
    expect(r.weekStarts[7]).toBe('2026-11-23');
    expect(r.doneByWeek[6]).toBe(1); // week of 16 Nov: t1 (20 Nov)
    expect(r.doneByWeek[5]).toBe(1); // week of 9 Nov: t4 (10 Nov)
    expect(r.doneByWeek.reduce((s, x) => s + x, 0)).toBe(2);
  });
  it('lists late and coming milestones of live projects only', () => {
    expect(r.lateMilestones.map((m) => [m.name, m.daysLate, m.project])).toEqual([['Pilot', 5, 'Alpha']]);
    expect(r.nextMilestones.map((m) => [m.name, m.inDays])).toEqual([['Go-live', 17]]);
  });
  it('copes with an empty portfolio', () => {
    const e = projectsReport({ projects: [], tasks: [], milestones: [], time: [], today });
    expect(e.active).toBe(0);
    expect(e.avgUtilization).toBeNull();
    expect(e.estimate.ratio).toBeNull();
    expect(e.budgetUsed).toBe(0);
  });
});
