// Projects module manifest: projects with a team, tasks on a board or a list, milestones, weekly timesheets
// approved by the project manager, and budgets fed by time, expenses and Purchasing's vendor bills. Clients come
// from the shared partner directory; CRM deals and Sales orders are linked through events.
import { BarChart3, CalendarClock, FolderKanban, LayoutGrid, ListChecks } from 'lucide-react';
import { stripAccents } from '../../platform/clock';
import { defineModule } from '../../platform/registry';
import { useAccess, useApprovals } from '../../platform/store';
import Topbar from './components/Topbar';
import { COUNTERS } from './data/seed';
import messages from './messages';
import { useGlance } from './glance';
import './messages.more';
import Dashboard from './pages/Dashboard';
import Project from './pages/Project';
import Projects from './pages/Projects';
import Reports from './pages/Reports';
import Tasks from './pages/Tasks';
import Timesheets from './pages/Timesheets';
import { ProjectsProvider, ProjectsService, isOverdue, useProj, useProjects } from './store';

export default defineModule({
  id: 'projects',
  name: 'Projects',
  description: 'Projects, tasks, timesheets',
  icon: FolderKanban,
  color: '#5a46b8',
  theme: 'violet',
  home: 'projects',
  messages,
  sequences: { project: { prefix: 'DA-{YYYY}-', pad: 4, next: 1 } },
  pages: {
    projects: { path: '', component: Dashboard, perm: ['dashboard'] },
    'projects-list': { path: 'list', component: Projects, perm: ['projects'] },
    'projects-project': { path: 'project', component: Project, perm: ['projects'] },
    'projects-tasks': { path: 'tasks', component: Tasks, perm: ['tasks'] },
    'projects-time': { path: 'time', component: Timesheets, perm: ['timesheets'] },
    'projects-reports': { path: 'reports', component: Reports, perm: ['reports'] },
  },
  nav: [
    { id: 'projects', label: 'projects.nav.dashboard', icon: LayoutGrid, perm: ['dashboard'] },
    { id: 'projects-list', label: 'projects.nav.list', icon: FolderKanban, perm: ['projects'], children: ['projects-project'] },
    { id: 'projects-tasks', label: 'projects.nav.tasks', icon: ListChecks, perm: ['tasks'], badge: 'tasks' },
    { id: 'projects-time', label: 'projects.nav.time', icon: CalendarClock, perm: ['timesheets'], badge: 'time' },
    { id: 'projects-reports', label: 'projects.nav.reports', icon: BarChart3, perm: ['reports'] },
  ],
  Provider: ProjectsProvider,
  services: [ProjectsService],
  Topbar,
  taskPage: 'projects-tasks',
  useGlance,
  useBadges() {
    const access = useAccess();
    const tasks = useProj((s) => s.tasks);
    const approvals = useApprovals();
    return { tasks: tasks.filter((t) => t.assignee === access.me.id && isOverdue(t)).length, time: approvals.waiting.filter((a) => a.module === 'projects').length };
  },
  useSearch(q) {
    const projects = useProjects();
    const tasks = useProj((s) => s.tasks);
    const access = useAccess();
    const s = stripAccents(q.trim().toLowerCase());
    if (s.length < 2 || !access.can('projects', 'projects')) return [];
    const has = (x) => stripAccents(x.toLowerCase()).includes(s);
    const ids = new Set(projects.map((p) => p.id));
    return [
      ...projects.filter((p) => has(`${p.number} ${p.code} ${p.name} ${p.clientName}`)).slice(0, 3).map((p) => ({ group: 'Projects', label: `${p.code} · ${p.name}`, meta: p.clientName || p.number, page: 'projects-project', params: { project: p.id } })),
      ...tasks.filter((t) => ids.has(t.project) && has(`${t.key} ${t.title}`)).slice(0, 3).map((t) => ({ group: 'Projects · Tasks', label: `${t.key} · ${t.title}`, meta: t.due || '', page: 'projects-project', params: { project: t.project, task: t.id, tab: 'tasks' } })),
    ];
  },
  seed: { counters: (tenantId) => COUNTERS[tenantId] || {} },
});
