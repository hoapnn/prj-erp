// MPS and MRP: demand (sales orders and forecast), net requirements against stock, planned orders, capacity check.
import { Play, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { TODAY_ISO, fmtShort } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useUi } from '../../../platform/store';
import { DataTable, RecordModal, Screen } from '../../../ui/modkit';
import { MeterRow } from '../../../ui/charts';
import { Btn, Card, CardTitle, PageHeader, Pill } from '../../../ui/ui';
import { capacityLoad, runMrp } from '../logic';
import { useProd, useProdActions } from '../store';

export default function Planning() {
  const { t } = useI18n();
  const access = useAccess();
  const { toast } = useUi();
  const act = useProdActions();
  const items = useProd((s) => s.items);
  const boms = useProd((s) => s.boms);
  const demands = useProd((s) => s.demands);
  const workCenters = useProd((s) => s.workCenters);
  const routings = useProd((s) => s.routings);
  const [result, setResult] = useState(null);
  const [dm, setDm] = useState(null);
  const can = access.can('production', 'planning', 'run');
  const nm = (id) => items.find((i) => i.id === id);
  const run = () => {
    try {
      setResult(runMrp({ items, boms, demands, today: TODAY_ISO }));
    } catch (e) {
      toast(String(e.message));
    }
  };
  const moLoad = useMemo(() => (result ? capacityLoad({ routings, workCenters, orders: result.planned.filter((p) => p.type === 'MO'), days: 14 }) : []), [result, routings, workCenters]);
  return (
    <Screen>
      <PageHeader eyebrow={t('production.name')} title={t('production.plan.title')} subtitle={t('production.plan.subtitle')} actions={can && <Btn icon={Play} onClick={run}>{t('production.plan.run')}</Btn>} />
      <div className="mt-5 flex items-center justify-between"><p className="text-[13px] font-bold text-ink">{t('production.plan.demand')}</p>{can && <Btn variant="soft" icon={Plus} onClick={() => setDm({ source: 'SO', due: TODAY_ISO, qty: 1, item: items.find((i) => i.kind !== 'rm')?.id })}>{t('production.plan.addDemand')}</Btn>}</div>
      <div className="mt-2"><DataTable rows={demands} exportName="demand.csv" columns={[{ key: 'item', label: t('production.col.item'), get: (d) => nm(d.item)?.name }, { key: 'qty', label: t('production.col.qty'), right: true }, { key: 'due', label: t('production.col.due'), render: (d) => fmtShort(d.due) }, { key: 'source', label: t('production.plan.source') }, { key: 'ref', label: t('production.plan.ref') }, { key: 'x', label: '', hide: true, render: (d) => can && <button type="button" onClick={() => act.removeDemand(d.id)} aria-label={t('production.remove')} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-black/5"><Trash2 size={14} /></button> }]} /></div>
      {result && (
        <div className="mt-6 space-y-5">
          <div>
            <p className="mb-2 text-[13px] font-bold text-ink">{t('production.plan.net')}</p>
            <DataTable exportName="mrp.csv" rows={result.lines} rowKey={(r) => r.item} columns={[{ key: 'item', label: t('production.col.item'), get: (r) => `${nm(r.item)?.sku} · ${nm(r.item)?.name}` }, { key: 'gross', label: t('production.plan.gross'), right: true }, { key: 'onHand', label: t('production.col.onHand'), right: true }, { key: 'onOrder', label: t('production.col.onOrder'), right: true }, { key: 'safety', label: t('production.col.safety'), right: true }, { key: 'net', label: t('production.plan.netReq'), right: true }, { key: 'planned', label: t('production.plan.planned'), right: true }]} />
          </div>
          <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <div>
              <div className="mb-2 flex items-center justify-between"><p className="text-[13px] font-bold text-ink">{t('production.plan.orders')}</p>{can && access.can('production', 'orders', 'create') && <Btn disabled={!result.planned.length} onClick={() => (act.commitPlan(result.planned), setResult(null))}>{t('production.plan.commit')}</Btn>}</div>
              <DataTable exportName="planned-orders.csv" rows={result.planned} rowKey={(r) => `${r.item}${r.type}`} empty={t('production.plan.none')} columns={[{ key: 'type', label: t('production.plan.type'), render: (r) => <Pill tone={r.type === 'MO' ? 'blue' : 'amber'}>{r.type}</Pill> }, { key: 'item', label: t('production.col.item'), get: (r) => nm(r.item)?.name }, { key: 'qty', label: t('production.col.qty'), right: true }, { key: 'start', label: t('production.plan.start'), render: (r) => <span className={r.late ? 'font-semibold text-[#b4532a]' : ''}>{fmtShort(r.start)}</span> }, { key: 'due', label: t('production.col.due'), render: (r) => fmtShort(r.due) }]} />
            </div>
            <Card className="p-5">
              <CardTitle title={t('production.plan.crp')} subtitle={t('production.plan.crpHint')} />
              <div className="mt-3 space-y-3">{moLoad.map((l) => <MeterRow key={l.wc} label={workCenters.find((w) => w.id === l.wc)?.name} value={Math.min(l.util, 150)} max={150} right={`${l.util}%`} color={l.over ? '#b4532a' : undefined} />)}</div>
            </Card>
          </div>
        </div>
      )}
      <RecordModal open={!!dm} onClose={() => setDm(null)} title={t('production.plan.addDemand')} value={dm || {}} onSave={act.saveDemand} fields={[{ key: 'item', label: t('production.col.item'), type: 'select', required: true, span: 2, options: items.filter((i) => i.kind !== 'rm').map((i) => ({ value: i.id, label: `${i.sku} · ${i.name}` })) }, { key: 'qty', label: t('production.col.qty'), type: 'number', required: true, min: 1 }, { key: 'due', label: t('production.col.due'), type: 'date', required: true }, { key: 'source', label: t('production.plan.source'), type: 'select', required: true, options: [{ value: 'SO', label: 'SO' }, { value: 'Forecast', label: 'Forecast' }] }, { key: 'ref', label: t('production.plan.ref') }]} />
    </Screen>
  );
}
