// Sales module manifest: orders from won deals / accepted quotes, deliveries, price list, customers.
import { BarChart3, BookUser, FileSignature, LayoutGrid, LifeBuoy, Undo2, PackageSearch, ShoppingBag, SquareStack, Tags, Truck, Users } from 'lucide-react';
import { stripAccents } from '../../platform/clock';
import { fmtMoney } from '../../platform/format';
import { defineModule } from '../../platform/registry';
import Partners from '../../platform/master/Partners';
import Products from '../../platform/master/Products';
import Contracts from '../../platform/master/Contracts';
import Returns from '../../platform/master/Returns';
import Tickets from '../../platform/master/Tickets';
import { useAccess } from '../../platform/store';
import { DealActions, PartnerOrders } from './components/Contributions';
import Topbar from './components/Topbar';
import { COUNTERS } from './data/seed';
import messages from './messages';
import { useGlance } from './glance';
import Customers from './pages/Customers';
import Dashboard from './pages/Dashboard';
import Deliveries from './pages/Deliveries';
import Orders from './pages/Orders';
import PriceList from './pages/PriceList';
import Reports from './pages/Reports';
import { SalesProvider, SalesService, remaining, totalsOf, useOrders } from './store';

export default defineModule({
  id: 'sales',
  name: 'Sales',
  description: 'Orders from won deals, deliveries and the price list',
  icon: ShoppingBag,
  color: '#2c5a8f',
  theme: 'ocean',
  home: 'sales',
  messages,
  sequences: {
    order: { prefix: 'DH-{YYYY}-', pad: 4, next: 1 },
    delivery: { prefix: 'GH-{YYYY}-', pad: 4, next: 1 },
  },
  pages: {
    sales: { path: '', component: Dashboard, perm: ['dashboard'] },
    'sales-orders': { path: 'orders', component: Orders, perm: ['orders'] },
    'sales-deliveries': { path: 'deliveries', component: Deliveries, perm: ['deliveries'] },
    'sales-products': { path: 'price-list', component: PriceList, perm: ['products'] },
    'sales-customers': { path: 'customers', component: Customers, perm: ['customers'] },
    'sales-reports': { path: 'reports', component: Reports, perm: ['reports'] },
    // server-backed master data (only for organizations connected to the ERP server)
    'sales-partners': { path: 'partners', component: Partners, perm: ['customers'] },
    'sales-catalog': { path: 'catalog', component: Products, perm: ['products'] },
    'sales-returns': { path: 'returns', component: Returns, perm: ['returns'] },
    'sales-contracts': { path: 'contracts', component: Contracts, perm: ['contracts'] },
    'sales-tickets': { path: 'tickets', component: Tickets, perm: ['tickets'] },
  },
  nav: [
    { id: 'sales', label: 'sales.nav.dashboard', icon: LayoutGrid, perm: ['dashboard'] },
    { id: 'sales-orders', label: 'sales.nav.orders', icon: SquareStack, perm: ['orders'], badge: 'draft' },
    { id: 'sales-deliveries', label: 'sales.nav.deliveries', icon: Truck, perm: ['deliveries'], badge: 'ship' },
    { id: 'sales-products', label: 'sales.nav.products', icon: Tags, perm: ['products'] },
    { id: 'sales-customers', label: 'sales.nav.customers', icon: Users, perm: ['customers'] },
    { id: 'sales-reports', label: 'sales.nav.reports', icon: BarChart3, perm: ['reports'] },
    { id: 'sales-partners', label: 'master.partners.title', icon: BookUser, perm: ['customers'], server: true },
    { id: 'sales-catalog', label: 'master.products.title', icon: PackageSearch, perm: ['products'], server: true },
    { id: 'sales-returns', label: 'returns.title', icon: Undo2, perm: ['returns'], server: true },
    { id: 'sales-contracts', label: 'contracts.title', icon: FileSignature, perm: ['contracts'], server: true },
    { id: 'sales-tickets', label: 'tickets.title', icon: LifeBuoy, perm: ['tickets'], server: true },
  ],
  Provider: SalesProvider,
  services: [SalesService],
  Topbar,
  taskPage: 'sales-orders',
  slots: {
    'crm.deal.actions': [{ id: 'create-order', component: DealActions }],
    'partner.detail.tabs': [{ id: 'orders', label: 'Sales orders', component: PartnerOrders, perm: ['orders'] }],
  },
  useGlance,
  useBadges() {
    const orders = useOrders();
    return { draft: orders.filter((o) => o.status === 'draft').length, ship: orders.filter((o) => ['confirmed', 'delivering'].includes(o.status) && o.lines.some((l) => remaining(l) > 0)).length };
  },
  useSearch(q) {
    const orders = useOrders();
    const access = useAccess();
    const s = stripAccents(q.trim().toLowerCase());
    if (s.length < 2 || !access.can('sales', 'orders')) return [];
    return orders
      .filter((o) => stripAccents(`${o.number} ${o.company}`.toLowerCase()).includes(s))
      .slice(0, 4)
      .map((o) => ({ group: 'Sales · Orders', label: `${o.number} · ${o.company}`, meta: fmtMoney(totalsOf(o).total, o.currency), page: 'sales-orders', params: { order: o.id } }));
  },
  seed: { counters: (tenantId) => COUNTERS[tenantId] || {} },
});
