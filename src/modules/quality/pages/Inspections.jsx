// Inspections: pending and finished, and the form that records a sample's result.
import { useState } from 'react';
import { fmtShort } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useUi } from '../../../platform/store';
import { DataTable, Screen, Status } from '../../../ui/modkit';
import { Btn, Field, Modal, PageHeader, inputCls } from '../../../ui/ui';
import { outOfSpec } from '../logic';
import { INSP_STATUS, TYPE_LABEL, useQa, useQaActions } from '../store';

function InspectModal({ id, onClose }) {
  const { t } = useI18n();
  const { toast } = useUi();
  const act = useQaActions();
  const i = useQa((s) => s.inspections.find((x) => x.id === id));
  const lot = useQa((s) => s.lots.find((x) => x.id === i?.lot));
  const plan = useQa((s) => s.plans.find((x) => x.id === i?.plan));
  const [defects, setDefects] = useState('0');
  const [text, setText] = useState({});
  if (!i) return null;
  const parse = (v) => String(v || '').split(/[,;\s]+/).filter(Boolean).map(Number).filter((n) => !Number.isNaN(n));
  const vars = (plan?.characteristics || []).filter((c) => c.kind === 'var');
  const readings = Object.fromEntries(vars.map((c) => [c.id, parse(text[c.id])]));
  const outs = vars.reduce((s, c) => s + outOfSpec(readings[c.id], c.lsl, c.usl), 0);
  const total = (Number(defects) || 0) + outs;
  const open = i.result === 'open';
  return (
    <Modal open onClose={onClose} width={640} title={`${i.number} · ${lot?.name || ''}`} subtitle={`${t(TYPE_LABEL[plan?.type || 'iqc'])} · ${t('quality.col.lot')} ${lot?.lot} · ${t('quality.insp.plan', { sample: i.sample, lot: i.lotSize, ac: i.ac, re: i.re })}`}
      footer={open ? <Btn onClick={() => { const r = act.finishInspection(i.id, { defects, readings }); toast(r.result === 'accepted' ? t('quality.insp.okToast') : t('quality.insp.ngToast')); onClose(); }}>{t('quality.insp.finish')}</Btn> : null}>
      <div className="grid gap-3">
        <Status map={INSP_STATUS} value={i.result} />
        {open ? (
          <>
            <Field label={t('quality.insp.defects')} hint={t('quality.insp.defectsHint')}><input type="number" min={0} className={inputCls} value={defects} onChange={(e) => setDefects(e.target.value)} aria-label={t('quality.insp.defects')} /></Field>
            {vars.map((c) => (
              <Field key={c.id} label={`${c.name} (${c.lsl === '' || c.lsl == null ? '−∞' : c.lsl} … ${c.usl === '' || c.usl == null ? '+∞' : c.usl} ${c.unit || ''})`} hint={t('quality.insp.readingsHint')}>
                <input className={inputCls} value={text[c.id] || ''} onChange={(e) => setText({ ...text, [c.id]: e.target.value })} aria-label={c.name} />
              </Field>
            ))}
            <p className={`rounded-xl px-3 py-2 text-[12.5px] font-semibold ${total <= i.ac ? 'bg-[#eaf6ee] text-[#1b6744]' : 'bg-[#fbf1ea] text-[#8a3f1a]'}`}>{t('quality.insp.preview', { n: total, ac: i.ac, verdict: total <= i.ac ? t('quality.insp.accepted') : t('quality.insp.rejected') })}</p>
          </>
        ) : (
          <p className="text-[13px] text-ink-3">{t('quality.insp.done', { n: i.defects, date: fmtShort(i.date) })}</p>
        )}
      </div>
    </Modal>
  );
}

export default function Inspections({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const insp = useQa((s) => s.inspections);
  const lots = useQa((s) => s.lots);
  const plans = useQa((s) => s.plans);
  const [sel, setSel] = useState(params?.inspection || null);
  const lotOf = (id) => lots.find((l) => l.id === id);
  const typeOf = (i) => plans.find((p) => p.id === i.plan)?.type || 'iqc';
  return (
    <Screen>
      <PageHeader eyebrow={t('quality.name')} title={t('quality.insp.title')} subtitle={t('quality.insp.subtitle')} />
      <div className="mt-5">
        <DataTable
          exportName="inspections.csv"
          search={(i) => `${i.number} ${lotOf(i.lot)?.name} ${lotOf(i.lot)?.lot} ${lotOf(i.lot)?.vendor}`}
          rows={[...insp].sort((a, b) => (a.result === 'open' ? -1 : 1) - (b.result === 'open' ? -1 : 1) || b.date.localeCompare(a.date))}
          onRow={(i) => setSel(i.id)}
          columns={[
            { key: 'number', label: t('quality.col.number') },
            { key: 'type', label: t('quality.col.type'), get: (i) => t(TYPE_LABEL[typeOf(i)]) },
            { key: 'item', label: t('quality.col.item'), get: (i) => lotOf(i.lot)?.name },
            { key: 'lot', label: t('quality.col.lot'), get: (i) => lotOf(i.lot)?.lot },
            { key: 'vendor', label: t('quality.col.vendor'), get: (i) => lotOf(i.lot)?.vendor || '—' },
            { key: 'sample', label: t('quality.col.sample'), right: true, get: (i) => `${i.sample} / ${i.lotSize}` },
            { key: 'date', label: t('quality.col.date'), render: (i) => fmtShort(i.date) },
            { key: 'status', label: t('quality.col.status'), get: (i) => i.result, render: (i) => <Status map={INSP_STATUS} value={i.result} /> },
          ]}
        />
      </div>
      {sel && (access.can('quality', 'inspections', 'edit') || insp.find((i) => i.id === sel)?.result !== 'open') && <InspectModal id={sel} onClose={() => setSel(null)} />}
    </Screen>
  );
}
