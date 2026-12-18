// Insight manifest: executive dashboard, KPIs (CCC, turnover), drill-down, forecast, customer risk and the ETL pipeline.
import { Activity, BarChart3, DatabaseZap, Layers, LayoutGrid, LineChart, ShieldAlert } from 'lucide-react';
import { defineModule } from '../../platform/registry';
import messages from './messages';
import Dashboard from './pages/Dashboard';
import Etl from './pages/Etl';
import Explore from './pages/Explore';
import Forecast from './pages/Forecast';
import Kpis from './pages/Kpis';
import Risk from './pages/Risk';
import { InsightProvider, InsightService } from './store';

export default defineModule({
  id: 'insight',
  name: 'Insight (BI)',
  description: 'Executive dashboard, KPIs, drill-down, forecast, risk scores and ETL',
  icon: BarChart3,
  color: '#3d5a99',
  theme: 'harbor',
  home: 'insight',
  messages,
  pages: {
    insight: { path: '', component: Dashboard, perm: ['dashboard'] },
    'insight-kpis': { path: 'kpis', component: Kpis, perm: ['kpis'] },
    'insight-explore': { path: 'explore', component: Explore, perm: ['explore'] },
    'insight-forecast': { path: 'forecast', component: Forecast, perm: ['forecast'] },
    'insight-risk': { path: 'risk', component: Risk, perm: ['risk'] },
    'insight-etl': { path: 'etl', component: Etl, perm: ['etl'] },
  },
  nav: [
    { id: 'insight', label: 'insight.nav.dashboard', icon: LayoutGrid, perm: ['dashboard'] },
    { id: 'insight-kpis', label: 'insight.nav.kpis', icon: Activity, perm: ['kpis'] },
    { id: 'insight-explore', label: 'insight.nav.explore', icon: Layers, perm: ['explore'] },
    { id: 'insight-forecast', label: 'insight.nav.forecast', icon: LineChart, perm: ['forecast'] },
    { id: 'insight-risk', label: 'insight.nav.risk', icon: ShieldAlert, perm: ['risk'] },
    { id: 'insight-etl', label: 'insight.nav.etl', icon: DatabaseZap, perm: ['etl'] },
  ],
  Provider: InsightProvider,
  services: [InsightService],
});
