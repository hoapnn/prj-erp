// Non-conformances (NCR) and corrective / preventive actions (CAPA) with 5-why analysis.
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { TODAY_ISO, fmtShort } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess } from '../../../platform/store';
import { DataTable, RecordModal, Screen, Status, Tabs, useCreateFlag } from '../../../ui/modkit';
import { Btn, Field, Modal, PageHeader, Pill, inputCls } from '../../../ui/ui';
import { CAPA_STATUS, NCR_STATUS, useQa, useQaActions } from '../store';

function CapaModal({ id, ncrId, onClose }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useQaActions();
  const capa = useQa((s) => s.capas.find((x) => x.id === id));
  const ncr = useQa((s) => s.ncrs.find((x) => x.id === (capa?.ncr || ncrId)));
  const [f, setF] = useState(null);
  const [newAction, setNewAction] = useState('');
  const can = access.can('quality', 'ncr', 'edit');
  if (!f) { setTimeout(() => setF(capa ? { ...capa } : { ncr: ncrId, title: ncr?.defect || '', whys: ['', '', ''], rootCause: '', actions: [] }), 0); return null; }
  const live = capa ? { ...f, actions: capa.actions, status: capa.status } : f;
  const closed = capa?.status === 'closed';
  const save = () => { const r = act.saveCapa({ ...f, id: capa?.id, whys: f.whys.filter(Boolean), status: capa?.status === 'closed' ? 'closed' : f.rootCause ? 'in_progress' : 'open' }); if (!capa) setF({ ...r }); };
  const addAction = () => { if (!newAction.trim()) return; const base = capa || act.saveCapa({ ...f, whys: f.whys.filter(Boolean), status: 'in_progress' }); const actions = [...(base.actions || []), { id: `a${Date.now()}`, text: newAction.trim(), owner: access.me.id, due: TODAY_ISO, done: false }]; act.saveCapa({ ...base, actions }); setNewAction(''); if (!capa) setF({ ...base, actions }); };
  return (
    <Modal open onClose={onClose} width={720} title={capa ? `${capa.number} · ${capa.title}` : t('quality.capa.new')} subtitle={ncr ? `${ncr.number} · ${ncr.name}` : ''} footer={can && !closed && <div className="flex gap-2"><Btn variant="soft" onClick={save}>{t('rk.save')}</Btn>{capa && <><Btn disabled={!capa.actions.length || !capa.actions.every((a) => a.done)} onClick={() => (act.closeCapa(capa.id, true), onClose())}>{t('quality.capa.closeOk')}</Btn><Btn variant="ghost" disabled={!capa.actions.length || !capa.actions.every((a) => a.done)} onClick={() => (act.closeCapa(capa.id, false), onClose())}>{t('quality.capa.closeNo')}</Btn></>}</div>}>
      <div className="grid gap-3">
        <Field label={t('quality.capa.title')}><input className={inputCls} value={f.title} disabled={closed} onChange={(e) => setF({ ...f, title: e.target.value })} aria-label={t('quality.capa.title')} /></Field>
        <div>
          <p className="mb-1.5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('quality.capa.whys')}</p>
          {f.whys.map((w, i) => <input key={i} className={`${inputCls} mb-2`} value={w} disabled={closed} placeholder={`${t('quality.capa.why')} ${i + 1}`} onChange={(e) => setF({ ...f, whys: f.whys.map((x, j) => (j === i ? e.target.value : x)) })} aria-label={`${t('quality.capa.why')} ${i + 1}`} />)}
          {!closed && f.whys.length < 5 && <Btn variant="soft" icon={Plus} onClick={() => setF({ ...f, whys: [...f.whys, ''] })}>{t('quality.capa.addWhy')}</Btn>}
        </div>
        <Field label={t('quality.capa.root')}><input className={inputCls} value={f.rootCause} disabled={closed} onChange={(e) => setF({ ...f, rootCause: e.target.value })} aria-label={t('quality.capa.root')} /></Field>
        <div>
          <p className="mb-1.5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('quality.capa.actions')}</p>
          {(live.actions || []).map((a) => (
            <label key={a.id} className="flex items-center gap-2 border-t border-black/[.05] py-2 text-[13px]">
              <input type="checkbox" checked={a.done} disabled={closed || !can} onChange={() => act.toggleAction(capa.id, a.id)} aria-label={a.text} />
              <span className={a.done ? 'text-ink-4 line-through' : 'text-ink'}>{a.text}</span>
              <span className="ml-auto text-[11.5px] text-ink-4">{personById(a.owner)?.name} · {fmtShort(a.due)}</span>
            </label>
          ))}
          {!closed && can && <div className="mt-2 flex gap-2"><input className={inputCls} value={newAction} onChange={(e) => setNewAction(e.target.value)} placeholder={t('quality.capa.actionText')} aria-label={t('quality.capa.actionText')} /><Btn variant="soft" onClick={addAction}>{t('quality.capa.addAction')}</Btn></div>}
        </div>
        {closed && <Pill tone={capa.effective ? 'green' : 'red'}>{capa.effective ? t('quality.capa.effective') : t('quality.capa.notEffective')}</Pill>}
      </div>
    </Modal>
  );
}

export default function Ncr({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useQaActions();
  const ncrs = useQa((s) => s.ncrs);
  const capas = useQa((s) => s.capas);
  const [tab, setTab] = useState('ncr');
  const [edit, setEdit] = useState(null);
  const [capa, setCapa] = useState(null);
  const [create, setCreate] = useCreateFlag(params);
  const can = access.can('quality', 'ncr', 'edit');
  const sev = { minor: ['quality.sev.minor', 'amber'], major: ['quality.sev.major', 'red'], critical: ['quality.sev.critical', 'red'] };
  const disp = ['return', 'rework', 'scrap', 'use'].map((v) => ({ value: v, label: t(`quality.disp.${v}`) }));
  const ncrFields = [{ key: 'item', label: t('quality.col.item'), required: true }, { key: 'lot', label: t('quality.col.lot') }, { key: 'vendor', label: t('quality.col.vendor') }, { key: 'qty', label: t('quality.col.qty'), type: 'number' }, { key: 'defect', label: t('quality.ncr.defect'), type: 'textarea', required: true }, { key: 'severity', label: t('quality.ncr.severity'), type: 'select', required: true, options: Object.keys(sev).map((v) => ({ value: v, label: t(sev[v][0]) })) }, { key: 'disposition', label: t('quality.ncr.disposition'), type: 'select', required: true, options: disp }, { key: 'status', label: t('quality.col.status'), type: 'select', required: true, options: Object.keys(NCR_STATUS).map((v) => ({ value: v, label: t(NCR_STATUS[v][0]) })) }];
  return (
    <Screen>
      <PageHeader eyebrow={t('quality.name')} title={t('quality.ncr.title')} subtitle={t('quality.ncr.subtitle')} actions={can && <Btn icon={Plus} onClick={() => setCreate(true)}>{t('quality.ncr.new')}</Btn>} />
      <div className="mt-4"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'ncr', label: `NCR (${ncrs.length})` }, { value: 'capa', label: `CAPA (${capas.length})` }]} /></div>
      <div className="mt-4">
        {tab === 'ncr' ? (
          <DataTable exportName="ncr.csv" rows={ncrs} onRow={can ? (n) => setEdit(n) : undefined} columns={[{ key: 'number', label: t('quality.col.number') }, { key: 'name', label: t('quality.col.item'), get: (n) => n.name || n.item }, { key: 'lot', label: t('quality.col.lot') }, { key: 'defect', label: t('quality.ncr.defect') }, { key: 'severity', label: t('quality.ncr.severity'), render: (n) => <Status map={sev} value={n.severity} /> }, { key: 'disposition', label: t('quality.ncr.disposition'), get: (n) => t(`quality.disp.${n.disposition}`) }, { key: 'status', label: t('quality.col.status'), get: (n) => n.status, render: (n) => <Status map={NCR_STATUS} value={n.status} /> }, { key: 'capa', label: '', hide: true, render: (n) => (can && !n.capa && n.status !== 'closed' ? <Btn variant="soft" onClick={(e) => (e.stopPropagation(), setCapa({ ncr: n.id }))}>{t('quality.capa.new')}</Btn> : null) }]} />
        ) : (
          <DataTable exportName="capa.csv" rows={capas} onRow={(c) => setCapa({ id: c.id })} columns={[{ key: 'number', label: t('quality.col.number') }, { key: 'title', label: t('quality.capa.title') }, { key: 'root', label: t('quality.capa.root'), get: (c) => c.rootCause || '—' }, { key: 'actions', label: t('quality.capa.actions'), right: true, get: (c) => `${c.actions.filter((a) => a.done).length}/${c.actions.length}` }, { key: 'status', label: t('quality.col.status'), get: (c) => c.status, render: (c) => <Status map={CAPA_STATUS} value={c.status} /> }]} />
        )}
      </div>
      <RecordModal open={create || !!edit} onClose={() => (setCreate(false), setEdit(null))} title={edit ? edit.number : t('quality.ncr.new')} value={edit || { severity: 'minor', disposition: 'rework', status: 'open', owner: access.me.id }} fields={ncrFields} onSave={act.saveNcr} />
      {capa && <CapaModal id={capa.id} ncrId={capa.ncr} onClose={() => setCapa(null)} />}
    </Screen>
  );
}
