// CRM module manifest: what the ERP shell needs to know to mount the CRM.
import { Handshake } from 'lucide-react';
import { stripAccents } from '../../platform/clock';
import { defineModule } from '../../platform/registry';
import { CommissionService } from './commission';
import { Modals } from './components/Modals';
import QuotaCard from './components/QuotaCard';
import Topbar, { CommandPalette } from './components/Topbar';
import { CONTACTS, EVENTS, NOTIFICATIONS, TASKS } from './data/seed';
import { tenantSeed } from './data/tenantSeed';
import { CRM_NAV, CRM_NAV_BOTTOM } from './nav';
import messages from './messages';
import Calendar from './pages/Calendar';
import Commission from './pages/Commission';
import Companies from './pages/Companies';
import Contacts from './pages/Contacts';
import Dashboard from './pages/Dashboard';
import Deals from './pages/Deals';
import Help from './pages/Help';
import Inbox from './pages/Inbox';
import Integrations from './pages/Integrations';
import Lead from './pages/Lead';
import Leads from './pages/Leads';
import Quarter from './pages/Quarter';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import Tasks from './pages/Tasks';
import { CrmDealsService, CrmProvider, useAccess, useMetrics, useStore } from './store';

const NOTIF_PAGE = { deal: 'deals', won: 'deals', lead: 'contacts', task: 'tasks', message: 'inbox' };

export default defineModule({
  id: 'crm',
  name: 'CRM',
  description: 'Contacts, deals, inbox and sales reports',
  icon: Handshake,
  color: '#1f7d52',
  theme: 'emerald',
  home: 'dashboard',
  taskPage: 'tasks',
  pages: {
    dashboard: { path: '', component: Dashboard, perm: ['dashboard'] },
    inbox: { path: 'inbox', component: Inbox, perm: ['inbox'], fullHeight: true },
    quarter: { path: 'quarter', component: Quarter, perm: ['dashboard'] },
    leads: { path: 'leads', component: Leads, perm: ['contacts'] },
    lead: { path: 'lead', component: Lead, perm: ['contacts'] },
    contacts: { path: 'contacts', component: Contacts, perm: ['contacts'] },
    companies: { path: 'companies', component: Companies, perm: ['companies'] },
    deals: { path: 'deals', component: Deals, perm: ['deals'] },
    tasks: { path: 'tasks', component: Tasks, perm: ['tasks'] },
    calendar: { path: 'calendar', component: Calendar, perm: ['calendar'] },
    reports: { path: 'reports', component: Reports, perm: ['reports'] },
    commission: { path: 'commission', component: Commission, perm: ['reports'] },
    integrations: { path: 'channels', component: Integrations, perm: ['channels'] },
    preferences: { path: 'settings', component: Settings },
    help: { path: 'help', component: Help },
  },
  slots: {
    'admin.integrations': [{ id: 'channels', label: 'Messaging channels', component: Integrations, perm: ['channels'] }],
  },
  nav: CRM_NAV,
  navBottom: CRM_NAV_BOTTOM,
  Provider: CrmProvider,
  services: [CommissionService, CrmDealsService],
  messages,
  Topbar,
  Overlay({ onNavigate, active }) {
    return (
      <>
        <CommandPalette onNavigate={onNavigate} active={active} />
        <Modals />
      </>
    );
  },
  SidebarCard: QuotaCard,
  useBadges() {
    const m = useMetrics();
    return { tasks: m.dueNow, inbox: m.unreadConversations };
  },
  useTheme() {
    const { state } = useStore();
    return { theme: state.settings.theme, radius: state.settings.radius };
  },
  /** ERP home search: contacts and deals inside the person's data scope */
  useSearch(q) {
    const { state } = useStore();
    const access = useAccess();
    const s = stripAccents(q.trim().toLowerCase());
    if (s.length < 2) return [];
    const has = (t) => stripAccents(String(t || '').toLowerCase()).includes(s);
    const contacts = access.can('crm', 'contacts') ? state.contacts.filter((c) => has(`${c.name} ${c.company} ${c.email}`)).slice(0, 4).map((c) => ({ group: 'CRM · Contacts', label: c.name, meta: c.company, page: 'contacts', params: { contact: c.id } })) : [];
    const deals = access.can('crm', 'deals') ? state.deals.filter((d) => has(`${d.name} ${d.company}`)).slice(0, 4).map((d) => ({ group: 'CRM · Deals', label: `${d.company} · ${d.name}`, meta: d.stage, page: 'deals', params: { deal: d.id } })) : [];
    return [...contacts, ...deals];
  },
  seed: {
    /** Companies with a qualified contact (prospect or customer) start in the ERP partner directory */
    partners(tenantId) {
      const contacts = tenantId === 'vvs' ? CONTACTS : tenantSeed(tenantId).contacts;
      const seen = new Set();
      return contacts
        .filter((c) => c.status !== 'lead' && c.company && !seen.has(c.company) && seen.add(c.company))
        .map((c) => ({ name: c.company, owner: c.owner, source: 'crm', roles: ['customer'], country: String(c.phone || '').startsWith('+1') ? 'United States' : 'Vietnam', createdAt: c.created }));
    },
    tasks: (tenantId) => (tenantId === 'vvs' ? TASKS : tenantSeed(tenantId).tasks),
    events: (tenantId) => (tenantId === 'vvs' ? EVENTS : []),
    /** the sample quotes use BG-2026-0001/0002 */
    counters: (tenantId) => (tenantId === 'vvs' ? { quote: 3 } : {}),
    notifications: (tenantId) => (tenantId === 'vvs' ? NOTIFICATIONS.map((n) => ({ ...n, page: NOTIF_PAGE[n.kind] })) : []),
  },
});
