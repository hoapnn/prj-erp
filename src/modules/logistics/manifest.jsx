// Logistics manifest: WMS (lots, FEFO, putaway, cycle counts, traceability) and TMS (load plan, route, e-POD).
import { ClipboardCheck, LayoutGrid, PackageCheck, Route, Truck, Warehouse } from 'lucide-react';
import { defineModule } from '../../platform/registry';
import { makeTopbar } from '../../ui/modkit';
import messages from './messages';
import Counts from './pages/Counts';
import Dashboard from './pages/Dashboard';
import Picking from './pages/Picking';
import Stock from './pages/Stock';
import Transport from './pages/Transport';
import { LogisticsProvider, LogisticsService, useLg } from './store';

export default defineModule({
  id: 'logistics',
  name: 'Logistics',
  description: 'Warehouse lots, FEFO picking, cycle counts, load planning and e-POD',
  icon: Truck,
  color: '#8a5a2b',
  theme: 'sand',
  home: 'logistics',
  messages,
  pages: {
    logistics: { path: '', component: Dashboard, perm: ['dashboard'] },
    'logistics-stock': { path: 'stock', component: Stock, perm: ['stock'] },
    'logistics-picking': { path: 'picking', component: Picking, perm: ['picking'] },
    'logistics-counts': { path: 'counts', component: Counts, perm: ['counts'] },
    'logistics-transport': { path: 'transport', component: Transport, perm: ['transport'] },
  },
  nav: [
    { id: 'logistics', label: 'logistics.nav.dashboard', icon: LayoutGrid, perm: ['dashboard'] },
    { id: 'logistics-stock', label: 'logistics.nav.stock', icon: Warehouse, perm: ['stock'] },
    { id: 'logistics-picking', label: 'logistics.nav.picking', icon: PackageCheck, perm: ['picking'], badge: 'open' },
    { id: 'logistics-counts', label: 'logistics.nav.counts', icon: ClipboardCheck, perm: ['counts'] },
    { id: 'logistics-transport', label: 'logistics.nav.transport', icon: Route, perm: ['transport'] },
  ],
  Provider: LogisticsProvider,
  services: [LogisticsService],
  Topbar: makeTopbar({ create: { page: 'logistics-stock', label: 'logistics.stock.receive' } }),
  useBadges() {
    const o = useLg((s) => s.orders);
    return { open: o.filter((x) => ['open', 'backorder'].includes(x.status)).length };
  },
});
