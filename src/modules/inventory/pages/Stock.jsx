// Stock levels by warehouse, and the warehouses themselves.
import { Pencil, Plus, Star } from 'lucide-react';
import { useState } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import { ExportBtn } from '../../../ui/reportKit';
import { Btn, Card, CardTitle, PageHeader, Pill, Reveal, Segmented } from '../../../ui/ui';
import '../messages.more';
import WarehouseModal from '../components/WarehouseModal';
import { isLow, qtyOf, useInv, useStock } from '../store';

export default function Stock() {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const items = useInv((s) => s.items).filter((i) => i.active);
  const warehouses = useInv((s) => s.warehouses);
  const stock = useStock();
  const [wh, setWh] = useState('all');
  const [editing, setEditing] = useState(null);
  const [modal, setModal] = useState(false);
  const money = (n) => fmtMoney(n, md.business.currency);
  const canEdit = access.can('inventory', 'warehouses', 'edit');
  const rows = items.map((i) => {
    const qty = wh === 'all' ? qtyOf(stock, i.id) : qtyOf(stock, i.id, wh);
    return { ...i, qty, value: Math.max(0, qty) * i.cost, low: isLow(i, wh === 'all' ? qtyOf(stock, i.id) : qty) };
  });
  const total = rows.reduce((s, r) => s + r.value, 0);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('inventory.name')} title={t('inventory.stock.title')} subtitle={t('inventory.stock.subtitle', { value: money(total) })} />
      <Reveal className="mt-5">
        <Card className="p-5">
          <CardTitle
            title={t('inventory.stock.warehouses')}
            subtitle={t('inventory.stock.warehousesSub')}
            right={canEdit && <Btn variant="soft" icon={Plus} onClick={() => { setEditing(null); setModal(true); }}>{t('inventory.warehouse.add')}</Btn>}
          />
          <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {warehouses.map((w) => (
              <li key={w.id} className="flex items-center justify-between gap-3 rounded-xl bg-soft px-3.5 py-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 truncate text-[13px] font-semibold text-ink">
                    {w.name} {w.isDefault && <Star size={12} className="shrink-0 fill-amber-400 text-amber-500" aria-label={t('inventory.warehouse.defaultTag')} />}
                  </p>
                  <p className="text-[11.5px] text-ink-4">{w.code}{w.address ? ` · ${w.address}` : ''}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {!w.active && <Pill tone="grey">{t('inventory.warehouse.inactive')}</Pill>}
                  {canEdit && (
                    <button type="button" onClick={() => { setEditing(w); setModal(true); }} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-black/5" aria-label={t('inventory.edit')}>
                      <Pencil size={14} />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </Reveal>
      <Reveal i={1} className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          size="sm"
          value={wh}
          onChange={setWh}
          className="bg-[#f1f3f2]"
          options={[{ value: 'all', label: t('inventory.stock.all') }, ...warehouses.filter((w) => w.active).map((w) => ({ value: w.id, label: w.name }))]}
        />
        {access.can('inventory', 'reports', 'export') && <ExportBtn filename="stock-levels.csv" rows={rows} columns={[{ label: t('inventory.voucher.code'), get: (x) => x.code }, { label: t('inventory.voucher.item'), get: (x) => x.name }, { label: t('inventory.voucher.unit'), get: (x) => x.unit }, { label: t('inventory.items.onHand'), get: (x) => x.qty }, { label: t('inventory.items.reorder'), get: (x) => x.reorder }, { label: t('inventory.items.value'), get: (x) => x.value }]} />}
        </div>
        <Card className="mt-3 overflow-hidden">
          <div className="hidden grid-cols-[1fr_110px_110px_130px_110px] gap-3 border-b border-black/[.06] px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-ink-4 md:grid">
            <span>{t('inventory.items.name')}</span><span className="text-right">{t('inventory.items.onHand')}</span><span className="text-right">{t('inventory.items.reorder')}</span><span className="text-right">{t('inventory.items.value')}</span><span className="text-right">{t('inventory.items.status')}</span>
          </div>
          <ul className="divide-y divide-black/[.05]">
            {rows.map((r) => (
              <li key={r.id} className="grid grid-cols-2 items-center gap-3 px-4 py-3 text-[12.5px] md:grid-cols-[1fr_110px_110px_130px_110px]">
                <span className="min-w-0"><b className="block truncate text-ink">{r.name}</b><span className="text-[11.5px] text-ink-4">{r.code}</span></span>
                <span className="text-right font-semibold tabular-nums">{r.qty} {r.unit}</span>
                <span className="hidden text-right tabular-nums text-ink-3 md:block">{r.reorder}</span>
                <span className="hidden text-right tabular-nums md:block">{money(r.value)}</span>
                <span className="text-right"><Pill tone={r.qty <= 0 ? 'red' : r.low ? 'amber' : 'green'}>{r.qty <= 0 ? t('inventory.status.out') : r.low ? t('inventory.status.low') : t('inventory.status.ok')}</Pill></span>
              </li>
            ))}
          </ul>
        </Card>
      </Reveal>
      <WarehouseModal open={modal} onClose={() => setModal(false)} warehouse={editing} />
    </div>
  );
}
