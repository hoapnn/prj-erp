// Finance management report: revenue, cash in and out, VAT position, receivables and payables ageing, collection speed.
import { Banknote, CalendarClock, CircleDollarSign, Clock3, HandCoins, Percent, Receipt, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { TODAY_ISO, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { share, topWithOther } from '../../../platform/report/aggregate';
import { useAccess, useMasterData } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { ColumnChart, ExportBtn, RangeSwitch, RankList } from '../../../ui/reportKit';
import { Card, CardTitle, PageHeader, Reveal } from '../../../ui/ui';
import '../messages.more';
import { AGING } from '../logic';
import { financeReport } from '../report';
import { useFinance, useInvoices, usePayables, useToBase } from '../store';

const monthLabel = (k) => `${k.slice(5)}/${k.slice(2, 4)}`;

export default function Reports() {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const toBase = useToBase();
  const invoices = useInvoices();
  const bills = usePayables();
  const payments = useFinance((s) => s.payments);
  const billPayments = useFinance((s) => s.billPayments);
  const [range, setRange] = useState('year');
  const base = md.business.currency;
  const r = useMemo(() => financeReport({ invoices, payments, bills, billPayments, toBase, today: TODAY_ISO, range }), [invoices, payments, bills, billPayments, toBase, range]);
  const money = (v) => fmtMoney(v, base);
  const k = r.kpi;
  const canExport = access.can('finance', 'reports', 'export');
  const ageRows = (a) => AGING.map(([key]) => ({ key, label: t(`finance.aging.${key}`), value: a[key], right: money(a[key]) }));
  const total = (a) => Object.values(a).reduce((s, v) => s + v, 0);
  const rank = (groups, whole) => topWithOther(groups, 6, t('rk.other')).map((g) => ({ key: String(g.key), label: g.key, other: g.other, value: g.value, right: `${money(g.value)} · ${share(g.value, whole)}%` }));
  const pct = (v) => (v === null ? '—' : `${v}%`);
  const days = (v) => (v === null ? '—' : t('finance.reports.days', { n: v }));
  const ageCols = (a) => [{ label: t('finance.reports.bucket'), get: (x) => t(`finance.aging.${x}`) }, { label: `${t('finance.reports.amount')} (${base})`, get: (x) => a[x] }];
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('finance.reports.eyebrow')} title={t('finance.reports.title')} subtitle={t('finance.reports.subtitle', { currency: base })} actions={<div className="max-w-full overflow-x-auto"><RangeSwitch value={range} onChange={setRange} /></div>} />
      <Reveal i={1} className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={CircleDollarSign} label={t('finance.reports.kRevenue')} value={money(k.revenue)} unit={t('finance.reports.net')} />
        <Kpi icon={Banknote} label={t('finance.reports.kCollected')} value={money(k.collected)} unit={t('finance.reports.paidOut', { value: money(k.paidOut) })} />
        <Kpi icon={Receipt} label={t('finance.reports.kVat')} value={money(k.vatPayable)} unit={t('finance.reports.vatSplit', { out: money(k.outputVat), in: money(k.inputVat) })} />
        <Kpi icon={Percent} label={t('finance.reports.kMargin')} value={money(k.margin)} unit={t('finance.reports.purchases', { value: money(k.purchases) })} />
        <Kpi icon={Wallet} label={t('finance.reports.kAr')} value={money(k.ar)} unit={t('finance.reports.overdue', { value: money(k.arOverdue) })} />
        <Kpi icon={HandCoins} label={t('finance.reports.kAp')} value={money(k.ap)} unit={t('finance.reports.overdue', { value: money(k.apOverdue) })} />
        <Kpi icon={Clock3} label={t('finance.reports.kRate')} value={pct(k.collectionRate)} unit={t('finance.reports.ofInvoiced')} />
        <Kpi icon={CalendarClock} label={t('finance.reports.kDays')} value={days(k.avgDaysToPay)} unit={k.dso === null ? t('finance.reports.toPay') : t('finance.reports.dso', { n: k.dso })} />
      </Reveal>
      <Reveal i={2} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('finance.reports.revenueByMonth')} subtitle={t('finance.reports.byIssueDate', { currency: base })} />
          <div className="mt-3">
            <ColumnChart labels={r.months.map(monthLabel)} values={r.revenueByMonth} fmt={money} />
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('finance.reports.purchasesByMonth')} subtitle={t('finance.reports.byBillDate', { currency: base })} />
          <div className="mt-3">
            <ColumnChart labels={r.months.map(monthLabel)} values={r.purchasesByMonth} fmt={money} color="rgb(var(--b-700))" />
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('finance.reports.cashIn')} subtitle={t('finance.reports.receipts')} />
          <div className="mt-3">
            <ColumnChart labels={r.months.map(monthLabel)} values={r.cashIn} fmt={money} color="#1f9d6b" />
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('finance.reports.cashOut')} subtitle={t('finance.reports.vendorPayments')} />
          <div className="mt-3">
            <ColumnChart labels={r.months.map(monthLabel)} values={r.cashOut} fmt={money} color="#e08a2e" />
          </div>
        </Card>
      </Reveal>
      <Reveal i={3} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('finance.reports.arAgeing')} subtitle={t('finance.reports.balances')} right={canExport && <ExportBtn filename="receivables-ageing.csv" rows={AGING.map(([x]) => x)} columns={ageCols(r.arAgeing)} />} />
          <div className="mt-3">
            <RankList items={ageRows(r.arAgeing)} empty={t('rk.noData')} />
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('finance.reports.apAgeing')} subtitle={t('finance.reports.balances')} right={canExport && <ExportBtn filename="payables-ageing.csv" rows={AGING.map(([x]) => x)} columns={ageCols(r.apAgeing)} />} />
          <div className="mt-3">
            <RankList items={ageRows(r.apAgeing)} empty={t('rk.noData')} />
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('finance.reports.topDebtors')} right={canExport && <ExportBtn filename="top-debtors.csv" rows={r.topDebtors} columns={[{ label: t('finance.receivables.customer'), get: (g) => g.key }, { label: `${t('finance.reports.amount')} (${base})`, get: (g) => g.value }]} />} />
          <div className="mt-3">
            <RankList items={rank(r.topDebtors, total(r.arAgeing))} empty={t('rk.noData')} />
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('finance.reports.topVendors')} right={canExport && <ExportBtn filename="top-vendors-owed.csv" rows={r.topVendors} columns={[{ label: t('finance.reports.vendor'), get: (g) => g.key }, { label: `${t('finance.reports.amount')} (${base})`, get: (g) => g.value }]} />} />
          <div className="mt-3">
            <RankList items={rank(r.topVendors, total(r.apAgeing))} empty={t('rk.noData')} />
          </div>
        </Card>
      </Reveal>
      <Reveal i={4} className="mt-5">
        <Card className="p-5">
          <CardTitle title={t('finance.reports.byCustomer')} subtitle={t('finance.reports.byCustomerHint')} right={canExport && <ExportBtn filename="revenue-by-customer.csv" rows={r.revenueByCustomer} columns={[{ label: t('finance.receivables.customer'), get: (g) => g.key }, { label: t('finance.reports.invoices'), get: (g) => g.count }, { label: `${t('rk.col.net')} (${base})`, get: (g) => g.value }]} />} />
          <div className="mt-3">
            <RankList items={rank(r.revenueByCustomer, k.revenue)} empty={t('rk.noData')} />
          </div>
        </Card>
      </Reveal>
    </div>
  );
}
