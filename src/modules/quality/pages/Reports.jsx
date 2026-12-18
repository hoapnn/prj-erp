// Vendor quality scorecard (rejected lots, PPM, automatic block) and non-conformance mix.
import { ShieldCheck } from 'lucide-react';
import { useMemo } from 'react';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { MeterRow } from '../../../ui/charts';
import { DataTable, Screen } from '../../../ui/modkit';
import { Btn, Card, CardTitle, PageHeader, Pill } from '../../../ui/ui';
import { BLOCK_AFTER, consecutiveRejects, ppm } from '../logic';
import { useQa, useQaActions } from '../store';

export default function Reports() {
  const { t } = useI18n();
  const access = useAccess();
  const act = useQaActions();
  const lots = useQa((s) => s.lots);
  const insp = useQa((s) => s.inspections);
  const ncrs = useQa((s) => s.ncrs);
  const blocks = useQa((s) => s.vendorBlocks);
  const rows = useMemo(() => {
    const vendors = [...new Set(lots.map((l) => l.vendor).filter(Boolean))];
    return vendors.map((v) => {
      const mine = insp.filter((i) => lots.find((l) => l.id === i.lot)?.vendor === v && i.result !== 'open').map((i) => ({ ...i, date: i.date }));
      const sample = mine.reduce((s, i) => s + (i.sample || 0), 0);
      const bad = mine.reduce((s, i) => s + (i.defects || 0), 0);
      return { vendor: v, lots: mine.length, rejected: mine.filter((i) => i.result === 'rejected').length, ppm: ppm(bad, sample), streak: consecutiveRejects(mine), blocked: blocks.includes(v) };
    });
  }, [lots, insp, blocks]);
  const bySev = ['minor', 'major', 'critical'].map((k) => [k, ncrs.filter((n) => n.severity === k).length]);
  return (
    <Screen>
      <PageHeader eyebrow={t('quality.name')} title={t('quality.rep.title')} subtitle={t('quality.rep.subtitle', { n: BLOCK_AFTER })} />
      <p className="mb-2 mt-5 text-[13px] font-bold text-ink">{t('quality.rep.vendors')}</p>
      <DataTable exportName="vendor-quality.csv" rows={rows} rowKey={(r) => r.vendor} columns={[{ key: 'vendor', label: t('quality.col.vendor') }, { key: 'lots', label: t('quality.rep.lots'), right: true }, { key: 'rejected', label: t('quality.rep.rejected'), right: true }, { key: 'ppm', label: 'PPM', right: true }, { key: 'streak', label: t('quality.rep.streak'), right: true }, { key: 'blocked', label: t('quality.col.status'), get: (r) => (r.blocked ? 1 : 0), render: (r) => (r.blocked ? <span className="flex items-center justify-end gap-2"><Pill tone="red">{t('quality.rep.blockedPill')}</Pill>{access.can('quality', 'lots', 'edit') && <Btn variant="soft" icon={ShieldCheck} onClick={() => act.unblockVendor(r.vendor)}>{t('quality.rep.unblock')}</Btn>}</span> : <Pill tone="green">OK</Pill>) }]} />
      <Card className="mt-6 max-w-xl p-5">
        <CardTitle title={t('quality.rep.sev')} />
        <div className="mt-3 space-y-3">{bySev.map(([k, n]) => <MeterRow key={k} label={t(`quality.sev.${k}`)} value={n} max={Math.max(1, ncrs.length)} right={String(n)} />)}</div>
      </Card>
    </Screen>
  );
}
