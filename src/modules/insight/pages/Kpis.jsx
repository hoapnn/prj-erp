// KPI scorecard: cash conversion cycle (DIO + DSO - DPO), inventory turnover, gross margin and growth against targets.
import { useMemo } from 'react';
import { useI18n } from '../../../platform/i18n';
import { MeterRow } from '../../../ui/charts';
import { sum } from '../../../ui/kitlib.js';
import { DataTable, Screen } from '../../../ui/modkit';
import { Card, CardTitle, PageHeader } from '../../../ui/ui';
import { ccc, margin, turnover } from '../logic';
import { useIns } from '../store';

export default function Kpis() {
  const { t } = useI18n();
  const monthly = useIns((s) => s.monthly);
  const targets = useIns((s) => s.kpiTargets);
  const rows = useMemo(() => monthly.map((m, i) => {
    const w = monthly.slice(Math.max(0, i - 11), i + 1);
    const c = ccc({ revenue: sum(w.map((x) => x.revenue)), cogs: sum(w.map((x) => x.cogs)), inventory: m.inventory, receivables: m.receivables, payables: m.payables, days: w.length * 30.4 });
    return { month: m.month, ...c, turn: turnover(sum(w.map((x) => x.cogs)) * (12 / w.length), w.reduce((s, x) => s + x.inventory, 0) / w.length), margin: margin(sum(w.map((x) => x.revenue)), sum(w.map((x) => x.cogs))) };
  }).reverse(), [monthly]);
  const now = rows[0];
  if (!now) return <Screen><PageHeader eyebrow={t('insight.name')} title={t('insight.kpi.title')} subtitle={t('insight.empty')} /></Screen>;
  return (
    <Screen>
      <PageHeader eyebrow={t('insight.name')} title={t('insight.kpi.title')} subtitle={t('insight.kpi.subtitle')} />
      <Card className="mt-5 max-w-2xl p-5">
        <CardTitle title={t('insight.kpi.ccc')} />
        <div className="mt-3 space-y-3">
          <MeterRow label={`DIO · ${t('insight.kpi.dio')}`} value={now.dio} max={Math.max(now.dio, now.dso, now.dpo) * 1.1} right={`${now.dio} ${t('insight.days')}`} />
          <MeterRow label={`DSO · ${t('insight.kpi.dso')}`} value={now.dso} max={Math.max(now.dio, now.dso, now.dpo) * 1.1} right={`${now.dso} ${t('insight.days')}`} />
          <MeterRow label={`DPO · ${t('insight.kpi.dpo')}`} value={now.dpo} max={Math.max(now.dio, now.dso, now.dpo) * 1.1} right={`${now.dpo} ${t('insight.days')}`} />
        </div>
        <p className="mt-3 text-[13px] font-semibold">CCC = DIO + DSO − DPO = {now.ccc} {t('insight.days')} <span className="font-normal text-ink-3">({t('insight.kpi.target', { n: targets.ccc })})</span></p>
      </Card>
      <p className="mb-2 mt-6 text-[13px] font-bold text-ink">{t('insight.kpi.history')}</p>
      <DataTable exportName="kpi-history.csv" rows={rows} rowKey={(r) => r.month} columns={[{ key: 'month', label: t('insight.month') }, { key: 'dio', label: 'DIO', right: true }, { key: 'dso', label: 'DSO', right: true }, { key: 'dpo', label: 'DPO', right: true }, { key: 'ccc', label: 'CCC', right: true, render: (r) => <span className={r.ccc > targets.ccc ? 'font-semibold text-red-700' : ''}>{r.ccc}</span> }, { key: 'turn', label: t('insight.kpi.turn'), right: true }, { key: 'margin', label: t('insight.dash.margin'), right: true, render: (r) => `${r.margin}%` }]} />
    </Screen>
  );
}
