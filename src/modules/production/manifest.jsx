// Production module manifest: items and BOM versions, routings and work centres, MPS/MRP, production orders,
// shop-floor confirmations (MES), standard costing and OEE.
import { Cog, Factory, Gauge, LayoutGrid, ListChecks, Network, Package, Wrench } from 'lucide-react';
import { defineModule } from '../../platform/registry';
import { makeTopbar } from '../../ui/modkit';
import messages from './messages';
import Dashboard from './pages/Dashboard';
import Items from './pages/Items';
import Orders from './pages/Orders';
import Planning from './pages/Planning';
import Reports from './pages/Reports';
import Routing from './pages/Routing';
import Shopfloor from './pages/Shopfloor';
import { ProductionProvider, ProductionService, useProd } from './store';

export default defineModule({
  id: 'production',
  name: 'Production',
  description: 'BOM, routing, MRP, production orders, shop floor and OEE',
  icon: Factory,
  color: '#a35f1c',
  theme: 'sand',
  home: 'production',
  messages,
  pages: {
    production: { path: '', component: Dashboard, perm: ['dashboard'] },
    'production-items': { path: 'items', component: Items, perm: ['items'] },
    'production-routing': { path: 'routing', component: Routing, perm: ['routing'] },
    'production-planning': { path: 'planning', component: Planning, perm: ['planning'] },
    'production-orders': { path: 'orders', component: Orders, perm: ['orders'] },
    'production-shopfloor': { path: 'shopfloor', component: Shopfloor, perm: ['shopfloor'] },
    'production-reports': { path: 'reports', component: Reports, perm: ['costing'] },
  },
  nav: [
    { id: 'production', label: 'production.nav.dashboard', icon: LayoutGrid, perm: ['dashboard'] },
    { id: 'production-items', label: 'production.nav.items', icon: Package, perm: ['items'] },
    { id: 'production-routing', label: 'production.nav.routing', icon: Wrench, perm: ['routing'] },
    { id: 'production-planning', label: 'production.nav.planning', icon: Network, perm: ['planning'] },
    { id: 'production-orders', label: 'production.nav.orders', icon: ListChecks, perm: ['orders'] },
    { id: 'production-shopfloor', label: 'production.nav.shopfloor', icon: Cog, perm: ['shopfloor'] },
    { id: 'production-reports', label: 'production.nav.reports', icon: Gauge, perm: ['costing'] },
  ],
  Provider: ProductionProvider,
  services: [ProductionService],
  Topbar: makeTopbar({ create: { page: 'production-orders', label: 'production.newOrder' } }),
  useBadges() {
    const orders = useProd((s) => s.orders);
    return { orders: orders.filter((o) => o.status === 'planned').length };
  },
});
