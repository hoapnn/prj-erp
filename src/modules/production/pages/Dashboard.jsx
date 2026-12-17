// Production overview: open orders, late orders, shortages, capacity of the week and the last OEE.
import { AlertTriangle, Factory, Gauge, PackageX, Timer } from 'lucide-react';
import { useMemo } from 'react';
import { TODAY_ISO, fmtShort } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { sum } from '../../../ui/kitlib.js';
import Kpi from '../../../ui/Kpi';
import { DataTable, Screen, Status } from '../../../ui/modkit';
import { Card, CardTitle, PageHeader, Reveal } from '../../../ui/ui';
import { MeterRow } from '../../../ui/charts';
import { capacityLoad, oee, shortages } from '../logic';
import { MO_STATUS, useProd } from '../store';

export const oeeOf = (orders, routings, wc) => {
  const ops = orders.flatMap((o) => o.ops.filter((x) => (!wc || x.wc === wc) && x.shiftMin > 0).map((x) => ({ ...x, run: routings.find((r) => r.item === o.item)?.ops.find((y) => y.seq === x.seq)?.run || 0 })));
  const produced = sum(ops, (x) => x.produced);
  return oee({ plannedMin: sum(ops, (x) => x.shiftMin), downMin: sum(ops, (x) => x.downMin), idealCycleMin: produced ? sum(ops, (x) => x.run * x.produced) / produced : 0, produced, good: sum(ops, (x) => x.good) });
};

export default function Dashboard({ onNavigate }) {
  const { t } = useI18n();
  const orders = useProd((s) => s.orders);
  const items = useProd((s) => s.items);
  const boms = useProd((s) => s.boms);
  const routings = useProd((s) => s.routings);
  const workCenters = useProd((s) => s.workCenters);
  const open = orders.filter((o) => ['planned', 'released', 'in_progress'].includes(o.status));
  const late = open.filter((o) => o.due < TODAY_ISO);
  const short = useMemo(() => open.filter((o) => o.status === 'planned' || o.status === 'released').map((o) => ({ o, s: shortages(boms, items, o.item, o.qty) })).filter((x) => x.s.length), [open, boms, items]);
  const load = useMemo(() => capacityLoad({ routings, workCenters, orders: open, days: 7 }), [routings, workCenters, open]);
  const all = oeeOf(orders, routings);
  const name = (id) => items.find((i) => i.id === id);
  return (
    <Screen>
      <PageHeader eyebrow={t('production.name')} title={t('production.dash.title')} subtitle={t('production.dash.subtitle')} />
      <Reveal i={1} className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Factory} label={t('production.dash.open')} value={open.length} />
        <Kpi icon={Timer} label={t('production.dash.late')} value={late.length} down={late.length > 0} />
        <Kpi icon={PackageX} label={t('production.dash.short')} value={short.length} down={short.length > 0} />
        <Kpi icon={Gauge} label="OEE" value={all.oee ? `${Math.round(all.oee * 100)}%` : '—'} unit={t('production.dash.target')} down={all.oee > 0 && all.oee < 0.85} />
      </Reveal>
      <Reveal i={2} className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <p className="mb-2 text-[13px] font-bold text-ink">{t('production.dash.upcoming')}</p>
          <DataTable
            rows={[...open].sort((a, b) => a.due.localeCompare(b.due))}
            onRow={() => onNavigate('production-orders')}
            columns={[
              { key: 'number', label: t('production.col.number') },
              { key: 'item', label: t('production.col.item'), get: (o) => name(o.item)?.name },
              { key: 'qty', label: t('production.col.qty'), right: true },
              { key: 'due', label: t('production.col.due'), render: (o) => <span className={o.due < TODAY_ISO ? 'font-semibold text-[#b4532a]' : ''}>{fmtShort(o.due)}</span> },
              { key: 'status', label: t('production.col.status'), render: (o) => <Status map={MO_STATUS} value={o.status} /> },
            ]}
          />
        </div>
        <Card className="p-5">
          <CardTitle title={t('production.dash.capacity')} subtitle={t('production.dash.capacityHint')} />
          <div className="mt-3 space-y-3">
            {load.map((l) => (
              <MeterRow key={l.wc} label={workCenters.find((w) => w.id === l.wc)?.name} value={Math.min(l.util, 150)} max={150} right={`${l.util}%`} color={l.over ? '#b4532a' : undefined} />
            ))}
          </div>
          {short.length > 0 && (
            <div className="mt-5 rounded-xl bg-[#fbf1ea] p-3 text-[12.5px] text-[#8a3f1a]">
              <p className="flex items-center gap-1.5 font-bold">
                <AlertTriangle size={14} /> {t('production.dash.shortTitle')}
              </p>
              {short.slice(0, 3).map(({ o, s }) => (
                <p key={o.id} className="mt-1">
                  {o.number}: {s.map((x) => `${name(x.item)?.sku} −${x.short}`).join(', ')}
                </p>
              ))}
            </div>
          )}
        </Card>
      </Reveal>
    </Screen>
  );
}
