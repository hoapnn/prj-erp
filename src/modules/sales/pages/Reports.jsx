// Sales reports: what was booked, by whom, for whom and of what, and how well it was delivered.
import { Ban, CalendarClock, CircleDollarSign, Clock3, FileClock, PackageCheck, ShoppingBag, Timer } from 'lucide-react';
import { useMemo, useState } from 'react';
import { topWithOther, share } from '../../../platform/report/aggregate';
import { TODAY_ISO, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { ColumnChart, ExportBtn, RangeSwitch, RankList } from '../../../ui/reportKit';
import { Card, CardTitle, PageHeader, Reveal } from '../../../ui/ui';
import '../messages.more';
import { salesReport } from '../report';
import { useOrders } from '../store';

const monthLabel = (k) => `${k.slice(5)}/${k.slice(2, 4)}`;

export default function Reports() {
  const { t } = useI18n();
  const access = useAccess();
  const orders = useOrders();
  const [range, setRange] = useState('year');
  const r = useMemo(() => salesReport(orders, { range, today: TODAY_ISO }), [orders, range]);
  const money = (v) => fmtMoney(v, r.currency);
  const canExport = access.can('sales', 'reports', 'export');
  const rank = (groups, label, right) => topWithOther(groups, 8, t('rk.other')).map((g) => ({ key: String(g.key), label: g.other ? g.key : label(g), value: g.value, other: g.other, right: right(g) }));
  const byCustomer = rank(r.byCustomer, (g) => g.key, (g) => `${money(g.value)} · ${share(g.value, r.bookedNet)}%`);
  const byProduct = rank(r.byProduct, (g) => g.key, (g) => `${money(g.value)} · ${g.qty.toLocaleString('en-US')}`);
  const byOwner = rank(r.byOwner, (g) => personById(g.key)?.name || g.key, (g) => `${money(g.value)} · ${g.count}`);
  const k = r.kpi;
  const pctOrDash = (v) => (v === null ? '—' : `${v}%`);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('sales.reports.eyebrow')} title={t('sales.reports.title')} subtitle={t('sales.reports.subtitle', { currency: r.currency })} actions={<div className="max-w-full overflow-x-auto"><RangeSwitch value={range} onChange={setRange} /></div>} />
      {r.skipped > 0 && <p className="mt-4 rounded-xl bg-soft px-3 py-2 text-[12.5px] text-ink-3">{t('sales.reports.skipped', { count: r.skipped, currency: r.currency })}</p>}
      <Reveal i={1} className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={CircleDollarSign} label={t('sales.reports.kBooked')} value={money(k.bookedNet)} unit={t('sales.reports.net')} />
        <Kpi icon={ShoppingBag} label={t('sales.reports.kOrders')} value={k.bookedCount} unit={t('sales.reports.avg', { value: money(Math.round(k.avgOrder)) })} />
        <Kpi icon={FileClock} label={t('sales.reports.kPipeline')} value={money(k.pipelineNet)} unit={t('sales.reports.drafts', { count: k.pipelineCount })} />
        <Kpi icon={PackageCheck} label={t('sales.reports.kFill')} value={`${k.fillRate}%`} unit={t('sales.reports.ofQty')} />
        <Kpi icon={CalendarClock} label={t('sales.reports.kOnTime')} value={pctOrDash(k.onTimeRate)} unit={t('sales.reports.ofDelivered')} />
        <Kpi icon={Timer} label={t('sales.reports.kLead')} value={k.avgLeadDays === null ? '—' : t('sales.reports.days', { n: k.avgLeadDays })} unit={t('sales.reports.orderToDone')} />
        <Kpi icon={Clock3} label={t('sales.reports.kOverdue')} value={k.overdueCount} unit={t('sales.reports.ofOpen', { count: k.openCount })} />
        <Kpi icon={Ban} label={t('sales.reports.kCancel')} value={`${k.cancelRate}%`} unit={t('sales.reports.cancelled', { count: k.cancelledCount })} />
      </Reveal>
      <Reveal i={2} className="mt-5">
        <Card className="p-5">
          <CardTitle title={t('sales.reports.byMonth')} subtitle={t('sales.reports.byMonthHint', { currency: r.currency })} />
          <div className="mt-3">
            <ColumnChart labels={r.months.map(monthLabel)} values={r.byMonth} fmt={money} />
          </div>
        </Card>
      </Reveal>
      <Reveal i={3} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('sales.reports.byCustomer')} right={canExport && <ExportBtn filename="sales-by-customer.csv" rows={r.byCustomer} columns={[{ label: t('sales.order.customer'), get: (g) => g.key }, { label: t('sales.reports.orders'), get: (g) => g.count }, { label: `${t('sales.reports.net')} (${r.currency})`, get: (g) => g.value }, { label: t('rk.share'), get: (g) => share(g.value, r.bookedNet) }]} />} />
          <div className="mt-3">
            <RankList items={byCustomer} empty={t('rk.noData')} />
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('sales.reports.byProduct')} subtitle={t('sales.reports.byProductHint')} right={canExport && <ExportBtn filename="sales-by-product.csv" rows={r.byProduct} columns={[{ label: t('sales.reports.item'), get: (g) => g.key }, { label: t('sales.reports.qty'), get: (g) => g.qty }, { label: `${t('sales.reports.net')} (${r.currency})`, get: (g) => g.value }]} />} />
          <div className="mt-3">
            <RankList items={byProduct} empty={t('rk.noData')} />
          </div>
        </Card>
      </Reveal>
      <Reveal i={4} className="mt-5">
        <Card className="p-5">
          <CardTitle title={t('sales.reports.byOwner')} subtitle={t('sales.reports.byOwnerHint')} right={canExport && <ExportBtn filename="sales-by-owner.csv" rows={r.byOwner} columns={[{ label: t('sales.orders.col.owner'), get: (g) => personById(g.key)?.name || g.key }, { label: t('sales.reports.orders'), get: (g) => g.count }, { label: `${t('sales.reports.net')} (${r.currency})`, get: (g) => g.value }]} />} />
          <div className="mt-3">
            <RankList items={byOwner} empty={t('rk.noData')} />
          </div>
        </Card>
      </Reveal>
    </div>
  );
}
