// Inspection plans: what is inspected, to which AQL, and the characteristics with their limits.
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { DataTable, Screen, useCreateFlag } from '../../../ui/modkit';
import { Btn, Field, Modal, PageHeader, inputCls } from '../../../ui/ui';
import { AQLS, aqlPlan } from '../logic';
import { TYPE_LABEL, useQa, useQaActions } from '../store';

function PlanModal({ open, onClose, plan }) {
  const { t } = useI18n();
  const act = useQaActions();
  const [f, setF] = useState(null);
  if (open && !f) setTimeout(() => setF(JSON.parse(JSON.stringify(plan || { name: '', type: 'iqc', item: '', aql: 1, characteristics: [{ id: 'c1', name: '', kind: 'attr' }] }))), 0);
  if (!open && f) setTimeout(() => setF(null), 0);
  if (!f) return null;
  const ch = (i, k, v) => setF((s) => ({ ...s, characteristics: s.characteristics.map((c, j) => (j === i ? { ...c, [k]: v } : c)) }));
  const sample = aqlPlan(1000, Number(f.aql));
  return (
    <Modal open={open} onClose={onClose} width={760} title={plan ? t('quality.plans.edit') : t('quality.plans.new')} footer={<Btn disabled={!f.name.trim() || !f.item.trim()} onClick={() => (act.savePlan({ ...f, aql: Number(f.aql), characteristics: f.characteristics.filter((c) => c.name.trim()).map((c) => ({ ...c, lsl: c.lsl === '' ? '' : Number(c.lsl), usl: c.usl === '' ? '' : Number(c.usl) })) }), onClose())}>{t('rk.save')}</Btn>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label={t('quality.plans.name')}><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label={t('quality.plans.name')} /></Field></div>
        <Field label={t('quality.col.type')}><select className={inputCls} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} aria-label={t('quality.col.type')}>{Object.keys(TYPE_LABEL).map((k) => <option key={k} value={k}>{t(TYPE_LABEL[k])}</option>)}</select></Field>
        <Field label="SKU"><input className={inputCls} value={f.item} onChange={(e) => setF({ ...f, item: e.target.value })} aria-label="SKU" /></Field>
        <Field label="AQL (%)" hint={t('quality.plans.aqlHint', { n: sample.sample, ac: sample.ac })}><select className={inputCls} value={f.aql} onChange={(e) => setF({ ...f, aql: e.target.value })} aria-label="AQL">{Object.keys(AQLS).map((a) => <option key={a} value={a}>{a}</option>)}</select></Field>
      </div>
      <div className="mt-4 space-y-2">
        <p className="grid grid-cols-[1fr_96px_70px_70px_60px_36px] gap-2 px-1 text-[10.5px] font-bold uppercase text-ink-4"><span>{t('quality.plans.char')}</span><span>{t('quality.plans.kind')}</span><span>LSL</span><span>USL</span><span>{t('quality.plans.unit')}</span><span /></p>
        {f.characteristics.map((c, i) => (
          <div key={c.id || i} className="grid grid-cols-[1fr_96px_70px_70px_60px_36px] items-center gap-2">
            <input className={inputCls} value={c.name} onChange={(e) => ch(i, 'name', e.target.value)} aria-label={t('quality.plans.char')} />
            <select className={inputCls} value={c.kind} onChange={(e) => ch(i, 'kind', e.target.value)} aria-label={t('quality.plans.kind')}><option value="attr">{t('quality.plans.attr')}</option><option value="var">{t('quality.plans.var')}</option></select>
            <input type="number" step="any" disabled={c.kind !== 'var'} className={inputCls} value={c.lsl ?? ''} onChange={(e) => ch(i, 'lsl', e.target.value)} aria-label="LSL" />
            <input type="number" step="any" disabled={c.kind !== 'var'} className={inputCls} value={c.usl ?? ''} onChange={(e) => ch(i, 'usl', e.target.value)} aria-label="USL" />
            <input className={inputCls} value={c.unit || ''} onChange={(e) => ch(i, 'unit', e.target.value)} aria-label={t('quality.plans.unit')} />
            <button type="button" onClick={() => setF((s) => ({ ...s, characteristics: s.characteristics.filter((_, j) => j !== i) }))} aria-label={t('quality.remove')} className="grid h-9 w-9 place-items-center rounded-full text-ink-3 hover:bg-black/5"><Trash2 size={14} /></button>
          </div>
        ))}
        <Btn variant="soft" icon={Plus} onClick={() => setF((s) => ({ ...s, characteristics: [...s.characteristics, { id: `c${Date.now()}`, name: '', kind: 'attr' }] }))}>{t('quality.plans.addChar')}</Btn>
      </div>
    </Modal>
  );
}

export default function Plans({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const plans = useQa((s) => s.plans);
  const [edit, setEdit] = useState(null);
  const [create, setCreate] = useCreateFlag(params);
  const can = access.can('quality', 'plans', 'edit');
  return (
    <Screen>
      <PageHeader eyebrow={t('quality.name')} title={t('quality.plans.title')} subtitle={t('quality.plans.subtitle')} actions={can && <Btn icon={Plus} onClick={() => setCreate(true)}>{t('quality.plans.new')}</Btn>} />
      <div className="mt-5">
        <DataTable exportName="inspection-plans.csv" rows={plans} onRow={can ? (p) => setEdit(p) : undefined} columns={[{ key: 'name', label: t('quality.plans.name') }, { key: 'type', label: t('quality.col.type'), get: (p) => t(TYPE_LABEL[p.type]) }, { key: 'item', label: 'SKU' }, { key: 'aql', label: 'AQL', right: true }, { key: 'chars', label: t('quality.plans.char'), get: (p) => p.characteristics.map((c) => c.name).join(', ') }]} />
      </div>
      <PlanModal open={create || !!edit} onClose={() => (setCreate(false), setEdit(null))} plan={edit} />
    </Screen>
  );
}
