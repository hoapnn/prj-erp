// Assets module manifest: fixed assets (straight-line depreciation), tools (cost spread over months) and
// subscriptions (monthly or yearly, with seats), handed to people with handover records; requests, maintenance,
// stock counts, disposals through the platform approvals, the period close for Finance and reports.
// Other modules' records (vendor bills, contracts that end, documents) arrive through events.
import { Landmark, BarChart3, Calculator, ClipboardCheck, Cloud, Inbox, LayoutGrid, Laptop, Settings2, Users, Wrench } from 'lucide-react';
import { defineModule } from '../../platform/registry';
import { useAccess, useApprovals } from '../../platform/store';
import Topbar from './components/Topbar';
import { COUNTERS } from './data/seed';
import { renewsSoon } from './logic';
import messages from './messages';
import AssetsServer from '../../platform/master/AssetsServer';
import Asset from './pages/Asset';
import Counts from './pages/Counts';
import Dashboard from './pages/Dashboard';
import Depreciation from './pages/Depreciation';
import Maintenance from './pages/Maintenance';
import People from './pages/People';
import Register from './pages/Register';
import Reports from './pages/Reports';
import Requests from './pages/Requests';
import Settings from './pages/Settings';
import Subscription from './pages/Subscription';
import Subscriptions from './pages/Subscriptions';
import { searchAssets } from './search';
import { AssetsProvider, AssetsService, useAssets, useLeavers, useRequests, useSubs } from './store';

export default defineModule({
  id: 'assets',
  name: 'Assets',
  description: 'Fixed assets, tools and subscriptions held by people',
  icon: Laptop,
  color: '#2f6f73',
  theme: 'lagoon',
  home: 'assets',
  messages,
  sequences: {
    asset: { prefix: 'TS-', pad: 5, next: 1 },
    'asset-sub': { prefix: 'TB-', pad: 4, next: 1 },
    'asset-handover': { prefix: 'BBBG-{YYYY}-', pad: 4, next: 1 },
    'asset-return': { prefix: 'BBTH-{YYYY}-', pad: 4, next: 1 },
    'asset-request': { prefix: 'YCTS-{YYYY}-', pad: 4, next: 1 },
    'asset-disposal': { prefix: 'TLTS-{YYYY}-', pad: 4, next: 1 },
    'asset-count': { prefix: 'KKTS-{YYYY}-', pad: 4, next: 1 },
    'asset-maint': { prefix: 'BTTS-{YYYY}-', pad: 4, next: 1 },
    'asset-dep': { prefix: 'KHTS-{YYYY}-', pad: 4, next: 1 },
  },
  pages: {
    assets: { path: '', component: Dashboard, perm: ['dashboard'] },
    'assets-register': { path: 'register', component: Register, perm: ['assets'] },
    'assets-asset': { path: 'asset', component: Asset, perm: ['assets'] },
    'assets-subscriptions': { path: 'subscriptions', component: Subscriptions, perm: ['subscriptions'] },
    'assets-subscription': { path: 'subscription', component: Subscription, perm: ['subscriptions'] },
    'assets-people': { path: 'people', component: People, perm: ['assets'] },
    'assets-requests': { path: 'requests', component: Requests, perm: ['requests'] },
    'assets-maintenance': { path: 'maintenance', component: Maintenance, perm: ['maintenance'] },
    'assets-counts': { path: 'counts', component: Counts, perm: ['counts'] },
    'assets-depreciation': { path: 'depreciation', component: Depreciation, perm: ['depreciation'] },
    'assets-reports': { path: 'reports', component: Reports, perm: ['reports'] },
    'assets-settings': { path: 'settings', component: Settings, perm: ['settings'] },
    // server-backed register and depreciation (only for organizations connected to the ERP server)
    'assets-server': { path: 'server', component: AssetsServer, perm: ['assets'] },
  },
  nav: [
    { id: 'assets', label: 'assets.nav.dashboard', icon: LayoutGrid, perm: ['dashboard'] },
    { id: 'assets-register', label: 'assets.nav.register', icon: Laptop, perm: ['assets'], children: ['assets-asset'] },
    { id: 'assets-subscriptions', label: 'assets.nav.subscriptions', icon: Cloud, perm: ['subscriptions'], children: ['assets-subscription'], badge: 'renewals' },
    { id: 'assets-people', label: 'assets.nav.people', icon: Users, perm: ['assets'], badge: 'leaving' },
    { id: 'assets-requests', label: 'assets.nav.requests', icon: Inbox, perm: ['requests'], badge: 'requests' },
    { id: 'assets-maintenance', label: 'assets.nav.maintenance', icon: Wrench, perm: ['maintenance'] },
    { id: 'assets-counts', label: 'assets.nav.counts', icon: ClipboardCheck, perm: ['counts'] },
    { id: 'assets-depreciation', label: 'assets.nav.depreciation', icon: Calculator, perm: ['depreciation'] },
    { id: 'assets-reports', label: 'assets.nav.reports', icon: BarChart3, perm: ['reports'] },
    { id: 'assets-settings', label: 'assets.nav.settings', icon: Settings2, perm: ['settings'] },
    { id: 'assets-server', label: 'assetsrv.title', icon: Landmark, perm: ['assets'], server: true },
  ],
  Provider: AssetsProvider,
  services: [AssetsService],
  Topbar,
  useBadges() {
    const approvals = useApprovals();
    const access = useAccess();
    const subs = useSubs();
    const requests = useRequests();
    const leavers = useLeavers();
    const manage = access.can('assets', 'assets', 'assign');
    const waiting = approvals.waiting.filter((a) => a.module === 'assets' && a.resource === 'requests').length;
    return {
      renewals: manage ? subs.filter(renewsSoon).length : 0,
      requests: waiting + (manage ? requests.filter((r) => r.status === 'approved').length : 0),
      leaving: manage ? leavers.length : 0,
    };
  },
  useSearch(q) {
    const assets = useAssets();
    const subs = useSubs();
    const access = useAccess();
    if (!access.can('assets', 'assets')) return [];
    return searchAssets(assets, subs, q)
      .slice(0, 4)
      .map(({ type, x }) => ({ group: 'Assets', label: `${x.code} · ${x.name}`, meta: type === 'sub' ? x.plan || x.vendorName : x.serial || x.location, page: type === 'sub' ? 'assets-subscription' : 'assets-asset', params: type === 'sub' ? { sub: x.id } : { asset: x.id } }));
  },
  seed: { counters: (tenantId) => COUNTERS[tenantId] || {} },
});
