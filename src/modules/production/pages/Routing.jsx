// Work centres and routings (operation sequence, set-up and run time), with the capacity load of open orders.
import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import { DataTable, RecordModal, Screen, Tabs, useCreateFlag } from '../../../ui/modkit';
import { MeterRow } from '../../../ui/charts';
import { Btn, Card, CardTitle, Field, Modal, PageHeader, inputCls } from '../../../ui/ui';
import { capacityLoad } from '../logic';
import { useProd, useProdActions } from '../store';

function RoutingModal({ open, onClose, routing }) {
  const { t } = useI18n();
  const items = useProd((s) => s.items);
  const wcs = useProd((s) => s.workCenters);
  const act = useProdActions();
  const [f, setF] = useState(null);
  if (open && !f) setTimeout(() => setF(JSON.parse(JSON.stringify(routing || { item: items.find((i) => i.kind !== 'rm')?.id, ops: [] }))), 0);
  if (!open && f) setTimeout(() => setF(null), 0);
  if (!f) return null;
  const op = (i, k, v) => setF((s) => ({ ...s, ops: s.ops.map((o, j) => (j === i ? { ...o, [k]: v } : o)) }));
  const save = () => (act.saveRouting({ ...f, ops: f.ops.map((o, i) => ({ ...o, seq: Number(o.seq) || (i + 1) * 10, setup: Number(o.setup) || 0, run: Number(o.run) || 0 })).sort((a, b) => a.seq - b.seq) }), onClose());
  return (
    <Modal open={open} onClose={onClose} width={760} title={t('production.routing.edit')} footer={<Btn disabled={!f.ops.length} onClick={save}>{t('rk.save')}</Btn>}>
      <Field label={t('production.col.item')}>
        <select className={inputCls} value={f.item} onChange={(e) => setF({ ...f, item: e.target.value })} aria-label={t('production.col.item')}>
          {items.filter((i) => i.kind !== 'rm').map((i) => <option key={i.id} value={i.id}>{i.sku} · {i.name}</option>)}
        </select>
      </Field>
      <div className="mt-3 space-y-2">
        <p className="grid grid-cols-[60px_1fr_1fr_70px_70px_36px] gap-2 px-1 text-[10.5px] font-bold uppercase text-ink-4"><span>{t('production.routing.seq')}</span><span>{t('production.routing.op')}</span><span>{t('production.routing.wc')}</span><span>{t('production.routing.setup')}</span><span>{t('production.routing.run')}</span><span /></p>
        {f.ops.map((o, i) => (
          <div key={i} className="grid grid-cols-[60px_1fr_1fr_70px_70px_36px] items-center gap-2">
            <input type="number" className={inputCls} value={o.seq} onChange={(e) => op(i, 'seq', e.target.value)} aria-label={t('production.routing.seq')} />
            <input className={inputCls} value={o.name} onChange={(e) => op(i, 'name', e.target.value)} aria-label={t('production.routing.op')} />
            <select className={inputCls} value={o.wc} onChange={(e) => op(i, 'wc', e.target.value)} aria-label={t('production.routing.wc')}>{wcs.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
            <input type="number" min={0} className={inputCls} value={o.setup} onChange={(e) => op(i, 'setup', e.target.value)} aria-label={t('production.routing.setup')} />
            <input type="number" min={0} step="any" className={inputCls} value={o.run} onChange={(e) => op(i, 'run', e.target.value)} aria-label={t('production.routing.run')} />
            <button type="button" onClick={() => setF((s) => ({ ...s, ops: s.ops.filter((_, j) => j !== i) }))} aria-label={t('production.remove')} className="grid h-9 w-9 place-items-center rounded-full text-ink-3 hover:bg-black/5"><Trash2 size={14} /></button>
          </div>
        ))}
        <Btn variant="soft" icon={Plus} onClick={() => setF((s) => ({ ...s, ops: [...s.ops, { seq: (s.ops.length + 1) * 10, wc: wcs[0]?.id, name: '', setup: 0, run: 1 }] }))}>{t('production.routing.addOp')}</Btn>
      </div>
    </Modal>
  );
}

export default function Routing({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const act = useProdActions();
  const items = useProd((s) => s.items);
  const wcs = useProd((s) => s.workCenters);
  const routings = useProd((s) => s.routings);
  const orders = useProd((s) => s.orders);
  const [tab, setTab] = useState('wc');
  const [wc, setWc] = useState(null);
  const [rt, setRt] = useState(null);
  const [create, setCreate] = useCreateFlag(params);
  const can = access.can('production', 'routing', 'edit');
  const money = (n) => fmtMoney(n, md.business.currency);
  const load = useMemo(() => capacityLoad({ routings, workCenters: wcs, orders: orders.filter((o) => ['planned', 'released', 'in_progress'].includes(o.status)), days: 7 }), [routings, wcs, orders]);
  const nm = (id) => items.find((i) => i.id === id);
  return (
    <Screen>
      <PageHeader eyebrow={t('production.name')} title={t('production.routing.title')} subtitle={t('production.routing.subtitle')} actions={can && <Btn icon={Plus} onClick={() => (tab === 'wc' ? setCreate(true) : setRt({}))}>{tab === 'wc' ? t('production.routing.newWc') : t('production.routing.new')}</Btn>} />
      <div className="mt-4"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'wc', label: t('production.tab.wc') }, { value: 'routing', label: t('production.tab.routing') }]} /></div>
      <div className="mt-4 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        {tab === 'wc' ? (
          <DataTable exportName="work-centres.csv" rows={wcs} onRow={can ? (r) => setWc(r) : undefined} columns={[{ key: 'name', label: t('production.routing.wc') }, { key: 'minPerDay', label: t('production.routing.minPerDay'), right: true }, { key: 'rate', label: t('production.routing.rate'), right: true, render: (r) => money(r.rate) }]} />
        ) : (
          <DataTable exportName="routings.csv" rows={routings} onRow={can ? (r) => setRt(r) : undefined} columns={[{ key: 'item', label: t('production.col.item'), get: (r) => `${nm(r.item)?.sku} · ${nm(r.item)?.name}` }, { key: 'ops', label: t('production.routing.ops'), get: (r) => r.ops.map((o) => `${o.seq} ${o.name}`).join(' → ') }, { key: 'mins', label: t('production.routing.stdMin'), right: true, get: (r) => r.ops.reduce((s, o) => s + o.setup + o.run, 0) }]} />
        )}
        <Card className="p-5">
          <CardTitle title={t('production.dash.capacity')} subtitle={t('production.dash.capacityHint')} />
          <div className="mt-3 space-y-3">{load.map((l) => <MeterRow key={l.wc} label={wcs.find((w) => w.id === l.wc)?.name} value={Math.min(l.util, 150)} max={150} right={`${l.load} / ${l.capacity} min`} color={l.over ? '#b4532a' : undefined} />)}</div>
        </Card>
      </div>
      <RecordModal open={create || !!wc} onClose={() => (setCreate(false), setWc(null))} title={t('production.routing.newWc')} value={wc || { minPerDay: 480, rate: 0 }} onSave={act.saveWorkCenter} fields={[{ key: 'name', label: t('production.routing.wc'), required: true, span: 2 }, { key: 'minPerDay', label: t('production.routing.minPerDay'), type: 'number' }, { key: 'rate', label: t('production.routing.rate'), type: 'number' }]} />
      <RoutingModal open={!!rt} onClose={() => setRt(null)} routing={rt?.id ? rt : null} />
    </Screen>
  );
}
