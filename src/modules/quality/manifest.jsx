// Quality module manifest: inspection plans (AQL), incoming / in-process / final inspections, lots in quarantine,
// NCR and CAPA, SPC control charts, certificate of analysis and vendor quality.
import { Activity, ClipboardCheck, ClipboardList, Layers, LayoutGrid, ShieldAlert, ShieldCheck, Truck } from 'lucide-react';
import { defineModule } from '../../platform/registry';
import { makeTopbar } from '../../ui/modkit';
import messages from './messages';
import Dashboard from './pages/Dashboard';
import Inspections from './pages/Inspections';
import Lots from './pages/Lots';
import Ncr from './pages/Ncr';
import Plans from './pages/Plans';
import Reports from './pages/Reports';
import Spc from './pages/Spc';
import { QualityProvider, QualityService, useQa } from './store';

export default defineModule({
  id: 'quality',
  name: 'Quality',
  description: 'Inspections, NCR/CAPA, SPC and vendor quality',
  icon: ShieldCheck,
  color: '#3d7a4a',
  theme: 'emerald',
  home: 'quality',
  messages,
  pages: {
    quality: { path: '', component: Dashboard, perm: ['dashboard'] },
    'quality-inspections': { path: 'inspections', component: Inspections, perm: ['inspections'] },
    'quality-lots': { path: 'lots', component: Lots, perm: ['lots'] },
    'quality-ncr': { path: 'ncr', component: Ncr, perm: ['ncr'] },
    'quality-spc': { path: 'spc', component: Spc, perm: ['spc'] },
    'quality-plans': { path: 'plans', component: Plans, perm: ['plans'] },
    'quality-reports': { path: 'reports', component: Reports, perm: ['reports'] },
  },
  nav: [
    { id: 'quality', label: 'quality.nav.dashboard', icon: LayoutGrid, perm: ['dashboard'] },
    { id: 'quality-inspections', label: 'quality.nav.inspections', icon: ClipboardCheck, perm: ['inspections'], badge: 'open' },
    { id: 'quality-lots', label: 'quality.nav.lots', icon: Layers, perm: ['lots'] },
    { id: 'quality-ncr', label: 'quality.nav.ncr', icon: ShieldAlert, perm: ['ncr'] },
    { id: 'quality-spc', label: 'quality.nav.spc', icon: Activity, perm: ['spc'] },
    { id: 'quality-plans', label: 'quality.nav.plans', icon: ClipboardList, perm: ['plans'] },
    { id: 'quality-reports', label: 'quality.nav.reports', icon: Truck, perm: ['reports'] },
  ],
  Provider: QualityProvider,
  services: [QualityService],
  Topbar: makeTopbar({ create: { page: 'quality-ncr', label: 'quality.newInspection' } }),
  useBadges() {
    const insp = useQa((s) => s.inspections);
    return { open: insp.filter((i) => i.result === 'open').length };
  },
});
