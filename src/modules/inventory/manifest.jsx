// Inventory module manifest: items, warehouses, stock documents and stock counts.
import { BarChart3, ClipboardCheck, Boxes, LayoutGrid, Package, Warehouse, ArrowLeftRight, Container } from 'lucide-react';
import { stripAccents } from '../../platform/clock';
import Warehouses from '../../platform/master/Warehouses';
import { defineModule } from '../../platform/registry';
import Topbar from './components/Topbar';
import { COUNTERS } from './data/seed';
import messages from './messages';
import { useGlance } from './glance';
import './messages.more';
import Counts from './pages/Counts';
import Dashboard from './pages/Dashboard';
import Items from './pages/Items';
import Moves from './pages/Moves';
import Reports from './pages/Reports';
import Stock from './pages/Stock';
import { InventoryProvider, InventoryService, useInv } from './store';

export default defineModule({
  id: 'inventory',
  name: 'Inventory',
  description: 'Items, stock moves, warehouses',
  icon: Boxes,
  color: '#7a5a12',
  theme: 'sand',
  home: 'inventory',
  messages,
  sequences: {
    'stock-receipt': { prefix: 'GR-{YYYY}-', pad: 4, next: 1 },
    'stock-issue': { prefix: 'GI-{YYYY}-', pad: 4, next: 1 },
    'stock-transfer': { prefix: 'GT-{YYYY}-', pad: 4, next: 1 },
    'stock-count': { prefix: 'KC-{YYYY}-', pad: 4, next: 1 },
  },
  pages: {
    inventory: { path: '', component: Dashboard, perm: ['dashboard'] },
    'inventory-items': { path: 'items', component: Items, perm: ['items'] },
    'inventory-stock': { path: 'stock', component: Stock, perm: ['stock'] },
    'inventory-moves': { path: 'moves', component: Moves, perm: ['stock'] },
    'inventory-counts': { path: 'counts', component: Counts, perm: ['stock'] },
    'inventory-reports': { path: 'reports', component: Reports, perm: ['reports'] },
    // server-backed warehouses and stock (only for organizations connected to the ERP server)
    'inventory-server': { path: 'warehouses', component: Warehouses, perm: ['stock'] },
  },
  nav: [
    { id: 'inventory', label: 'inventory.nav.dashboard', icon: LayoutGrid, perm: ['dashboard'] },
    { id: 'inventory-items', label: 'inventory.nav.items', icon: Package, perm: ['items'] },
    { id: 'inventory-stock', label: 'inventory.nav.stock', icon: Warehouse, perm: ['stock'] },
    { id: 'inventory-moves', label: 'inventory.nav.moves', icon: ArrowLeftRight, perm: ['stock'] },
    { id: 'inventory-counts', label: 'inventory.nav.counts', icon: ClipboardCheck, perm: ['stock'], badge: 'counts' },
    { id: 'inventory-reports', label: 'inventory.nav.reports', icon: BarChart3, perm: ['reports'] },
    { id: 'inventory-server', label: 'master.stock.title', icon: Container, perm: ['stock'], server: true },
  ],
  Provider: InventoryProvider,
  services: [InventoryService],
  Topbar,
  taskPage: 'inventory-moves',
  useGlance,
  useBadges() {
    const moves = useInv((s) => s.moves);
    return { counts: moves.filter((m) => m.status === 'pending').length };
  },
  useSearch(q) {
    const items = useInv((s) => s.items);
    const s = stripAccents(q.trim().toLowerCase());
    if (s.length < 2) return [];
    return items
      .filter((i) => i.active && stripAccents(`${i.code} ${i.name}`.toLowerCase()).includes(s))
      .slice(0, 4)
      .map((i) => ({ group: 'Inventory · Items', label: `${i.code} · ${i.name}`, meta: i.unit, page: 'inventory-items', params: { item: i.id } }));
  },
  seed: { counters: (tenantId) => COUNTERS[tenantId] || {} },
});
