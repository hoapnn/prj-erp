// Finance module manifest: invoices from delivered orders, payments, receivables.
import { Banknote, BarChart3, Calculator, ClipboardCheck, BookOpen, Building2, CalendarRange, Coins, FileInput, FilePenLine, FileText, Percent, HandCoins, LayoutGrid, Landmark, ListTree, Scale, Table2, Wallet } from 'lucide-react';
import { stripAccents } from '../../platform/clock';
import { fmtMoney } from '../../platform/format';
import { defineModule } from '../../platform/registry';
import { useAccess } from '../../platform/store';
import BankRecon from '../../platform/books/BankRecon';
import FxRates from '../../platform/books/FxRates';
import Org from '../../platform/books/Org';
import Approvals from '../../platform/books/Approvals';
import Accounts from '../../platform/books/Accounts';
import EInvoice from '../../platform/books/EInvoice';
import ImportCenter from '../../platform/books/ImportCenter';
import Journal from '../../platform/books/Journal';
import Ledger from '../../platform/books/Ledger';
import Periods from '../../platform/books/Periods';
import Successor from '../../platform/books/Successor';
import TaxRates from '../../platform/books/TaxRates';
import VatData from '../../platform/books/VatData';
import { Statements, TrialBalance } from '../../platform/books/Reports';
import { OrderInvoice, PartnerFinance } from './components/Contributions';
import Topbar from './components/Topbar';
import { COUNTERS } from './data/seed';
import messages from './messages';
import { useGlance } from './glance';
import Dashboard from './pages/Dashboard';
import Invoices from './pages/Invoices';
import Payments from './pages/Payments';
import Payables from './pages/Payables';
import Receivables from './pages/Receivables';
import Reports from './pages/Reports';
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
    'finance-reports': { path: 'reports', component: Reports, perm: ['reports'] },
    'finance-accounts': { path: 'accounts', component: Accounts, perm: ['accounts'] },
    'finance-journal': { path: 'journal', component: Journal, perm: ['ledger'] },
    'finance-ledger': { path: 'ledger', component: Ledger, perm: ['ledger'] },
    'finance-trial-balance': { path: 'trial-balance', component: TrialBalance, perm: ['ledger'] },
    'finance-statements': { path: 'statements', component: Statements, perm: ['ledger'] },
    'finance-periods': { path: 'periods', component: Periods, perm: ['periods'] },
    'finance-approvals': { path: 'approvals', component: Approvals, perm: ['approvals'] },
    'finance-bank': { path: 'bank', component: BankRecon, perm: ['bank'] },
    'finance-fx': { path: 'fx-rates', component: FxRates, perm: ['fx'] },
    'finance-org': { path: 'organization', component: Org, perm: ['org'] },
    'finance-einvoice': { path: 'einvoice', component: EInvoice, perm: ['einvoice'] },
    'finance-einvoice-successor': { path: 'einvoice/successor', component: Successor, perm: ['einvoice'] },
    'finance-tax-rates': { path: 'tax-rates', component: TaxRates, perm: ['taxes'] },
    'finance-vat': { path: 'vat-data', component: VatData, perm: ['taxes'] },
    'finance-imports': { path: 'imports', component: ImportCenter, perm: ['imports'] },
  },
  nav: [
    { id: 'finance', label: 'finance.nav.dashboard', icon: LayoutGrid, perm: ['dashboard'], badge: 'ready' },
    { id: 'finance-invoices', label: 'finance.nav.invoices', icon: FileText, perm: ['invoices'], badge: 'draft' },
    { id: 'finance-payments', label: 'finance.nav.payments', icon: Banknote, perm: ['payments'] },
    { id: 'finance-receivables', label: 'finance.nav.receivables', icon: Wallet, perm: ['receivables'], badge: 'overdue' },
    { id: 'finance-payables', label: 'finance.nav.payables', icon: HandCoins, perm: ['payables'], badge: 'payDue' },
    { id: 'finance-reports', label: 'finance.nav.reports', icon: BarChart3, perm: ['reports'] },
    { id: 'finance-accounts', label: 'books.nav.accounts', icon: ListTree, perm: ['accounts'], server: true },
    { id: 'finance-journal', label: 'books.nav.journal', icon: BookOpen, perm: ['ledger'], server: true },
    { id: 'finance-ledger', label: 'books.nav.ledger', icon: Table2, perm: ['ledger'], server: true },
    { id: 'finance-trial-balance', label: 'books.nav.trialBalance', icon: Scale, perm: ['ledger'], server: true },
    { id: 'finance-statements', label: 'books.nav.statements', icon: FileText, perm: ['ledger'], server: true },
    { id: 'finance-periods', label: 'books.nav.periods', icon: CalendarRange, perm: ['periods'], server: true },
    { id: 'finance-approvals', label: 'books.nav.approvals', icon: ClipboardCheck, perm: ['approvals'], server: true },
    { id: 'finance-bank', label: 'books.nav.bank', icon: Landmark, perm: ['bank'], server: true },
    { id: 'finance-fx', label: 'books.nav.fx', icon: Coins, perm: ['fx'], server: true },
    { id: 'finance-org', label: 'books.nav.org', icon: Building2, perm: ['org'], server: true },
    { id: 'finance-einvoice', label: 'books.nav.einvoice', icon: FilePenLine, perm: ['einvoice'], server: true },
    { id: 'finance-tax-rates', label: 'books.nav.taxRates', icon: Percent, perm: ['taxes'], server: true },
    { id: 'finance-vat', label: 'vat.nav', icon: Calculator, perm: ['taxes'], server: true },
    { id: 'finance-imports', label: 'books.nav.imports', icon: FileInput, perm: ['imports'], server: true },
  ],
  Provider: FinanceProvider,
  services: [FinanceService],
  Topbar,
  taskPage: 'finance-invoices',
  slots: {
    'partner.detail.tabs': [{ id: 'finance', label: 'Finance', component: PartnerFinance, perm: ['invoices'] }],
    'sales.order.actions': [{ id: 'invoice', component: OrderInvoice }],
  },
  useGlance,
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
