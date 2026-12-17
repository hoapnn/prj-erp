// Drill-down: region → channel → product, click a bar to go one level deeper; breadcrumbs go back.
import { useState } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useMasterData } from '../../../platform/store';
import { MeterRow } from '../../../ui/charts';
import { Screen } from '../../../ui/modkit';
import { Card, PageHeader } from '../../../ui/ui';
import { drill } from '../logic';
import { useIns } from '../store';

const DIMS = ['region', 'channel', 'product'];

export default function Explore() {
  const { t } = useI18n();
  const md = useMasterData();
  const sales = useIns((s) => s.sales);
  const [path, setPath] = useState([]);
  const rows = drill(sales, DIMS, path);
  const money = (n) => fmtMoney(n, md.business.currency);
  return (
    <Screen>
      <PageHeader eyebrow={t('insight.name')} title={t('insight.ex.title')} subtitle={t('insight.ex.subtitle')} />
      <div className="mt-5 flex flex-wrap items-center gap-1.5 text-[13px]" aria-label="breadcrumb">
        <button type="button" className="font-semibold text-b-600 hover:underline" onClick={() => setPath([])}>{t('insight.ex.all')}</button>
        {path.map((p, i) => <span key={p} className="flex items-center gap-1.5">›<button type="button" className="font-semibold text-b-600 hover:underline" onClick={() => setPath(path.slice(0, i + 1))}>{p}</button></span>)}
      </div>
      <Card className="mt-4 max-w-2xl p-5">
        <p className="mb-3 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('insight.ex.by', { dim: t(`insight.dim.${DIMS[path.length] || 'product'}`) })}</p>
        {rows.length === 0 && <p className="text-[13px] text-ink-3">{t('insight.ex.empty')}</p>}
        <div className="space-y-3">
          {rows.map((r) => (
            <button key={r.key} type="button" disabled={path.length >= DIMS.length - 1} onClick={() => setPath([...path, r.key])} className="block w-full text-left disabled:cursor-default" aria-label={r.key}>
              <MeterRow label={r.key} value={r.value} max={rows[0].value} right={`${money(r.value)} · ${r.share}%`} />
            </button>
          ))}
        </div>
      </Card>
    </Screen>
  );
}
