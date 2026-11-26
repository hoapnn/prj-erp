// Inventory overview: what is on the shelves, what is running low, and what is waiting for a manager.
import { Boxes, ClipboardCheck, PackageMinus, Wallet, Warehouse } from 'lucide-react';
import { useMemo } from 'react';
import { fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { Btn, Card, CardTitle, PageHeader, Pill, Reveal } from '../../../ui/ui';
import { isLow, qtyOf, useInv, useStock } from '../store';

const TONE = { receipt: 'green', issue: 'amber', transfer: 'grey', adjust: 'red' };

export default function Dashboard({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const items = useInv((s) => s.items);
  const warehouses = useInv((s) => s.warehouses).filter((w) => w.active);
  const moves = useInv((s) => s.moves);
  const stock = useStock();
  const money = (n) => fmtMoney(n, md.business.currency);
  const m = useMemo(() => {
    const active = items.filter((i) => i.active);
    const rows = active.map((i) => {
      const qty = qtyOf(stock, i.id);
      return { item: i, qty, value: Math.max(0, qty) * i.cost, low: isLow(i, qty) };
    });
    return {
      active,
      value: rows.reduce((s, r) => s + r.value, 0),
      low: rows.filter((r) => r.low).sort((a, b) => a.qty - b.qty),
      waiting: moves.filter((x) => x.status === 'pending'),
      byWh: warehouses.map((w) => ({ w, value: active.reduce((s, i) => s + Math.max(0, qtyOf(stock, i.id, w.id)) * i.cost, 0) })),
      recent: moves.filter((x) => x.status !== 'rejected').slice(0, 6),
    };
  }, [items, warehouses, moves, stock]);
  const whName = (id) => warehouses.find((w) => w.id === id)?.name || id;
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('inventory.name')} title={t('inventory.dash.title')} subtitle={t('inventory.dash.subtitle', { items: m.active.length, low: m.low.length })} actions={access.can('inventory', 'stock', 'create') && <Btn icon={PackageMinus} onClick={() => onNavigate('inventory-moves', { create: Date.now(), type: 'receipt' })}>{t('inventory.dash.receive')}</Btn>} />
      <Reveal className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Boxes} label={t('inventory.dash.items')} value={m.active.length} />
        <Kpi icon={Wallet} label={t('inventory.dash.value')} value={money(m.value)} />
        <Kpi icon={PackageMinus} label={t('inventory.dash.low')} value={m.low.length} down={m.low.length > 0} />
        <Kpi icon={ClipboardCheck} label={t('inventory.dash.waiting')} value={m.waiting.length} />
      </Reveal>
      <Reveal i={1} className="mt-5 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card className="p-5">
          <CardTitle title={t('inventory.dash.lowTitle')} subtitle={t('inventory.dash.lowSub')} right={<Btn variant="soft" onClick={() => onNavigate('inventory-items')}>{t('inventory.dash.allItems')}</Btn>} />
          {m.low.length === 0 ? (
            <p className="rounded-xl bg-soft p-4 text-center text-[12.5px] text-ink-4">{t('inventory.dash.noLow')}</p>
          ) : (
            <ul className="divide-y divide-black/[.05]">
              {m.low.map((r) => (
                <li key={r.item.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-ink">{r.item.name}</p>
                    <p className="text-[11.5px] text-ink-4">{r.item.code} · {t('inventory.dash.reorderAt', { qty: r.item.reorder, unit: r.item.unit })}</p>
                  </div>
                  <Pill tone={r.qty <= 0 ? 'red' : 'amber'}>{r.qty <= 0 ? t('inventory.status.out') : `${r.qty} ${r.item.unit}`}</Pill>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-5">
          <CardTitle title={t('inventory.dash.whTitle')} subtitle={t('inventory.dash.whSub')} />
          <ul className="mt-3 space-y-3">
            {m.byWh.map(({ w, value }) => (
              <li key={w.id} className="flex items-center justify-between gap-3 rounded-xl bg-soft px-3.5 py-3">
                <span className="flex min-w-0 items-center gap-2.5">
                  <Warehouse size={16} className="shrink-0 text-ink-3" />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold text-ink">{w.name}</span>
                    <span className="text-[11.5px] text-ink-4">{w.code}{w.isDefault ? ` · ${t('inventory.warehouse.defaultTag')}` : ''}</span>
                  </span>
                </span>
                <span className="shrink-0 text-[13px] font-semibold tabular-nums text-ink">{money(value)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </Reveal>
      <Reveal i={2} className="mt-4">
        <Card className="p-5">
          <CardTitle title={t('inventory.dash.recentTitle')} subtitle={t('inventory.dash.recentSub')} right={<Btn variant="soft" onClick={() => onNavigate('inventory-moves')}>{t('inventory.dash.allMoves')}</Btn>} />
          <ul className="mt-2 divide-y divide-black/[.05]">
            {m.recent.length === 0 && <li className="py-6 text-center text-[12.5px] text-ink-4">{t('inventory.moves.empty')}</li>}
            {m.recent.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[12.5px]">
                <span className="flex items-center gap-2.5">
                  <Pill tone={TONE[x.type]}>{t(`inventory.type.${x.type}`)}</Pill>
                  <b className="text-ink">{x.number}</b>
                  <span className="text-ink-3">{x.partner || x.ref}</span>
                </span>
                <span className="text-ink-4">{fmtDay(x.date)} · {x.type === 'transfer' ? `${whName(x.from)} → ${whName(x.to)}` : whName(x.warehouse)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </Reveal>
    </div>
  );
}
