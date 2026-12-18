import { BadgePercent, CalendarRange, UserPlus, Building2, CalendarDays, ChartPie, CircleHelp, Inbox, LayoutGrid, SlidersHorizontal, SquareCheck, SquareKanban, Users } from 'lucide-react';

// perm: [resource, action?] in the CRM; label: i18n key
export const CRM_NAV = [
  { id: 'dashboard', label: 'shell.nav.dashboard', icon: LayoutGrid, perm: ['dashboard'] },
  { id: 'quarter', label: 'crmLeads.nav.quarter', icon: CalendarRange, perm: ['dashboard'] },
  { id: 'inbox', label: 'shell.nav.inbox', icon: Inbox, badge: 'inbox', perm: ['inbox'] },
  { id: 'leads', label: 'crmLeads.nav.leads', icon: UserPlus, perm: ['contacts'], children: ['lead'] },
  { id: 'contacts', label: 'shell.nav.contacts', icon: Users, perm: ['contacts'] },
  { id: 'companies', label: 'shell.nav.companies', icon: Building2, perm: ['companies'] },
  { id: 'deals', label: 'shell.nav.deals', icon: SquareKanban, perm: ['deals'] },
  { id: 'tasks', label: 'shell.nav.tasks', icon: SquareCheck, badge: 'tasks', perm: ['tasks'] },
  { id: 'calendar', label: 'shell.nav.calendar', icon: CalendarDays, perm: ['calendar'] },
  { id: 'reports', label: 'shell.nav.reports', icon: ChartPie, perm: ['reports'] },
  { id: 'commission', label: 'crm.nav.commission', icon: BadgePercent, perm: ['reports'] },
];
export const CRM_NAV_BOTTOM = [
  { id: 'preferences', label: 'shell.nav.settings', icon: SlidersHorizontal, children: ['integrations'] },
  { id: 'help', label: 'shell.nav.help', icon: CircleHelp },
];
