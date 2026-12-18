// What Sales adds to other modules' screens (through slots): a "Create sales order" action on a CRM deal,
// and the company's orders on its partner record.
import { ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { Btn, Pill } from '../../../ui/ui';
import { ORDER_STATUS, totalsOf, useSales, useSalesAvailable } from '../store';
import OrderEditor from './OrderEditor';

export function DealActions({ deal, quote, onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const ok = useSalesAvailable();
  const orders = useSales((s) => s.orders);
  const [open, setOpen] = useState(false);
  if (!ok || !access.can('sales', 'orders', 'view')) return null;
  const existing = orders.find((o) => o.deal === deal.id);
  if (existing)
    return (
      <button type="button" onClick={() => onNavigate('sales-orders', { order: existing.id })} className="flex w-full items-center gap-2.5 rounded-xl bg-white px-3 py-2.5 text-left ring-1 ring-black/[.04] hover:ring-brand-200">
        <ShoppingBag size={16} className="text-[#2c5a8f]" />
        <span className="min-w-0 flex-1 text-[12.5px] font-semibold text-ink">{t('sales.deal.existing', { number: existing.number, status: t(ORDER_STATUS[existing.status][0]) })}</span>
        <span className="text-[12px] font-bold tabular-nums">{fmtMoney(totalsOf(existing).total, existing.currency)}</span>
      </button>
    );
  if (!(deal.stage === 'won' || quote) || !access.can('sales', 'orders', 'create')) return null;
  return (
    <div className="rounded-xl bg-[#eef4fa] px-3 py-3">
      <p className="text-[12px] text-[#254b77]">{t('sales.deal.hint')}</p>
      <Btn className="mt-2" icon={ShoppingBag} onClick={() => setOpen(true)}>
        {t('sales.deal.create')}
      </Btn>
      <OrderEditor open={open} onClose={() => setOpen(false)} handoff={{ deal, quote }} onCreated={(o) => onNavigate('sales-orders', { order: o.id })} />
    </div>
  );
}

export function PartnerOrders({ partner, onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const orders = useSales((s) => s.orders).filter((o) => o.company === partner.name);
  if (!access.can('sales', 'orders', 'view')) return null;
  if (!orders.length) return <p className="px-2 text-[12.5px] text-ink-4">{t('sales.partnerEmpty')}</p>;
  return (
    <div className="space-y-1">
      {orders.map((o) => (
        <button key={o.id} type="button" onClick={() => onNavigate('sales-orders', { order: o.id })} className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-[12.5px] hover:bg-soft">
          <span>
            <b className="text-ink">{o.number}</b> <span className="text-ink-4">· {fmtDay(o.orderDate)}</span>
          </span>
          <span className="flex items-center gap-2">
            <Pill tone={ORDER_STATUS[o.status][1]}>{t(ORDER_STATUS[o.status][0])}</Pill>
            <span className="font-bold tabular-nums">{fmtMoney(totalsOf(o).total, o.currency)}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
