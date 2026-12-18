// Field Service manifest: tickets from serial numbers, warranty / AMC cover, SLA, dispatch, van stock and sign-off.
import { BarChart3, Headset, LayoutGrid, PackageSearch, Ticket, Truck } from 'lucide-react';
import { defineModule } from '../../platform/registry';
import { makeTopbar } from '../../ui/modkit';
import messages from './messages';
import Base from './pages/Base';
import Dashboard from './pages/Dashboard';
import Field from './pages/Field';
import Reports from './pages/Reports';
import Tickets from './pages/Tickets';
import { OPEN, ServiceProvider, useSv } from './store';

export default defineModule({
  id: 'service',
  name: 'Field Service',
  description: 'Tickets by serial number, warranty and AMC, SLA, dispatch and van stock',
  icon: Headset,
  color: '#2f7d6d',
  theme: 'harbor',
  home: 'service',
  messages,
  pages: {
    service: { path: '', component: Dashboard, perm: ['dashboard'] },
    'service-tickets': { path: 'tickets', component: Tickets, perm: ['tickets'] },
    'service-base': { path: 'base', component: Base, perm: ['base'] },
    'service-field': { path: 'field', component: Field, perm: ['field'] },
    'service-reports': { path: 'reports', component: Reports, perm: ['reports'] },
  },
  nav: [
    { id: 'service', label: 'service.nav.dashboard', icon: LayoutGrid, perm: ['dashboard'] },
    { id: 'service-tickets', label: 'service.nav.tickets', icon: Ticket, perm: ['tickets'], badge: 'open' },
    { id: 'service-base', label: 'service.nav.base', icon: PackageSearch, perm: ['base'] },
    { id: 'service-field', label: 'service.nav.field', icon: Truck, perm: ['field'] },
    { id: 'service-reports', label: 'service.nav.reports', icon: BarChart3, perm: ['reports'] },
  ],
  Provider: ServiceProvider,
  Topbar: makeTopbar({ create: { page: 'service-tickets', label: 'service.newTicket' } }),
  useBadges() {
    const tk = useSv((s) => s.tickets);
    return { open: tk.filter((x) => OPEN.includes(x.status) && x.priority === 'urgent').length };
  },
});
