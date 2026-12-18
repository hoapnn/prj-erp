// Costing and OEE: standard cost roll-up, price/usage/efficiency variance of finished orders, OEE per work centre.
import { Gauge, Layers, Wallet } from 'lucide-react';
import { useMemo } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useMasterData } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { DataTable, Screen } from '../../../ui/modkit';
import { PageHeader, Pill } from '../../../ui/ui';
import { orderVariance } from '../logic';
import { oeeOf } from './Dashboard';
import { useItemRows, useProd } from '../store';

export default function Reports() {
  const { t } = useI18n();
  const md = useMasterData();
  const money = (n) => fmtMoney(n, md.business.currency);
  const rows = useItemRows();
  const orders = useProd((s) => s.orders);
  const items = useProd((s) => s.items);
  const boms = useProd((s) => s.boms);
  const routings = useProd((s) => s.routings);
  const wcs = useProd((s) => s.workCenters);
  const done = orders.filter((o) => o.status === 'done');
  const variances = useMemo(() => done.map((o) => ({ o, v: orderVariance({ order: o, items, boms, routings, workCenters: wcs }) })), [done, items, boms, routings, wcs]);
  const nm = (i) => items.find((x) => x.id === i);
  const oees = wcs.map((w) => ({ w, ...oeeOf(orders, routings, w.id) }));
  const all = oeeOf(orders, routings);
  const pc = (x) => (x ? `${Math.round(x * 1000) / 10}%` : '—');
  const tone = (n) => (n >= 0.85 ? 'green' : n >= 0.6 ? 'amber' : 'red');
  const sign = (n) => (n > 0 ? `+${money(n)}` : money(n));
  return (
    <Screen>
      <PageHeader eyebrow={t('production.name')} title={t('production.rep.title')} subtitle={t('production.rep.subtitle')} />
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Gauge} label="OEE" value={pc(all.oee)} unit={t('production.dash.target')} down={all.oee > 0 && all.oee < 0.85} />
        <Kpi icon={Layers} label={t('production.rep.availability')} value={pc(all.availability)} />
        <Kpi icon={Wallet} label={t('production.rep.orders')} value={done.length} />
        <Kpi icon={Wallet} label={t('production.rep.varTotal')} value={money(variances.reduce((s, x) => s + x.v.price + x.v.usage + x.v.efficiency, 0))} />
      </div>
      <p className="mb-2 mt-6 text-[13px] font-bold text-ink">OEE · {t('production.routing.wc')}</p>
      <DataTable exportName="oee.csv" rows={oees} rowKey={(r) => r.w.id} empty={t('production.rep.noOee')} columns={[{ key: 'w', label: t('production.routing.wc'), get: (r) => r.w.name }, { key: 'a', label: t('production.rep.availability'), right: true, get: (r) => r.availability, render: (r) => pc(r.availability) }, { key: 'p', label: t('production.rep.performance'), right: true, get: (r) => r.performance, render: (r) => pc(r.performance) }, { key: 'q', label: t('production.rep.quality'), right: true, get: (r) => r.quality, render: (r) => pc(r.quality) }, { key: 'o', label: 'OEE', right: true, get: (r) => r.oee, render: (r) => (r.oee ? <Pill tone={tone(r.oee)}>{pc(r.oee)}</Pill> : '—') }]} />
      <p className="mb-2 mt-6 text-[13px] font-bold text-ink">{t('production.rep.variance')}</p>
      <DataTable exportName="variance.csv" rows={variances} rowKey={(r) => r.o.id} empty={t('production.rep.noVar')} columns={[{ key: 'n', label: t('production.col.number'), get: (r) => r.o.number }, { key: 'i', label: t('production.col.item'), get: (r) => nm(r.o.item)?.name }, { key: 'u', label: t('production.rep.unit'), right: true, get: (r) => r.v.unit, render: (r) => money(r.v.unit) }, { key: 'p', label: t('production.rep.price'), right: true, get: (r) => r.v.price, render: (r) => sign(r.v.price) }, { key: 'us', label: t('production.rep.usage'), right: true, get: (r) => r.v.usage, render: (r) => sign(r.v.usage) }, { key: 'e', label: t('production.rep.efficiency'), right: true, get: (r) => r.v.efficiency, render: (r) => sign(r.v.efficiency) }]} />
      <p className="mb-2 mt-6 text-[13px] font-bold text-ink">{t('production.rep.std')}</p>
      <DataTable exportName="standard-cost.csv" rows={rows.filter((r) => r.kind !== 'rm')} columns={[{ key: 'sku', label: 'SKU' }, { key: 'name', label: t('production.col.name') }, { key: 'm', label: t('production.rep.material'), right: true, get: (r) => r.cost.material, render: (r) => money(r.cost.material) }, { key: 'l', label: t('production.rep.labour'), right: true, get: (r) => r.cost.labour, render: (r) => money(r.cost.labour) }, { key: 't', label: t('production.rep.total'), right: true, get: (r) => r.cost.total, render: (r) => money(r.cost.total) }]} />
    </Screen>
  );
}
