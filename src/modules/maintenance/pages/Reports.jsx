// Reliability and cost: MTBF / MTTR / availability per machine, maintenance cost against asset value, failure causes.
import { useMemo } from 'react';
import { TODAY_ISO, addDays, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useMasterData } from '../../../platform/store';
import { MeterRow } from '../../../ui/charts';
import { groupBy, sum } from '../../../ui/kitlib.js';
import { DataTable, Screen } from '../../../ui/modkit';
import { Card, CardTitle, PageHeader } from '../../../ui/ui';
import { orderCost, reliability } from '../logic';
import { useMt } from '../store';

export default function Reports() {
  const { t } = useI18n();
  const md = useMasterData();
  const equipment = useMt((s) => s.equipment);
  const wos = useMt((s) => s.workOrders);
  const rate = useMt((s) => s.settings.rate);
  const money = (n) => fmtMoney(n, md.business.currency);
  const since = addDays(TODAY_ISO, -90);
  const rows = useMemo(() => equipment.map((e) => {
    const mine = wos.filter((w) => w.asset === e.id && w.doneAt && w.reportedAt.slice(0, 10) >= since);
    const r = reliability({ failures: mine.filter((w) => w.type === 'cm' && w.downMin > 0), operatingHours: e.runHoursPerDay * 90 });
    const cost = sum(mine, (w) => orderCost(w, rate));
    return { e, ...r, cost, ratio: e.value ? (cost / e.value) * 100 : 0, orders: mine.length };
  }), [equipment, wos, rate, since]);
  const causes = Object.entries(groupBy(wos.filter((w) => w.type === 'cm' && w.cause), (w) => w.cause)).map(([k, v]) => [k, v.length]).sort((a, b) => b[1] - a[1]);
  return (
    <Screen>
      <PageHeader eyebrow={t('maintenance.name')} title={t('maintenance.rep.title')} subtitle={t('maintenance.rep.subtitle')} />
      <div className="mt-5">
        <DataTable exportName="reliability.csv" rows={rows} rowKey={(r) => r.e.id} columns={[{ key: 'e', label: t('maintenance.col.asset'), get: (r) => r.e.name }, { key: 'failures', label: t('maintenance.rep.failures'), right: true }, { key: 'mtbf', label: 'MTBF (h)', right: true, render: (r) => r.mtbf ?? '—' }, { key: 'mttr', label: 'MTTR (h)', right: true, render: (r) => r.mttr ?? '—' }, { key: 'availability', label: t('maintenance.rep.availability'), right: true, render: (r) => `${r.availability}%` }, { key: 'cost', label: t('maintenance.rep.cost'), right: true, render: (r) => money(r.cost) }, { key: 'ratio', label: t('maintenance.rep.ratio'), right: true, get: (r) => Math.round(r.ratio * 100) / 100, render: (r) => `${Math.round(r.ratio * 100) / 100}%` }]} />
      </div>
      <Card className="mt-6 max-w-xl p-5">
        <CardTitle title={t('maintenance.rep.causes')} />
        <div className="mt-3 space-y-3">{causes.map(([k, n]) => <MeterRow key={k} label={t(`maintenance.cause.${k}`)} value={n} max={causes[0][1]} right={String(n)} />)}{causes.length === 0 && <p className="text-[13px] text-ink-3">{t('maintenance.dash.none')}</p>}</div>
      </Card>
    </Screen>
  );
}
