// Portal revenue reports: recurring revenue, billing and collection, ageing, seat use and customers to call.
import { AlarmClock, Armchair, CircleDollarSign, HandCoins, TrendingUp, Users } from 'lucide-react';
import { useMemo } from 'react';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useVvs } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { ColumnChart, ExportBtn, RankList } from '../../../ui/reportKit';
import { Card, CardTitle, PageHeader, Pill, Reveal } from '../../../ui/ui';
import { TenantStatus, vnd, vndShort } from '../components/parts';
import '../messages.more';
import { portalReport } from '../report';

const monthLabel = (k) => `${k.slice(5)}/${k.slice(2, 4)}`;
const BUCKET_TONE = { current: 'green', d30: 'amber', d60: 'amber', d90: 'red' };

export default function Reports({ onNavigate }) {
  const { t } = useI18n();
  const { vvs, tenants, data, access } = useVvs();
  const r = useMemo(() => portalReport({ vvs, tenants, data }), [vvs, tenants, data]);
  const canExport = access.can('portal', 'reports', 'export');
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('portal.eyebrow')} title={t('portal.reports.title')} subtitle={t('portal.reports.subtitle')} />
      <Reveal i={1} className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi icon={CircleDollarSign} label={t('portal.reports.kMrr')} value={vndShort(r.mrr)} unit={t('portal.reports.payingN', { n: r.payingCount })} />
        <Kpi icon={TrendingUp} label={t('portal.reports.kArr')} value={vndShort(r.arr)} />
        <Kpi icon={Users} label={t('portal.reports.kArpa')} value={r.arpa === null ? '—' : vndShort(r.arpa)} />
        <Kpi icon={HandCoins} label={t('portal.reports.kCollect')} value={r.collectionRate === null ? '—' : `${r.collectionRate}%`} unit={t('portal.reports.billedOf', { collected: vndShort(r.collected90), billed: vndShort(r.billed90) })} />
        <Kpi icon={Armchair} label={t('portal.reports.kSeats')} value={`${r.seatsUsed}/${r.seats}`} unit={`${r.seatUse}%`} />
        <Kpi icon={AlarmClock} label={t('portal.reports.kOutstanding')} value={vndShort(r.outstanding)} unit={r.overdue > 0 ? t('portal.reports.overdueOf', { value: vndShort(r.overdue) }) : undefined} down={r.overdue > 0} />
      </Reveal>
      <Reveal i={2} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('portal.reports.byPlan')} />
          <div className="mt-3"><RankList items={r.mrrByPlan.map((g) => ({ key: String(g.key), label: String(g.key), value: g.value, right: vnd(g.value) }))} empty={t('rk.noData')} /></div>
          <p className="mb-1 mt-5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('portal.reports.topCustomers')}</p>
          <RankList items={r.topCustomers.map((g) => ({ key: String(g.key), label: g.other ? t('rk.other') : g.key, other: g.other, value: g.value, right: vnd(g.value) }))} empty={t('rk.noData')} />
          {r.payingCount > 1 && <p className="mt-3 text-[12px] text-ink-3">{t('portal.reports.topShare', { share: r.topShare })}</p>}
        </Card>
        <Card className="p-5">
          <CardTitle title={t('portal.reports.flow')} subtitle={t('portal.reports.flowHint')} />
          <div className="mt-3"><ColumnChart labels={r.months.map(monthLabel)} values={r.billedByMonth} fmt={vndShort} height={160} /></div>
          <p className="mt-1 text-[12px] text-ink-3">{t('portal.reports.billed')}</p>
          <div className="mt-3"><ColumnChart labels={r.months.map(monthLabel)} values={r.collectedByMonth} fmt={vndShort} height={160} color="#6b8fd6" /></div>
          <p className="mt-1 text-[12px] text-ink-3">{t('portal.reports.collected')}</p>
        </Card>
      </Reveal>
      <Reveal i={3} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('portal.reports.ageing')} right={canExport && <ExportBtn filename="receivables-ageing.csv" rows={Object.entries(r.ageing)} columns={[{ label: t('portal.reports.ageing'), get: ([k]) => t(`portal.reports.bucket.${k}`) }, { label: '#', get: ([, g]) => g.count }, { label: t('rk.col.total'), get: ([, g]) => g.value }]} />} />
          <div className="mt-3 space-y-2">
            {Object.entries(r.ageing).map(([k, g]) => (
              <div key={k} className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2.5 text-[12.5px]">
                <span className="flex min-w-0 items-center gap-2"><Pill tone={BUCKET_TONE[k]}>{t(`portal.reports.bucket.${k}`)}</Pill><span className="text-ink-4">{t('portal.reports.invoices', { count: g.count })}</span></span>
                <b className="tabular-nums text-ink">{vnd(g.value)}</b>
              </div>
            ))}
          </div>
          <p className="mb-1 mt-5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('portal.reports.trials')}</p>
          <div className="space-y-1">
            {r.trials.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('portal.reports.noTrials')}</p>}
            {r.trials.map((x) => (
              <button key={x.id} type="button" onClick={() => onNavigate('portal-tenant', { tenant: x.id })} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white">
                <span className="min-w-0 flex-1 text-[12.5px]"><b className="block truncate text-ink">{x.name}</b><span className="block truncate text-ink-4">{fmtDay(x.trialEnds)}</span></span>
                <Pill tone={x.daysLeft < 0 ? 'red' : x.daysLeft <= 7 ? 'amber' : 'grey'}>{x.daysLeft < 0 ? t('portal.reports.trialOver', { n: -x.daysLeft }) : t('portal.reports.trialDays', { n: x.daysLeft })}</Pill>
              </button>
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('portal.reports.atRisk')} subtitle={t('portal.reports.atRiskHint')} />
          <div className="mt-2 space-y-1">
            {r.atRisk.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('portal.reports.noRisk')}</p>}
            {r.atRisk.map((x) => (
              <button key={x.id} type="button" onClick={() => onNavigate('portal-tenant', { tenant: x.id })} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white">
                <span className="min-w-0 flex-1 text-[12.5px]"><b className="block truncate text-ink">{x.name}</b><span className="block truncate text-ink-4">{x.owed > 0 ? t('portal.reports.owes', { value: vnd(x.owed) }) : x.plan}</span></span>
                <TenantStatus status={x.status} />
              </button>
            ))}
          </div>
          <p className="mb-1 mt-5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('portal.reports.seatUse')}</p>
          <RankList items={r.rows.filter((x) => x.seats > 0).map((x) => ({ key: x.id, label: x.name, value: x.used / x.seats, right: t('portal.reports.seatOf', { used: x.used, seats: x.seats }) }))} empty={t('rk.noData')} />
        </Card>
      </Reveal>
    </div>
  );
}
