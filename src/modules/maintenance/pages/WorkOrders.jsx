// Work orders (preventive and corrective): list, and the order's flow from report to close.
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useMasterData, useStore } from '../../../platform/store';
import { DataTable, RecordModal, Screen, Status, useCreateFlag } from '../../../ui/modkit';
import { Btn, Field, Modal, PageHeader, Pill, inputCls } from '../../../ui/ui';
import { hoursBetween, orderCost } from '../logic';
import { CAUSES, OPEN, PRIORITY, WO_STATUS, useMt, useMtActions } from '../store';

function OrderModal({ id, onClose }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const { state } = useStore();
  const act = useMtActions();
  const w = useMt((s) => s.workOrders.find((x) => x.id === id));
  const eq = useMt((s) => s.equipment.find((x) => x.id === w?.asset));
  const parts = useMt((s) => s.parts);
  const rate = useMt((s) => s.settings.rate);
  const [f, setF] = useState({ downMin: 0, laborHours: 1, cause: 'wear', notes: '', used: [] });
  const [tech, setTech] = useState('');
  if (!w) return null;
  const can = access.can('maintenance', 'workorders', 'edit');
  const people = state.erp.users;
  const used = f.used.filter((u) => u.partId);
  const money = (n) => fmtMoney(n, md.business.currency);
  return (
    <Modal open onClose={onClose} width={680} title={`${w.number} · ${w.title}`} subtitle={`${eq?.code} · ${eq?.name}`}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          {can && ['open', 'assigned'].includes(w.status) && <Btn variant="soft" onClick={() => act.assign(w.id, tech || access.me.id)}>{t('maintenance.wo.assignTo')}</Btn>}
          {can && ['open', 'assigned'].includes(w.status) && <Btn onClick={() => act.start(w.id)}>{t('maintenance.wo.start')}</Btn>}
          {can && w.status === 'in_progress' && <Btn onClick={() => (act.complete(w.id, { ...f, parts: used }), onClose())}>{t('maintenance.wo.complete')}</Btn>}
          {access.can('maintenance', 'workorders', 'approve') && w.status === 'done' && <Btn onClick={() => (act.close(w.id), onClose())}>{t('maintenance.wo.close')}</Btn>}
          {can && OPEN.includes(w.status) && <Btn variant="ghost" onClick={() => (act.cancel(w.id), onClose())}>{t('maintenance.wo.cancel')}</Btn>}
        </div>
      }>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2"><Status map={WO_STATUS} value={w.status} /><Status map={PRIORITY} value={w.priority} /><Pill tone={w.type === 'pm' ? 'blue' : 'amber'}>{w.type.toUpperCase()}</Pill><Pill>{t(`maintenance.src.${w.source}`)}</Pill></div>
        <p className="text-[12.5px] text-ink-3">{t('maintenance.wo.reported', { at: w.reportedAt.replace('T', ' ') })}{w.tech ? ` · ${personById(w.tech)?.name}` : ''}</p>
        {['open', 'assigned'].includes(w.status) && can && (
          <Field label={t('maintenance.wo.tech')}><select className={inputCls} value={tech} onChange={(e) => setTech(e.target.value)} aria-label={t('maintenance.wo.tech')}><option value="">{personById(access.me.id)?.name}</option>{(people || []).filter((u) => u.id !== access.me.id && u.status === 'active').slice(0, 40).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
        )}
        {w.status === 'in_progress' && can && (
          <div className="grid gap-3 rounded-xl bg-soft p-3 sm:grid-cols-2">
            <Field label={t('maintenance.wo.downMin')}><input type="number" min={0} className={inputCls} value={f.downMin} onChange={(e) => setF({ ...f, downMin: e.target.value })} aria-label={t('maintenance.wo.downMin')} /></Field>
            <Field label={t('maintenance.wo.labor')}><input type="number" min={0} step="0.25" className={inputCls} value={f.laborHours} onChange={(e) => setF({ ...f, laborHours: e.target.value })} aria-label={t('maintenance.wo.labor')} /></Field>
            <Field label={t('maintenance.wo.cause')}><select className={inputCls} value={f.cause} onChange={(e) => setF({ ...f, cause: e.target.value })} aria-label={t('maintenance.wo.cause')}>{CAUSES.map((c) => <option key={c} value={c}>{t(`maintenance.cause.${c}`)}</option>)}</select></Field>
            <Field label={t('maintenance.wo.notes')}><input className={inputCls} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} aria-label={t('maintenance.wo.notes')} /></Field>
            <div className="sm:col-span-2 space-y-2">
              <p className="text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('maintenance.wo.parts')}</p>
              {f.used.map((u, i) => (
                <div key={i} className="grid grid-cols-[1fr_80px_36px] gap-2">
                  <select className={inputCls} value={u.partId} onChange={(e) => setF({ ...f, used: f.used.map((x, j) => (j === i ? { ...x, partId: e.target.value } : x)) })} aria-label={t('maintenance.wo.part')}><option value="">—</option>{parts.map((p) => <option key={p.id} value={p.id}>{p.sku} · {p.name} ({p.stock - p.reserved})</option>)}</select>
                  <input type="number" min={1} className={inputCls} value={u.qty} onChange={(e) => setF({ ...f, used: f.used.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)) })} aria-label={t('maintenance.wo.qty')} />
                  <button type="button" onClick={() => setF({ ...f, used: f.used.filter((_, j) => j !== i) })} aria-label={t('maintenance.remove')} className="grid h-9 w-9 place-items-center rounded-full text-ink-3 hover:bg-black/5"><Trash2 size={14} /></button>
                </div>
              ))}
              <Btn variant="soft" icon={Plus} onClick={() => setF({ ...f, used: [...f.used, { partId: '', qty: 1 }] })}>{t('maintenance.wo.addPart')}</Btn>
            </div>
          </div>
        )}
        {['done', 'closed'].includes(w.status) && (
          <p className="text-[12.5px] text-ink-3">{t('maintenance.wo.result', { down: w.downMin, hours: w.laborHours, cost: money(orderCost(w, rate)), repair: w.doneAt ? Math.round(hoursBetween(w.reportedAt, w.doneAt) * 10) / 10 : 0 })}{w.cause ? ` · ${t(`maintenance.cause.${w.cause}`)}` : ''}</p>
        )}
      </div>
    </Modal>
  );
}

export default function WorkOrders({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useMtActions();
  const wos = useMt((s) => s.workOrders);
  const equipment = useMt((s) => s.equipment);
  const [sel, setSel] = useState(params?.wo || null);
  const [create, setCreate] = useCreateFlag(params);
  const nm = (id) => equipment.find((e) => e.id === id)?.name;
  return (
    <Screen>
      <PageHeader eyebrow={t('maintenance.name')} title={t('maintenance.wo.title')} subtitle={t('maintenance.wo.subtitle')} actions={access.can('maintenance', 'workorders', 'create') && <Btn icon={Plus} onClick={() => setCreate(true)}>{t('maintenance.wo.new')}</Btn>} />
      <div className="mt-5">
        <DataTable exportName="work-orders.csv" search={(w) => `${w.number} ${w.title} ${nm(w.asset)}`} rows={[...wos].sort((a, b) => (OPEN.includes(b.status) ? 1 : 0) - (OPEN.includes(a.status) ? 1 : 0) || b.reportedAt.localeCompare(a.reportedAt))} onRow={(w) => setSel(w.id)} columns={[{ key: 'number', label: t('maintenance.col.number') }, { key: 'asset', label: t('maintenance.col.asset'), get: (w) => nm(w.asset) }, { key: 'title', label: t('maintenance.col.title') }, { key: 'type', label: t('maintenance.col.type'), render: (w) => <Pill tone={w.type === 'pm' ? 'blue' : 'amber'}>{w.type.toUpperCase()}</Pill> }, { key: 'source', label: t('maintenance.col.source'), get: (w) => t(`maintenance.src.${w.source}`) }, { key: 'priority', label: t('maintenance.col.priority'), get: (w) => w.priority, render: (w) => <Status map={PRIORITY} value={w.priority} /> }, { key: 'reportedAt', label: t('maintenance.col.reported'), get: (w) => w.reportedAt.replace('T', ' ') }, { key: 'status', label: t('maintenance.col.status'), get: (w) => w.status, render: (w) => <Status map={WO_STATUS} value={w.status} /> }]} />
      </div>
      <RecordModal open={create} onClose={() => setCreate(false)} title={t('maintenance.wo.new')} value={{ type: 'cm', priority: 'medium', asset: equipment[0]?.id }} onSave={(f) => setSel(act.saveOrder({ ...f, source: 'manual' }).id)} fields={[{ key: 'asset', label: t('maintenance.col.asset'), type: 'select', required: true, options: equipment.map((e) => ({ value: e.id, label: `${e.code} · ${e.name}` })) }, { key: 'title', label: t('maintenance.col.title'), required: true, span: 2 }, { key: 'type', label: t('maintenance.col.type'), type: 'select', required: true, options: [{ value: 'cm', label: 'CM' }, { value: 'pm', label: 'PM' }] }, { key: 'priority', label: t('maintenance.col.priority'), type: 'select', required: true, options: ['high', 'medium', 'low'].map((p) => ({ value: p, label: t(`maintenance.priority.${p}`) })) }]} />
      {sel && <OrderModal id={sel} onClose={() => setSel(null)} />}
    </Screen>
  );
}
