// HR module manifest: people, leave, attendance, payroll.
import { BarChart3, CalendarDays, Clock, LayoutGrid, Users, UsersRound, Wallet } from 'lucide-react';
import { stripAccents } from '../../platform/clock';
import { defineModule } from '../../platform/registry';
import { useApprovals } from '../../platform/store';
import Topbar from './components/Topbar';
import messages from './messages';
import Attendance from './pages/Attendance';
import Dashboard from './pages/Dashboard';
import Employees from './pages/Employees';
import Leave from './pages/Leave';
import Payroll from './pages/Payroll';
import Reports from './pages/Reports';
import { HrProvider, HrService, useHr, useStaff } from './store';

export default defineModule({
  id: 'hr',
  name: 'People & HR',
  description: 'People, leave, attendance and payroll',
  icon: UsersRound,
  color: '#b8572a',
  theme: 'clay',
  home: 'hr',
  messages,
  pages: {
    hr: { path: '', component: Dashboard, perm: ['dashboard'] },
    'hr-employees': { path: 'employees', component: Employees, perm: ['employees'] },
    'hr-leave': { path: 'leave', component: Leave, perm: ['leave'] },
    'hr-attendance': { path: 'attendance', component: Attendance, perm: ['attendance'] },
    'hr-payroll': { path: 'payroll', component: Payroll, perm: ['payroll'] },
    'hr-reports': { path: 'reports', component: Reports, perm: ['reports'] },
  },
  nav: [
    { id: 'hr', label: 'hr.nav.dashboard', icon: LayoutGrid, perm: ['dashboard'] },
    { id: 'hr-employees', label: 'hr.nav.employees', icon: Users, perm: ['employees'] },
    { id: 'hr-leave', label: 'hr.nav.leave', icon: CalendarDays, perm: ['leave'], badge: 'leave' },
    { id: 'hr-attendance', label: 'hr.nav.attendance', icon: Clock, perm: ['attendance'] },
    { id: 'hr-payroll', label: 'hr.nav.payroll', icon: Wallet, perm: ['payroll'] },
    { id: 'hr-reports', label: 'hr.nav.reports', icon: BarChart3, perm: ['reports'] },
  ],
  Provider: HrProvider,
  services: [HrService],
  Topbar,
  taskPage: 'hr-leave',
  useBadges() {
    const ap = useApprovals();
    return { leave: ap.waiting.filter((a) => a.module === 'hr').length };
  },
  useSearch(q) {
    const staff = useStaff();
    const s = stripAccents(q.trim().toLowerCase());
    if (s.length < 2) return [];
    return staff.rows
      .filter((u) => stripAccents(`${u.name} ${u.code}`.toLowerCase()).includes(s))
      .slice(0, 4)
      .map((u) => ({ group: 'People & HR · Employees', label: `${u.name} · ${u.code}`, meta: u.title, page: 'hr-employees', params: { employee: u.id } }));
  },
});
