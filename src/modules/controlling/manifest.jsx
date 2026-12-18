// Controlling manifest: cost centres and budgets with availability check, postings, allocation, CO-PA and product costing.
import { Calculator, Coins, LayoutGrid, PieChart, Receipt, Split, Wallet } from 'lucide-react';
import { defineModule } from '../../platform/registry';
import { makeTopbar } from '../../ui/modkit';
import messages from './messages';
import Allocation from './pages/Allocation';
import Budget from './pages/Budget';
import Copa from './pages/Copa';
import Costing from './pages/Costing';
import Dashboard from './pages/Dashboard';
import Postings from './pages/Postings';
import { ControllingProvider, ControllingService } from './store';

export default defineModule({
  id: 'controlling',
  name: 'Controlling',
  description: 'Cost centres, budgets, allocation, profitability and product costing',
  icon: Wallet,
  color: '#7a6a2e',
  theme: 'sand',
  home: 'controlling',
  messages,
  pages: {
    controlling: { path: '', component: Dashboard, perm: ['dashboard'] },
    'controlling-budget': { path: 'budget', component: Budget, perm: ['budget'] },
    'controlling-postings': { path: 'postings', component: Postings, perm: ['postings'] },
    'controlling-allocation': { path: 'allocation', component: Allocation, perm: ['allocation'] },
    'controlling-copa': { path: 'copa', component: Copa, perm: ['copa'] },
    'controlling-costing': { path: 'costing', component: Costing, perm: ['costing'] },
  },
  nav: [
    { id: 'controlling', label: 'controlling.nav.dashboard', icon: LayoutGrid, perm: ['dashboard'] },
    { id: 'controlling-budget', label: 'controlling.nav.budget', icon: Coins, perm: ['budget'] },
    { id: 'controlling-postings', label: 'controlling.nav.postings', icon: Receipt, perm: ['postings'] },
    { id: 'controlling-allocation', label: 'controlling.nav.allocation', icon: Split, perm: ['allocation'] },
    { id: 'controlling-copa', label: 'controlling.nav.copa', icon: PieChart, perm: ['copa'] },
    { id: 'controlling-costing', label: 'controlling.nav.costing', icon: Calculator, perm: ['costing'] },
  ],
  Provider: ControllingProvider,
  services: [ControllingService],
  Topbar: makeTopbar({ create: { page: 'controlling-postings', label: 'controlling.post.new' } }),
});
