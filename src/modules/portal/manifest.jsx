// VVS portal manifest: the area for Vạn Vật Số staff (operators), extending the Console. Organizations, plans and
// the price book, subscriptions, invoices VVS sends its tenants and their payments, on-premise licences, staff,
// system health and the operations audit. Only operators of the host organization see it (access.role('portal'));
// it is not a licensable module, so it is not in the MODULES catalogue.
import { Activity, BarChart3, Building, Building2, FileKey2, LayoutGrid, ReceiptText, Repeat, ScrollText, ServerCog, Tags, UserCog } from 'lucide-react';
import { invStatus } from '../../platform/billing';
import EventViewer from '../../platform/events/EventViewer';
import { defineModule } from '../../platform/registry';
import { useVvs } from '../../platform/store';
import Topbar from './components/Topbar';
import messages from './messages';
import './messages.more';
import Audit from './pages/Audit';
import Dashboard from './pages/Dashboard';
import Invoices from './pages/Invoices';
import Licences from './pages/Licences';
import Plans from './pages/Plans';
import Reports from './pages/Reports';
import Staff from './pages/Staff';
import Subscriptions from './pages/Subscriptions';
import System from './pages/System';
import Tenant from './pages/Tenant';
import Tenants from './pages/Tenants';
import { PortalProvider } from './store';

const PlatformEvents = () => <EventViewer scope="platform" />;

export default defineModule({
  id: 'portal',
  name: 'VVS portal',
  description: 'Organizations, plans, subscriptions and invoices of Vạn Vật Số',
  icon: Building,
  color: '#1d4f6e',
  theme: 'harbor',
  home: 'portal',
  operatorOnly: true,
  messages,
  pages: {
    portal: { path: '', component: Dashboard, perm: ['dashboard'] },
    'portal-tenants': { path: 'tenants', component: Tenants, perm: ['tenants'] },
    'portal-tenant': { path: 'tenant', component: Tenant, perm: ['tenants'] },
    'portal-plans': { path: 'plans', component: Plans, perm: ['plans'] },
    'portal-subscriptions': { path: 'subscriptions', component: Subscriptions, perm: ['subscriptions'] },
    'portal-invoices': { path: 'invoices', component: Invoices, perm: ['invoices'] },
    'portal-licences': { path: 'licences', component: Licences, perm: ['licences'] },
    'portal-staff': { path: 'staff', component: Staff, perm: ['staff'] },
    'portal-system': { path: 'system', component: System, perm: ['system'] },
    'portal-audit': { path: 'audit', component: Audit, perm: ['audit'] },
    'portal-reports': { path: 'reports', component: Reports, perm: ['reports'] },
    'portal-events': { path: 'events', component: PlatformEvents, perm: ['audit'] },
  },
  nav: [
    { id: 'portal', label: 'portal.nav.dashboard', icon: LayoutGrid, perm: ['dashboard'] },
    { id: 'portal-tenants', label: 'portal.nav.tenants', icon: Building2, perm: ['tenants'], children: ['portal-tenant'] },
    { id: 'portal-plans', label: 'portal.nav.plans', icon: Tags, perm: ['plans'] },
    { id: 'portal-subscriptions', label: 'portal.nav.subscriptions', icon: Repeat, perm: ['subscriptions'], badge: 'requests' },
    { id: 'portal-invoices', label: 'portal.nav.invoices', icon: ReceiptText, perm: ['invoices'], badge: 'overdue' },
    { id: 'portal-licences', label: 'portal.nav.licences', icon: FileKey2, perm: ['licences'] },
    { id: 'portal-staff', label: 'portal.nav.staff', icon: UserCog, perm: ['staff'] },
    { id: 'portal-system', label: 'portal.nav.system', icon: ServerCog, perm: ['system'] },
    { id: 'portal-reports', label: 'portal.nav.reports', icon: BarChart3, perm: ['reports'] },
    { id: 'portal-audit', label: 'portal.nav.audit', icon: ScrollText, perm: ['audit'] },
    { id: 'portal-events', label: 'events.navPlatform', icon: Activity, perm: ['audit'], server: true },
  ],
  Provider: PortalProvider,
  Topbar,
  useBadges() {
    const { vvs } = useVvs();
    return { requests: vvs.requests.filter((r) => r.status === 'pending').length, overdue: vvs.invoices.filter((i) => invStatus(i, vvs.asOf) === 'overdue').length };
  },
});
