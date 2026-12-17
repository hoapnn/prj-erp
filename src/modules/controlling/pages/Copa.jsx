// Profitability analysis (CO-PA): revenue, cost of sales, gross and net margin by product or region.
import { useMemo, useState } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useMasterData } from '../../../platform/store';
import { sum } from '../../../ui/kitlib.js';
import { DataTable, Screen, Tabs } from '../../../ui/modkit';
import { PageHeader } from '../../../ui/ui';
import { copa } from '../logic';
import { useCo } from '../store';

export default function Copa() {
  const { t } = useI18n();
  const md = useMasterData();
  const profit = useCo((s) => s.profit);
  const [dim, setDim] = useState('product');
  const [oh, setOh] = useState(0.08);
  const rows = useMemo(() => copa(profit, dim, oh), [profit, dim, oh]);
  const money = (n) => fmtMoney(n, md.business.currency);
  return (
    <Screen>
      <PageHeader eyebrow={t('controlling.name')} title={t('controlling.copa.title')} subtitle={t('controlling.copa.subtitle')} />
      <div className="mt-4 flex flex-wrap items-center gap-3"><Tabs value={dim} onChange={setDim} tabs={[{ value: 'product', label: t('controlling.copa.product') }, { value: 'region', label: t('controlling.copa.region') }]} />
        <label className="flex items-center gap-2 text-[13px]">{t('controlling.copa.overhead')}<input type="number" min={0} max={50} step={1} className="h-8 w-20 rounded-lg border border-black/10 px-2" aria-label={t('controlling.copa.overhead')} value={Math.round(oh * 100)} onChange={(e) => setOh(Number(e.target.value) / 100)} />%</label></div>
      <div className="mt-4">
        <DataTable exportName="copa.csv" rows={rows} rowKey={(r) => r.key} columns={[{ key: 'key', label: t(`controlling.copa.${dim}`) }, { key: 'revenue', label: t('controlling.copa.revenue'), right: true, render: (r) => money(r.revenue) }, { key: 'cogs', label: t('controlling.copa.cogs'), right: true, render: (r) => money(r.cogs) }, { key: 'gross', label: t('controlling.copa.gross'), right: true, render: (r) => `${money(r.gross)} (${r.grossPct}%)` }, { key: 'overhead', label: t('controlling.copa.ohCost'), right: true, render: (r) => money(r.overhead) }, { key: 'net', label: t('controlling.copa.net'), right: true, render: (r) => <span className={r.net < 0 ? 'font-semibold text-red-600' : 'font-semibold'}>{money(r.net)} ({r.netPct}%)</span> }]} />
      </div>
      <p className="mt-3 text-[12.5px] text-ink-3">{t('controlling.copa.total', { n: money(sum(rows.map((r) => r.net))) })}</p>
    </Screen>
  );
}
