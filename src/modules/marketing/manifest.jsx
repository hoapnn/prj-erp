// Marketing manifest: leads with consent and scoring, segments, campaigns, ROI and attribution.
import { BarChart3, Filter, LayoutGrid, Megaphone, Send, Users } from 'lucide-react';
import { defineModule } from '../../platform/registry';
import { makeTopbar } from '../../ui/modkit';
import messages from './messages';
import Campaigns from './pages/Campaigns';
import Dashboard from './pages/Dashboard';
import Leads from './pages/Leads';
import Reports from './pages/Reports';
import Segments from './pages/Segments';
import { MarketingProvider } from './store';

export default defineModule({
  id: 'marketing',
  name: 'Marketing',
  description: 'Leads and scoring, segments, campaigns, ROI and attribution',
  icon: Megaphone,
  color: '#b0457a',
  theme: 'sand',
  home: 'marketing',
  messages,
  pages: {
    marketing: { path: '', component: Dashboard, perm: ['dashboard'] },
    'marketing-leads': { path: 'leads', component: Leads, perm: ['leads'] },
    'marketing-segments': { path: 'segments', component: Segments, perm: ['segments'] },
    'marketing-campaigns': { path: 'campaigns', component: Campaigns, perm: ['campaigns'] },
    'marketing-reports': { path: 'reports', component: Reports, perm: ['reports'] },
  },
  nav: [
    { id: 'marketing', label: 'marketing.nav.dashboard', icon: LayoutGrid, perm: ['dashboard'] },
    { id: 'marketing-leads', label: 'marketing.nav.leads', icon: Users, perm: ['leads'] },
    { id: 'marketing-segments', label: 'marketing.nav.segments', icon: Filter, perm: ['segments'] },
    { id: 'marketing-campaigns', label: 'marketing.nav.campaigns', icon: Send, perm: ['campaigns'] },
    { id: 'marketing-reports', label: 'marketing.nav.reports', icon: BarChart3, perm: ['reports'] },
  ],
  Provider: MarketingProvider,
  Topbar: makeTopbar({ create: { page: 'marketing-leads', label: 'marketing.leads.new' } }),
});
