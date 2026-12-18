// Purchasing module manifest: purchase requests, purchase orders with an approval limit, vendors, goods receipts
// (booked in Inventory through events) and vendor bills (paid by Finance through events).
import { BarChart3, Building2, ClipboardList, FileText, LayoutGrid, PackageCheck, ShoppingCart } from 'lucide-react';
import { stripAccents } from '../../platform/clock';
import { fmtMoney } from '../../platform/format';
import { defineModule } from '../../platform/registry';
import { useAccess } from '../../platform/store';
import Topbar from './components/Topbar';
import { COUNTERS } from './data/seed';
import messages from './messages';
import { useGlance } from './glance';
import './messages.more';
import Purchasing from '../../platform/master/Purchasing';
import Bills from './pages/Bills';
import Dashboard from './pages/Dashboard';
import Orders from './pages/Orders';
import Reports from './pages/Reports';
import Requests from './pages/Requests';
import Vendors from './pages/Vendors';
import { ProcurementProvider, ProcurementService, poTotals, useBills, useProc, useRequests } from './store';

export default defineModule({
  id: 'procurement',
  name: 'Purchasing',
  description: 'Requests, purchase orders, vendors',
  icon: ShoppingCart,
  color: '#8a3b78',
  theme: 'plum',
  home: 'procurement',
  messages,
  sequences: {
    po: { prefix: 'PO-{YYYY}-', pad: 4, next: 1 },
    'po-request': { prefix: 'PR-{YYYY}-', pad: 4, next: 1 },
    'po-bill': { prefix: 'HDM-{YYYY}-', pad: 4, next: 1 },
  },
  pages: {
    procurement: { path: '', component: Dashboard, perm: ['dashboard'] },
    'procurement-requests': { path: 'requests', component: Requests, perm: ['requests'] },
    'procurement-orders': { path: 'orders', component: Orders, perm: ['orders'] },
    'procurement-vendors': { path: 'vendors', component: Vendors, perm: ['vendors'] },
    'procurement-bills': { path: 'bills', component: Bills, perm: ['bills'] },
    'procurement-reports': { path: 'reports', component: Reports, perm: ['reports'] },
    // server-backed purchasing (only for organizations connected to the ERP server)
    'procurement-server': { path: 'server', component: Purchasing, perm: ['orders'] },
  },
  nav: [
    { id: 'procurement', label: 'procurement.nav.dashboard', icon: LayoutGrid, perm: ['dashboard'] },
    { id: 'procurement-requests', label: 'procurement.nav.requests', icon: ClipboardList, perm: ['requests'], badge: 'requests' },
    { id: 'procurement-orders', label: 'procurement.nav.orders', icon: ShoppingCart, perm: ['orders'], badge: 'orders' },
    { id: 'procurement-vendors', label: 'procurement.nav.vendors', icon: Building2, perm: ['vendors'] },
    { id: 'procurement-bills', label: 'procurement.nav.bills', icon: FileText, perm: ['bills'], badge: 'bills' },
    { id: 'procurement-reports', label: 'procurement.nav.reports', icon: BarChart3, perm: ['reports'] },
    { id: 'procurement-server', label: 'purch.title', icon: PackageCheck, perm: ['orders'], server: true },
  ],
  Provider: ProcurementProvider,
  services: [ProcurementService],
  Topbar,
  taskPage: 'procurement-orders',
  useGlance,
  useBadges() {
    const orders = useProc((s) => s.orders);
    const requests = useRequests();
    const bills = useBills();
    return { requests: requests.filter((r) => r.status === 'pending').length, orders: orders.filter((o) => o.status === 'pending').length, bills: bills.filter((b) => b.state === 'overdue').length };
  },
  useSearch(q) {
    const orders = useProc((s) => s.orders);
    const access = useAccess();
    const s = stripAccents(q.trim().toLowerCase());
    if (s.length < 2 || !access.can('procurement', 'orders')) return [];
    return orders
      .filter((o) => stripAccents(`${o.number} ${o.vendorName}`.toLowerCase()).includes(s))
      .slice(0, 4)
      .map((o) => ({ group: 'Purchasing · Orders', label: `${o.number} · ${o.vendorName}`, meta: fmtMoney(poTotals(o).total, o.currency), page: 'procurement-orders', params: { order: o.id } }));
  },
  seed: { counters: (tenantId) => COUNTERS[tenantId] || {} },
});
