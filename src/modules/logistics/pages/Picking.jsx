// Picking: sales orders to pick by FEFO or FIFO, with the allocation preview, shortages kept on backorder, and wave lists.
import { useMemo, useState } from 'react';
import { TODAY_ISO } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { DataTable, Screen, Tabs } from '../../../ui/modkit';
import { Btn, PageHeader, Pill } from '../../../ui/ui';
import { allocate, wave } from '../logic';
import { useLg, useLgActions } from '../store';

export default function Picking() {
  const { t } = useI18n();
  const access = useAccess();
  const act = useLgActions();
  const orders = useLg((s) => s.orders);
  const stock = useLg((s) => s.stock);
  const rule = useLg((s) => s.settings.rule);
  const [tab, setTab] = useState('orders');
  const [sel, setSel] = useState([]);
  const can = access.can('logistics', 'picking', 'edit');
  const preview = (o) => o.lines.map((l) => ({ l, ...allocate({ stock, sku: l.sku, qty: l.qty, rule, today: TODAY_ISO }) }));
  const pending = orders.filter((o) => ['open', 'backorder'].includes(o.status));
  const locOf = (sku) => stock.filter((s) => s.sku === sku && s.status === 'ok').sort((a, b) => (a.expiry || '9').localeCompare(b.expiry || '9'))[0]?.loc;
  const list = useMemo(() => wave(pending.filter((o) => sel.includes(o.id)), locOf), [sel, pending, stock]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Screen>
      <PageHeader eyebrow={t('logistics.name')} title={t('logistics.pick.title')} subtitle={t('logistics.pick.subtitle')} actions={can && <select aria-label={t('logistics.pick.rule')} className="h-9 rounded-full border border-black/10 bg-white px-3 text-[13px]" value={rule} onChange={(e) => act.setRule(e.target.value)}><option value="fefo">FEFO</option><option value="fifo">FIFO</option></select>} />
      <div className="mt-4"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'orders', label: t('logistics.pick.orders') }, { value: 'wave', label: t('logistics.pick.wave') }]} /></div>
      <div className="mt-4">
        {tab === 'orders' ? (
          <DataTable rows={orders} columns={[
            { key: 'number', label: t('logistics.col.number') }, { key: 'customer', label: t('logistics.col.customer') },
            { key: 'lines', label: t('logistics.pick.alloc'), get: (o) => o.lines.map((l) => `${l.sku}×${l.qty}`).join(', '), render: (o) => (['open', 'backorder'].includes(o.status) ? <div className="space-y-0.5 text-[12.5px]">{preview(o).map((p) => <div key={p.l.sku}>{p.l.sku} ×{p.l.qty}: {p.picks.map((k) => `${k.lot} (${k.loc}) ${k.qty}`).join(' + ') || '—'}{p.short > 0 && <Pill tone="red">{t('logistics.pick.short', { n: p.short })}</Pill>}</div>)}</div> : o.lines.map((l) => `${l.sku}×${l.qty}`).join(', ')) },
            { key: 'status', label: t('logistics.col.status'), render: (o) => <Pill tone={o.status === 'picked' ? 'green' : o.status === 'backorder' ? 'red' : 'amber'}>{t(`logistics.order.${o.status}`)}</Pill> },
            { key: 'act', label: '', hide: true, render: (o) => can && ['open', 'backorder'].includes(o.status) ? <Btn variant="soft" onClick={() => act.pick(o.id)}>{t('logistics.pick.pick')}</Btn> : null },
          ]} />
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-3">{pending.map((o) => <label key={o.id} className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={sel.includes(o.id)} onChange={(e) => setSel(e.target.checked ? [...sel, o.id] : sel.filter((x) => x !== o.id))} />{o.number}</label>)}</div>
            <DataTable rows={list} rowKey={(r) => r.sku} empty={t('logistics.pick.waveEmpty')} columns={[{ key: 'loc', label: t('logistics.col.bin') }, { key: 'sku', label: 'SKU' }, { key: 'qty', label: t('logistics.col.qty'), right: true }]} />
          </div>
        )}
      </div>
    </Screen>
  );
}
