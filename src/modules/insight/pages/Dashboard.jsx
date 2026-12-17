// Executive dashboard: revenue and margin, cash conversion cycle, 12-month trend with the forecast, anomalies and the live feed.
import { Coins, Percent, Repeat, TrendingUp, Wallet } from 'lucide-react';
import { useMemo } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useMasterData } from '../../../platform/store';
import { sum } from '../../../ui/kitlib.js';
import Kpi from '../../../ui/Kpi';
import { Screen } from '../../../ui/modkit';
import { ColumnChart } from '../../../ui/reportKit';
import { Card, CardTitle, PageHeader, Pill } from '../../../ui/ui';
import { anomalies, ccc, forecast, growth, margin } from '../logic';
import { useIns } from '../store';

export default function Dashboard() {
  const { t } = useI18n();
  const md = useMasterData();
  const monthly = useIns((s) => s.monthly);
  const feed = useIns((s) => s.feed);
  const targets = useIns((s) => s.kpiTargets);
  const money = (n) => fmtMoney(n, md.business.currency);
  const rev = monthly.map((m) => m.revenue);
  const last12 = monthly.slice(-12);
  const c = useMemo(() => (monthly.length ? ccc({ revenue: sum(last12.map((m) => m.revenue)), cogs: sum(last12.map((m) => m.cogs)), inventory: monthly[monthly.length - 1].inventory, receivables: monthly[monthly.length - 1].receivables, payables: monthly[monthly.length - 1].payables }) : null), [monthly]); // eslint-disable-line react-hooks/exhaustive-deps
  const fc = useMemo(() => forecast(rev, 3), [monthly]); // eslint-disable-line react-hooks/exhaustive-deps
  const odd = useMemo(() => anomalies(rev), [monthly]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!monthly.length) return <Screen><PageHeader eyebrow={t('insight.name')} title={t('insight.dash.title')} subtitle={t('insight.empty')} /></Screen>;
  return (
    <Screen>
      <PageHeader eyebrow={t('insight.name')} title={t('insight.dash.title')} subtitle={t('insight.dash.subtitle')} />
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi icon={Coins} label={t('insight.dash.revenue')} value={money(sum(last12.map((m) => m.revenue)))} />
        <Kpi icon={TrendingUp} label={t('insight.dash.growth')} value={growth(rev) ?? '—'} unit="%" down={(growth(rev) ?? 0) < 0} />
        <Kpi icon={Percent} label={t('insight.dash.margin')} value={margin(sum(last12.map((m) => m.revenue)), sum(last12.map((m) => m.cogs))) ?? '—'} unit="%" />
        <Kpi icon={Wallet} label="CCC" value={c.ccc} unit={t('insight.days')} down={c.ccc > targets.ccc} />
        <Kpi icon={Repeat} label="DSO" value={c.dso} unit={t('insight.days')} />
      </div>
      <Card className="mt-6 p-5">
        <CardTitle title={t('insight.dash.trend')} />
        <ColumnChart labels={[...monthly.slice(-12).map((m) => m.month.slice(2)), ...fc.map((_, i) => `+${i + 1}`)]} values={[...monthly.slice(-12).map((m) => m.revenue), ...fc]} fmt={money} />
        <p className="mt-2 text-[12px] text-ink-3">{t('insight.dash.fcNote')}</p>
      </Card>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5"><CardTitle title={t('insight.dash.anomalies')} />
          <div className="mt-3 space-y-2 text-[13px]">{odd.length === 0 && <p className="text-ink-3">{t('insight.dash.noAnomaly')}</p>}{odd.map((a) => <p key={a.i}><Pill tone="red">z {a.z}</Pill> {monthly[a.i].month}: {money(a.v)}</p>)}</div>
        </Card>
        <Card className="p-5"><CardTitle title={t('insight.dash.feed')} />
          <div className="mt-3 space-y-1 text-[12.5px]">{feed.length === 0 && <p className="text-ink-3">{t('insight.dash.noFeed')}</p>}{feed.slice(0, 8).map((f) => <p key={f.id}><span className="text-ink-4">{f.at.slice(11)}</span> {f.name} {f.text}</p>)}</div>
        </Card>
      </div>
    </Screen>
  );
}
