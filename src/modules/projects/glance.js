// What Projects shows on Home: overdue tasks and projects behind their dates.
import { useMemo } from 'react';
import { TODAY_ISO } from '../../platform/format';
import { useAccess } from '../../platform/store';
import { projectsReport } from './report';
import { useProj, useProjectStats } from './store';

export function useGlance() {
  const access = useAccess();
  const projects = useProjectStats();
  const tasks = useProj((s) => s.tasks);
  const milestones = useProj((s) => s.milestones);
  const time = useProj((s) => s.time);
  const r = useMemo(() => projectsReport({ projects, tasks, milestones, time, today: TODAY_ISO }), [projects, tasks, milestones, time]);
  if (!access.can('projects', 'projects')) return [];
  return [
    { id: 'proj-active', label: 'home.glance.projectsActive', value: r.active, note: r.behind ? { key: 'home.glance.behind', params: { count: r.behind } } : null, warn: r.behind > 0, page: 'projects-list' },
    { id: 'proj-overdue', label: 'home.glance.projectsOverdue', value: r.overdue, warn: r.overdue > 0, page: 'projects-tasks' },
  ];
}
