// Purchasing analytics: spend, vendors, late orders, receiving performance and payables ageing.
import { AlarmClock, CalendarCheck, ShoppingCart, Timer, Truck, Wallet } from 'lucide-react';
import { useMemo } from 'react';
import { TODAY_ISO, fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { ColumnChart, ExportBtn, RankList } from '../../../ui/reportKit';
import { Card, CardTitle, PageHeader, Pill, Reveal } from '../../../ui/ui';
import '../messages.more';
import { procurementReport } from '../report';
import { poTotals, useBills, useProc, useRequests, useToBase } from '../store';

const monthLabel = (k) => `${k.slice(5)}/${k.slice(2, 4)}`;
const BUCKET_TONE = { current: 'green', d30: 'amber', d60: 'amber', d90: 'red' };

export default function Reports({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const toBase = useToBase();
  const orders = useProc((s) => s.orders);
  const bills = useBills();
  const requests = useRequests();
  const r = useMemo(() => procurementReport({ orders, bills, requests, total: (o) => poTotals(o).total, toBase, today: TODAY_ISO }), [orders, bills, requests, toBase]);
  const canExport = access.can('procurement', 'reports', 'export');
  const money = (v) => fmtMoney(v, md.business.currency);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('procurement.reports.eyebrow')} title={t('procurement.reports.title')} subtitle={t('procurement.reports.subtitle')} />
      <Reveal i={1} className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi icon={ShoppingCart} label={t('procurement.reports.kCommitted')} value={money(r.committed)} unit={t('procurement.reports.orders', { count: r.committedCount })} />
        <Kpi icon={Truck} label={t('procurement.reports.kOpen')} value={money(r.openValue)} unit={r.awaitingApproval ? t('procurement.reports.awaiting', { n: r.awaitingApproval }) : t('procurement.reports.orders', { count: r.openCount })} />
        <Kpi icon={AlarmClock} label={t('procurement.reports.kLate')} value={r.late.length} down={r.late.length > 0} />
        <Kpi icon={Timer} label={t('procurement.reports.kLead')} value={r.avgLead === null ? '—' : t('procurement.reports.days', { n: r.avgLead })} />
        <Kpi icon={CalendarCheck} label={t('procurement.reports.kOnTime')} value={r.onTimeRate === null ? '—' : `${r.onTimeRate}%`} unit={t('procurement.reports.ofReceived', { n: r.receivedCount })} />
        <Kpi icon={Wallet} label={t('procurement.reports.kOwed')} value={money(r.owed)} unit={r.overdue > 0 ? t('procurement.reports.overdueOf', { value: money(r.overdue) }) : undefined} down={r.overdue > 0} />
      </Reveal>
      <Reveal i={2} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('procurement.reports.spendByMonth')} subtitle={t('procurement.reports.spendByMonthHint')} />
          <div className="mt-3"><ColumnChart labels={r.months.map(monthLabel)} values={r.spendByMonth} fmt={money} /></div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('procurement.reports.byVendor')} subtitle={r.vendorCount > 1 ? t('procurement.reports.vendorShare', { share: r.vendorTopShare }) : undefined} right={canExport && <ExportBtn filename="spend-by-vendor.csv" rows={r.byVendor} columns={[{ label: t('procurement.reports.vendor'), get: (g) => g.key }, { label: t('procurement.reports.value'), get: (g) => g.value }]} />} />
          <div className="mt-3"><RankList items={r.byVendor.map((g) => ({ key: String(g.key), label: g.other ? t('rk.other') : g.key, other: g.other, value: g.value, right: money(g.value) }))} empty={t('rk.noData')} /></div>
        </Card>
      </Reveal>
      <Reveal i={3} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('procurement.reports.lateTitle')} subtitle={t('procurement.reports.lateHint')} right={canExport && <ExportBtn filename="late-orders.csv" rows={r.late} columns={[{ label: t('procurement.reports.order'), get: (x) => x.number }, { label: t('procurement.reports.vendor'), get: (x) => x.vendorName }, { label: t('procurement.reports.expected'), get: (x) => x.expectedDate }, { label: t('procurement.reports.kLate'), get: (x) => x.daysLate }, { label: t('procurement.reports.value'), get: (x) => x.value }]} />} />
          <div className="mt-2 space-y-1">
            {r.late.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('procurement.reports.noLate')}</p>}
            {r.late.map((x) => (
              <button key={x.id} type="button" onClick={() => onNavigate('procurement-orders', { order: x.id })} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white">
                <span className="min-w-0 flex-1 text-[12.5px]">
                  <b className="block truncate text-ink">{x.number} · {x.vendorName}</b>
                  <span className="block truncate text-ink-4">{t('procurement.reports.expected')} {fmtDay(x.expectedDate)} · {money(x.value)}</span>
                </span>
                <Pill tone={x.daysLate > 7 ? 'red' : 'amber'}>{t('procurement.reports.daysLate', { n: x.daysLate })}</Pill>
              </button>
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('procurement.reports.ageing')} subtitle={t('procurement.reports.ageingHint')} right={canExport && <ExportBtn filename="payables-ageing.csv" rows={Object.entries(r.ageing)} columns={[{ label: t('procurement.reports.ageing'), get: ([k]) => t(`procurement.reports.bucket.${k}`) }, { label: '#', get: ([, g]) => g.count }, { label: t('procurement.reports.value'), get: ([, g]) => g.value }]} />} />
          <div className="mt-3 space-y-2">
            {Object.entries(r.ageing).map(([k, g]) => (
              <div key={k} className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2.5 text-[12.5px]">
                <span className="flex min-w-0 items-center gap-2"><Pill tone={BUCKET_TONE[k]}>{t(`procurement.reports.bucket.${k}`)}</Pill><span className="text-ink-4">{t('procurement.reports.bills', { count: g.count })}</span></span>
                <b className="tabular-nums text-ink">{money(g.value)}</b>
              </div>
            ))}
          </div>
          <p className="mb-1 mt-5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('procurement.reports.pipeline')}</p>
          <RankList items={['pending', 'approved', 'ordered', 'rejected'].map((k) => ({ key: k, label: t(`procurement.reports.stage.${k}`), value: r.requests[k], right: String(r.requests[k]) }))} empty={t('rk.noData')} />
        </Card>
      </Reveal>
    </div>
  );
}
