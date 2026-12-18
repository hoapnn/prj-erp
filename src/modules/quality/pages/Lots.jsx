// Lots and their quality status (quarantine / unrestricted / blocked), with the certificate of analysis of released lots.
import { FileCheck2 } from 'lucide-react';
import { useState } from 'react';
import { fmtShort } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { ExportBtn } from '../../../ui/reportKit';
import { DataTable, Screen, Status } from '../../../ui/modkit';
import { Btn, Modal, PageHeader, Pill } from '../../../ui/ui';
import { coaLines } from '../logic';
import { LOT_STATUS, useQa, useQaActions } from '../store';

export default function Lots() {
  const { t } = useI18n();
  const access = useAccess();
  const act = useQaActions();
  const lots = useQa((s) => s.lots);
  const insp = useQa((s) => s.inspections);
  const plans = useQa((s) => s.plans);
  const [coa, setCoa] = useState(null);
  const can = access.can('quality', 'lots', 'edit');
  const inspOf = (lot) => insp.find((i) => i.lot === lot.id && i.result !== 'open');
  const lines = coa ? coaLines(inspOf(coa), plans.find((p) => p.id === inspOf(coa)?.plan)) : [];
  return (
    <Screen>
      <PageHeader eyebrow={t('quality.name')} title={t('quality.lots.title')} subtitle={t('quality.lots.subtitle')} />
      <div className="mt-5">
        <DataTable
          exportName="lots.csv"
          search={(l) => `${l.lot} ${l.name} ${l.vendor}`}
          rows={lots}
          columns={[
            { key: 'lot', label: t('quality.col.lot') }, { key: 'name', label: t('quality.col.item') }, { key: 'qty', label: t('quality.col.qty'), right: true },
            { key: 'source', label: t('quality.col.source'), render: (l) => <Pill>{l.source}</Pill> }, { key: 'vendor', label: t('quality.col.vendor'), get: (l) => l.vendor || '—' },
            { key: 'date', label: t('quality.col.date'), render: (l) => fmtShort(l.date) },
            { key: 'status', label: t('quality.col.status'), get: (l) => l.status, render: (l) => <Status map={LOT_STATUS} value={l.status} /> },
            { key: 'act', label: '', hide: true, render: (l) => (
              <span className="flex justify-end gap-1">
                {l.status === 'unrestricted' && inspOf(l) && <Btn variant="soft" icon={FileCheck2} onClick={(e) => (e.stopPropagation(), setCoa(l))}>COA</Btn>}
                {can && l.status === 'blocked' && <Btn variant="soft" onClick={() => act.setLot(l.id, 'unrestricted')}>{t('quality.lots.release')}</Btn>}
                {can && l.status === 'unrestricted' && <Btn variant="ghost" onClick={() => act.setLot(l.id, 'blocked')}>{t('quality.lots.block')}</Btn>}
              </span>
            ) },
          ]}
        />
      </div>
      <Modal open={!!coa} onClose={() => setCoa(null)} width={680} title={`${t('quality.lots.coa')} · ${coa?.lot || ''}`} subtitle={coa?.name} footer={<ExportBtn filename={`COA-${coa?.lot}.csv`} rows={lines} columns={[{ label: t('quality.plans.char'), key: 'name' }, { label: t('quality.plans.spec'), key: 'spec' }, { label: 'Min', key: 'min' }, { label: 'Max', key: 'max' }, { label: t('quality.lots.mean'), key: 'mean' }, { label: t('quality.lots.verdict'), get: (r) => (r.pass ? 'PASS' : 'FAIL') }]} />}>
        <table className="w-full text-[12.5px]"><thead><tr className="text-left text-[10.5px] uppercase text-ink-4"><th className="py-2">{t('quality.plans.char')}</th><th>{t('quality.plans.spec')}</th><th className="text-right">Min</th><th className="text-right">Max</th><th className="text-right">{t('quality.lots.mean')}</th><th className="text-right">{t('quality.lots.verdict')}</th></tr></thead>
          <tbody>{lines.map((r) => <tr key={r.name} className="border-t border-black/[.05]"><td className="py-2">{r.name} {r.unit && <span className="text-ink-4">({r.unit})</span>}</td><td>{r.spec}</td><td className="text-right tabular-nums">{r.min ?? '—'}</td><td className="text-right tabular-nums">{r.max ?? '—'}</td><td className="text-right tabular-nums">{r.mean ?? '—'}</td><td className="text-right"><Pill tone={r.pass ? 'green' : 'red'}>{r.pass ? 'PASS' : 'FAIL'}</Pill></td></tr>)}</tbody></table>
      </Modal>
    </Screen>
  );
}
