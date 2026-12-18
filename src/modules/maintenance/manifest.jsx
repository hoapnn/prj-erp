// Maintenance & IoT manifest: equipment with QR labels, preventive plans (calendar or running hours), corrective
// work orders, spare parts, MTBF / MTTR, and IoT sensors whose threshold alerts open orders on their own.
import { BarChart3, CalendarClock, Cpu, LayoutGrid, ListChecks, Radio, Wrench } from 'lucide-react';
import { defineModule } from '../../platform/registry';
import { makeTopbar } from '../../ui/modkit';
import messages from './messages';
import Dashboard from './pages/Dashboard';
import Equipment from './pages/Equipment';
import Iot from './pages/Iot';
import Pm from './pages/Pm';
import Reports from './pages/Reports';
import WorkOrders from './pages/WorkOrders';
import { MaintenanceProvider, OPEN, useMt } from './store';

export default defineModule({
  id: 'maintenance',
  name: 'Maintenance & IoT',
  description: 'Equipment, PM/CM work orders, IoT sensors and MTBF/MTTR',
  icon: Wrench,
  color: '#5b6b8c',
  theme: 'harbor',
  home: 'maintenance',
  messages,
  pages: {
    maintenance: { path: '', component: Dashboard, perm: ['dashboard'] },
    'maintenance-equipment': { path: 'equipment', component: Equipment, perm: ['equipment'] },
    'maintenance-workorders': { path: 'workorders', component: WorkOrders, perm: ['workorders'] },
    'maintenance-pm': { path: 'pm', component: Pm, perm: ['pm'] },
    'maintenance-iot': { path: 'iot', component: Iot, perm: ['iot'] },
    'maintenance-reports': { path: 'reports', component: Reports, perm: ['reports'] },
  },
  nav: [
    { id: 'maintenance', label: 'maintenance.nav.dashboard', icon: LayoutGrid, perm: ['dashboard'] },
    { id: 'maintenance-equipment', label: 'maintenance.nav.equipment', icon: Cpu, perm: ['equipment'] },
    { id: 'maintenance-workorders', label: 'maintenance.nav.workorders', icon: ListChecks, perm: ['workorders'], badge: 'open' },
    { id: 'maintenance-pm', label: 'maintenance.nav.pm', icon: CalendarClock, perm: ['pm'] },
    { id: 'maintenance-iot', label: 'maintenance.nav.iot', icon: Radio, perm: ['iot'] },
    { id: 'maintenance-reports', label: 'maintenance.nav.reports', icon: BarChart3, perm: ['reports'] },
  ],
  Provider: MaintenanceProvider,
  Topbar: makeTopbar({ create: { page: 'maintenance-workorders', label: 'maintenance.newOrder' } }),
  useBadges() {
    const wos = useMt((s) => s.workOrders);
    return { open: wos.filter((w) => OPEN.includes(w.status) && w.priority === 'high').length };
  },
});
