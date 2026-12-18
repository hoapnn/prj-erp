// Cost postings (actual and commitment). A posting that goes over budget is stopped unless the poster gives a reason.
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { fmtMoney, fmtShort } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import { DataTable, Screen, useCreateFlag } from '../../../ui/modkit';
import { Btn, Field, Modal, PageHeader, Pill, inputCls } from '../../../ui/ui';
import { CATEGORIES, useCo, useCoActions } from '../store';

export default function Postings({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const act = useCoActions();
  const centres = useCo((s) => s.centres);
  const postings = useCo((s) => s.postings);
  const [open, setOpen] = useCreateFlag(params);
  const [f, setF] = useState({ centre: centres[0]?.id, category: 'travel', amount: 0, kind: 'actual', text: '', override: '' });
  const [res, setRes] = useState(null);
  const money = (n) => fmtMoney(n, md.business.currency);
  const nm = (id) => centres.find((c) => c.id === id)?.name;
  const live = centres.length && Number(f.amount) > 0 ? act.check(f.centre, f.category, f.amount) : null;
  const submit = () => { const r = act.post(f); setRes(r); if (r.ok) { setOpen(false); setF({ ...f, amount: 0, text: '', override: '' }); } };
  return (
    <Screen>
      <PageHeader eyebrow={t('controlling.name')} title={t('controlling.post.title')} subtitle={t('controlling.post.subtitle')} actions={access.can('controlling', 'postings', 'create') && <Btn icon={Plus} onClick={() => { setRes(null); setOpen(true); }}>{t('controlling.post.new')}</Btn>} />
      <div className="mt-5">
        <DataTable exportName="postings.csv" search={(p) => `${p.ref} ${p.text} ${nm(p.centre)}`} rows={[...postings].sort((a, b) => b.date.localeCompare(a.date) || b.ref.localeCompare(a.ref))} columns={[
          { key: 'ref', label: t('controlling.col.ref') }, { key: 'date', label: t('controlling.col.date'), render: (p) => fmtShort(p.date) }, { key: 'centre', label: t('controlling.col.centre'), get: (p) => nm(p.centre) }, { key: 'category', label: t('controlling.col.category'), get: (p) => t(`controlling.cat.${p.category}`) },
          { key: 'kind', label: t('controlling.col.kind'), render: (p) => <Pill tone={p.kind === 'actual' ? 'blue' : 'amber'}>{t(`controlling.kind.${p.kind}`)}</Pill> }, { key: 'amount', label: t('controlling.col.amount'), right: true, render: (p) => money(p.amount) },
          { key: 'text', label: t('controlling.col.text'), get: (p) => `${p.text || ''}${p.override ? ` ⚠ ${p.override}` : ''}` },
        ]} />
      </div>
      <Modal open={open} onClose={() => setOpen(false)} width={560} title={t('controlling.post.new')} footer={<Btn onClick={submit} disabled={!(Number(f.amount) > 0)}>{t('controlling.post.save')}</Btn>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('controlling.col.centre')}><select className={inputCls} aria-label={t('controlling.col.centre')} value={f.centre} onChange={(e) => setF({ ...f, centre: e.target.value })}>{centres.map((c) => <option key={c.id} value={c.id}>{c.code} {c.name}</option>)}</select></Field>
          <Field label={t('controlling.col.category')}><select className={inputCls} aria-label={t('controlling.col.category')} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATEGORIES.map((k) => <option key={k} value={k}>{t(`controlling.cat.${k}`)}</option>)}</select></Field>
          <Field label={t('controlling.col.kind')}><select className={inputCls} aria-label={t('controlling.col.kind')} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="actual">{t('controlling.kind.actual')}</option><option value="commitment">{t('controlling.kind.commitment')}</option></select></Field>
          <Field label={t('controlling.col.amount')}><input type="number" min={0} className={inputCls} aria-label={t('controlling.col.amount')} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
          <div className="sm:col-span-2"><Field label={t('controlling.col.text')}><input className={inputCls} aria-label={t('controlling.col.text')} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} /></Field></div>
          {live && <p className="text-[13px] sm:col-span-2" data-testid="live"><Pill tone={{ ok: 'green', warn: 'amber', block: 'red' }[live.status]}>{t(`controlling.check.${live.status}`)}</Pill> {t('controlling.bud.after', { use: live.use, avail: money(live.available) })}</p>}
          {live?.status === 'block' && <div className="sm:col-span-2"><Field label={t('controlling.post.override')}><input className={inputCls} aria-label={t('controlling.post.override')} value={f.override} onChange={(e) => setF({ ...f, override: e.target.value })} /></Field></div>}
          {res && !res.ok && <p className="text-[13px] font-semibold text-red-600 sm:col-span-2" role="alert">{t('controlling.post.blocked')}</p>}
        </div>
      </Modal>
    </Screen>
  );
}
