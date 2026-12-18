// Data pipeline: the staged batch, the ETL run with its data-quality gate, the log with rejected rows.
import { DatabaseZap, Download } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { DataTable, Screen } from '../../../ui/modkit';
import { Btn, PageHeader } from '../../../ui/ui';
import { useIns, useInsActions } from '../store';

export default function Etl() {
  const { t } = useI18n();
  const access = useAccess();
  const act = useInsActions();
  const staged = useIns((s) => s.staged);
  const etl = useIns((s) => s.etl);
  const sales = useIns((s) => s.sales);
  const [msg, setMsg] = useState('');
  const can = access.can('insight', 'etl', 'edit');
  return (
    <Screen>
      <PageHeader eyebrow={t('insight.name')} title={t('insight.etl.title')} subtitle={t('insight.etl.subtitle')} actions={can && <div className="flex gap-2"><Btn variant="soft" icon={Download} onClick={act.stage}>{t('insight.etl.stage')}</Btn><Btn icon={DatabaseZap} disabled={!staged.length} onClick={() => { const r = act.runEtl(); setMsg(t('insight.etl.result', r)); }}>{t('insight.etl.run', { n: staged.length })}</Btn></div>} />
      {msg && <p className="mt-3 text-[13px] text-ink-3" data-testid="etl-msg">{msg}</p>}
      <p className="mt-3 text-[12.5px] text-ink-3">{t('insight.etl.cube', { n: sales.length })}</p>
      <p className="mb-2 mt-5 text-[13px] font-bold text-ink">{t('insight.etl.staging')}</p>
      <DataTable rows={staged} empty={t('insight.etl.noStaged')} columns={[{ key: 'key', label: t('insight.etl.key') }, { key: 'region', label: t('insight.dim.region') }, { key: 'channel', label: t('insight.dim.channel') }, { key: 'product', label: t('insight.dim.product') }, { key: 'amount', label: t('insight.etl.amount'), right: true }]} />
      <p className="mb-2 mt-6 text-[13px] font-bold text-ink">{t('insight.etl.log')}</p>
      <DataTable rows={etl} columns={[{ key: 'at', label: t('insight.etl.at') }, { key: 'source', label: t('insight.etl.source') }, { key: 'rows', label: t('insight.etl.rows'), right: true }, { key: 'loaded', label: t('insight.etl.loaded'), right: true }, { key: 'rejected', label: t('insight.etl.rejected'), right: true }, { key: 'reasons', label: t('insight.etl.reasons'), get: (e) => (e.reasons || []).join('; ') }]} />
    </Screen>
  );
}
