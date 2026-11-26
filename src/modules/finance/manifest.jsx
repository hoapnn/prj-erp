// Finance module manifest: invoices from delivered orders, payments, receivables.
import { Banknote, FileText, HandCoins, LayoutGrid, Landmark, Wallet } from 'lucide-react';
import { stripAccents } from '../../platform/clock';
import { fmtMoney } from '../../platform/format';
import { defineModule } from '../../platform/registry';
import { useAccess } from '../../platform/store';
import { OrderInvoice, PartnerFinance } from './components/Contributions';
import Topbar from './components/Topbar';
import { COUNTERS } from './data/seed';
import messages from './messages';
import Dashboard from './pages/Dashboard';
import Invoices from './pages/Invoices';
import Payments from './pages/Payments';
import Payables from './pages/Payables';
import Receivables from './pages/Receivables';
import { FinanceProvider, FinanceService, useFinance, useInvoices, usePayables } from './store';

export default defineModule({
  id: 'finance',
  name: 'Finance',
  description: 'Invoices, receivables and payments',
  icon: Landmark,
  color: '#0f6b8a',
  theme: 'teal',
  home: 'finance',
  messages,
  sequences: {
    invoice: { prefix: 'HD-{YYYY}-', pad: 4, next: 1 },
    receipt: { prefix: 'PT-{YYYY}-', pad: 4, next: 1 },
    'payment-out': { prefix: 'PC-{YYYY}-', pad: 4, next: 1 },
  },
  pages: {
    finance: { path: '', component: Dashboard, perm: ['dashboard'] },
    'finance-invoices': { path: 'invoices', component: Invoices, perm: ['invoices'] },
    'finance-payments': { path: 'payments', component: Payments, perm: ['payments'] },
    'finance-receivables': { path: 'receivables', component: Receivables, perm: ['receivables'] },
    'finance-payables': { path: 'payables', component: Payables, perm: ['payables'] },
  },
  nav: [
    { id: 'finance', label: 'finance.nav.dashboard', icon: LayoutGrid, perm: ['dashboard'], badge: 'ready' },
    { id: 'finance-invoices', label: 'finance.nav.invoices', icon: FileText, perm: ['invoices'], badge: 'draft' },
    { id: 'finance-payments', label: 'finance.nav.payments', icon: Banknote, perm: ['payments'] },
    { id: 'finance-receivables', label: 'finance.nav.receivables', icon: Wallet, perm: ['receivables'], badge: 'overdue' },
    { id: 'finance-payables', label: 'finance.nav.payables', icon: HandCoins, perm: ['payables'], badge: 'payDue' },
  ],
  Provider: FinanceProvider,
  services: [FinanceService],
  Topbar,
  taskPage: 'finance-invoices',
  slots: {
    'partner.detail.tabs': [{ id: 'finance', label: 'Finance', component: PartnerFinance, perm: ['invoices'] }],
    'sales.order.actions': [{ id: 'invoice', component: OrderInvoice }],
  },
  useBadges() {
    const invoices = useInvoices();
    const queue = useFinance((s) => s.queue);
    const bills = usePayables();
    return { payDue: bills.filter((b) => b.state === 'overdue').length, ready: Object.keys(queue).length, draft: invoices.filter((i) => i.status === 'draft').length, overdue: invoices.filter((i) => i.state === 'overdue').length };
  },
  useSearch(q) {
    const invoices = useInvoices();
    const access = useAccess();
    const s = stripAccents(q.trim().toLowerCase());
    if (s.length < 2 || !access.can('finance', 'invoices')) return [];
    return invoices
      .filter((i) => stripAccents(`${i.number || ''} ${i.orderNumber || ''} ${i.company}`.toLowerCase()).includes(s))
      .slice(0, 4)
      .map((i) => ({ group: 'Finance · Invoices', label: `${i.number || 'Draft'} · ${i.company}`, meta: fmtMoney(i.status === 'issued' ? i.balance : i.total, i.currency), page: 'finance-invoices', params: { invoice: i.id } }));
  },
  seed: { counters: (tenantId) => COUNTERS[tenantId] || {} },
});
