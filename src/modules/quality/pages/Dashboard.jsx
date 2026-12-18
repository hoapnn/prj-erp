// Quality overview: lots waiting for inspection, open inspections, NCRs and CAPAs, first-pass yield, blocked vendors.
import { ClipboardCheck, FlaskConical, Lock, ShieldAlert, ThumbsUp } from 'lucide-react';
import { fmtShort } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import Kpi from '../../../ui/Kpi';
import { DataTable, Screen, Status } from '../../../ui/modkit';
import { PageHeader } from '../../../ui/ui';
import { INSP_STATUS, TYPE_LABEL, useQa } from '../store';

export default function Dashboard({ onNavigate }) {
  const { t } = useI18n();
  const insp = useQa((s) => s.inspections);
  const lots = useQa((s) => s.lots);
  const ncrs = useQa((s) => s.ncrs);
  const capas = useQa((s) => s.capas);
  const plans = useQa((s) => s.plans);
  const blocks = useQa((s) => s.vendorBlocks);
  const done = insp.filter((i) => i.result !== 'open');
  const fpy = done.length ? Math.round((done.filter((i) => i.result === 'accepted').length / done.length) * 100) : null;
  const open = insp.filter((i) => i.result === 'open');
  const lotOf = (id) => lots.find((l) => l.id === id);
  return (
    <Screen>
      <PageHeader eyebrow={t('quality.name')} title={t('quality.dash.title')} subtitle={t('quality.dash.subtitle')} />
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi icon={Lock} label={t('quality.dash.quarantine')} value={lots.filter((l) => l.status === 'quarantine').length} />
        <Kpi icon={ClipboardCheck} label={t('quality.dash.openInsp')} value={open.length} />
        <Kpi icon={ShieldAlert} label={t('quality.dash.openNcr')} value={ncrs.filter((n) => n.status !== 'closed').length} down={ncrs.some((n) => n.status === 'open')} />
        <Kpi icon={FlaskConical} label={t('quality.dash.openCapa')} value={capas.filter((c) => c.status !== 'closed').length} />
        <Kpi icon={ThumbsUp} label={t('quality.dash.fpy')} value={fpy === null ? '—' : `${fpy}%`} unit={blocks.length ? t('quality.dash.blocked', { n: blocks.length }) : ''} />
      </div>
      <p className="mb-2 mt-6 text-[13px] font-bold text-ink">{t('quality.dash.waiting')}</p>
      <DataTable
        rows={open}
        empty={t('quality.dash.noneWaiting')}
        onRow={() => onNavigate('quality-inspections')}
        columns={[
          { key: 'number', label: t('quality.col.number') },
          { key: 'type', label: t('quality.col.type'), get: (i) => t(TYPE_LABEL[plans.find((p) => p.id === i.plan)?.type || 'iqc']) },
          { key: 'item', label: t('quality.col.item'), get: (i) => lotOf(i.lot)?.name },
          { key: 'lot', label: t('quality.col.lot'), get: (i) => lotOf(i.lot)?.lot },
          { key: 'sample', label: t('quality.col.sample'), right: true, get: (i) => `${i.sample} / ${i.lotSize}` },
          { key: 'date', label: t('quality.col.date'), render: (i) => fmtShort(i.date) },
          { key: 'status', label: t('quality.col.status'), render: (i) => <Status map={INSP_STATUS} value={i.result} /> },
        ]}
      />
    </Screen>
  );
}
