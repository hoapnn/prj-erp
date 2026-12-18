// Forecast and anomalies: trend with seasonality for the next months, the back-test error, and the months that look odd.
import { useMemo } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useMasterData } from '../../../platform/store';
import { DataTable, Screen } from '../../../ui/modkit';
import { Card, PageHeader, Pill } from '../../../ui/ui';
import { anomalies, backtest, forecast } from '../logic';
import { useIns } from '../store';

const nextMonth = (ym, k) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + k, 1)); return d.toISOString().slice(0, 7); };

export default function Forecast() {
  const { t } = useI18n();
  const md = useMasterData();
  const monthly = useIns((s) => s.monthly);
  const money = (n) => fmtMoney(n, md.business.currency);
  const rev = monthly.map((m) => m.revenue);
  const fc = useMemo(() => forecast(rev, 6), [monthly]); // eslint-disable-line react-hooks/exhaustive-deps
  const err = useMemo(() => (rev.length > 6 ? backtest(rev, 3) : null), [monthly]); // eslint-disable-line react-hooks/exhaustive-deps
  const odd = useMemo(() => anomalies(rev), [monthly]); // eslint-disable-line react-hooks/exhaustive-deps
  const last = monthly[monthly.length - 1]?.month;
  return (
    <Screen>
      <PageHeader eyebrow={t('insight.name')} title={t('insight.fc.title')} subtitle={t('insight.fc.subtitle')} />
      <Card className="mt-5 max-w-md p-5"><p className="text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('insight.fc.mape')}</p><p className="mt-1 text-2xl font-extrabold" data-testid="mape">{err == null ? '—' : `${err}%`}</p><p className="mt-1 text-[12.5px] text-ink-3">{t('insight.fc.mapeNote')}</p></Card>
      <p className="mb-2 mt-6 text-[13px] font-bold text-ink">{t('insight.fc.next')}</p>
      <DataTable exportName="forecast.csv" rows={fc.map((v, i) => ({ month: last ? nextMonth(last, i + 1) : '', v }))} rowKey={(r) => r.month} columns={[{ key: 'month', label: t('insight.month') }, { key: 'v', label: t('insight.fc.value'), right: true, render: (r) => money(r.v) }]} />
      <p className="mb-2 mt-6 text-[13px] font-bold text-ink">{t('insight.dash.anomalies')}</p>
      <DataTable rows={odd} rowKey={(r) => r.i} empty={t('insight.dash.noAnomaly')} columns={[{ key: 'm', label: t('insight.month'), get: (r) => monthly[r.i].month }, { key: 'v', label: t('insight.fc.value'), right: true, render: (r) => money(r.v) }, { key: 'z', label: 'z', right: true, render: (r) => <Pill tone="red">{r.z}</Pill> }]} />
    </Screen>
  );
}
