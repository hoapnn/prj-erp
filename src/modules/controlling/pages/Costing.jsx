// Product costing: material + labour + machine + overhead per unit against the selling price.
import { useState } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import { DataTable, Screen } from '../../../ui/modkit';
import { Btn, Card, CardTitle, PageHeader, inputCls } from '../../../ui/ui';
import { costSheet } from '../logic';
import { useCo, useCoActions } from '../store';

export default function Costing() {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const act = useCoActions();
  const products = useCo((s) => s.products);
  const rates = useCo((s) => s.rates);
  const [r, setR] = useState(rates);
  const can = access.can('controlling', 'costing', 'edit');
  const money = (n) => fmtMoney(n, md.business.currency);
  const rows = products.map((p) => { const c = costSheet({ ...p, rates }); return { ...p, ...c, margin: p.price - c.total, pct: Math.round(((p.price - c.total) / p.price) * 1000) / 10 }; });
  return (
    <Screen>
      <PageHeader eyebrow={t('controlling.name')} title={t('controlling.cost.title')} subtitle={t('controlling.cost.subtitle')} />
      <Card className="mt-5 max-w-2xl p-5">
        <CardTitle title={t('controlling.cost.rates')} />
        <div className="mt-3 grid gap-2 sm:grid-cols-4">
          {[['labour', t('controlling.cost.labourRate')], ['machine', t('controlling.cost.machineRate')], ['overheadPct', t('controlling.cost.ohPct')]].map(([k, label]) => <label key={k} className="text-[12px] font-semibold text-ink-3">{label}<input type="number" min={0} className={inputCls} aria-label={label} value={r[k]} disabled={!can} onChange={(e) => setR({ ...r, [k]: e.target.value })} /></label>)}
          {can && <div className="flex items-end"><Btn variant="soft" onClick={() => act.saveRates(r)}>{t('controlling.cost.apply')}</Btn></div>}
        </div>
      </Card>
      <div className="mt-6">
        <DataTable exportName="product-cost.csv" rows={rows} columns={[{ key: 'sku', label: 'SKU' }, { key: 'name', label: t('controlling.col.text') }, { key: 'material', label: t('controlling.cost.material'), right: true, render: (p) => money(p.material) }, { key: 'labour', label: t('controlling.cost.labour'), right: true, render: (p) => money(p.labour) }, { key: 'machine', label: t('controlling.cost.machine'), right: true, render: (p) => money(p.machine) }, { key: 'overhead', label: t('controlling.cost.overhead'), right: true, render: (p) => money(p.overhead) }, { key: 'total', label: t('controlling.cost.total'), right: true, render: (p) => <b>{money(p.total)}</b> }, { key: 'price', label: t('controlling.cost.price'), right: true, render: (p) => money(p.price) }, { key: 'pct', label: t('controlling.cost.margin'), right: true, render: (p) => <span className={p.margin < 0 ? 'font-semibold text-red-700' : ''}>{p.pct}%</span> }]} />
      </div>
    </Screen>
  );
}
