import { CalendarClock, CircleDollarSign, PackageCheck, ShoppingBag, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { TODAY_ISO, dayDiff, fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { Btn, Card, CardTitle, PageHeader, Pill, Reveal, cx } from '../../../ui/ui';
import OrderEditor from '../components/OrderEditor';
import { ORDER_STATUS, remaining, totalsOf, useOrders, useSales } from '../store';

export default function Dashboard({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const orders = useOrders();
  const handoffs = useSales((s) => s.handoffs);
  const [handoff, setHandoff] = useState(null);
  const m = useMemo(() => {
    const month = TODAY_ISO.slice(0, 7);
    const live = orders.filter((o) => o.status !== 'cancelled');
    const thisMonth = live.filter((o) => o.orderDate.startsWith(month));
    const open = live.filter((o) => ['draft', 'confirmed', 'delivering'].includes(o.status));
    const toShip = live.filter((o) => ['confirmed', 'delivering'].includes(o.status) && o.lines.some((l) => remaining(l) > 0));
    const late = toShip.filter((o) => dayDiff(o.deliveryDate) < 0);
    const sum = (list) => list.reduce((s, o) => s + totalsOf(o).net, 0);
    const byCustomer = {};
    for (const o of live.filter((x) => x.orderDate >= '2026-10-01')) byCustomer[o.company] = (byCustomer[o.company] || 0) + totalsOf(o).net;
    const action = [...live.filter((o) => o.status === 'draft').map((o) => ({ o, kind: 'confirm' })), ...toShip.map((o) => ({ o, kind: 'ship' }))].sort((a, b) => a.o.deliveryDate.localeCompare(b.o.deliveryDate));
    return { thisMonth, open, toShip, late, value: sum(thisMonth), openValue: sum(open), top: Object.entries(byCustomer).sort((a, b) => b[1] - a[1]).slice(0, 5), action };
  }, [orders]);
  const cur = orders[0]?.currency;
  const waiting = Object.entries(handoffs).filter(([id, h]) => h.deal && !orders.some((o) => o.deal === id));

  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('sales.dashboard.eyebrow')} title={t('sales.dashboard.title')} subtitle={t('sales.dashboard.subtitle', { open: m.open.length, value: fmtMoney(m.openValue, cur), late: m.late.length })} actions={access.can('sales', 'orders', 'create') && <Btn icon={ShoppingBag} onClick={() => onNavigate('sales-orders', { create: Date.now() })}>{t('sales.newOrder')}</Btn>} />
      <Reveal i={1} className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={ShoppingBag} label={t('sales.dashboard.kOrders')} value={m.thisMonth.length} />
        <Kpi icon={CircleDollarSign} label={t('sales.dashboard.kValue')} value={fmtMoney(m.value, cur)} />
        <Kpi icon={PackageCheck} label={t('sales.dashboard.kToShip')} value={m.toShip.length} />
        <Kpi icon={CalendarClock} label={t('sales.dashboard.kLate')} value={m.late.length} />
      </Reveal>
      {waiting.length > 0 && (
        <Reveal i={2} className="mt-5">
          <Card className="p-5">
            <CardTitle title={t('sales.dashboard.handoffs')} right={<Trophy size={16} className="text-ink-4" />} />
            <div className="mt-2 space-y-1.5">
              {waiting.map(([id, h]) => (
                <div key={id} className="flex items-center gap-3 rounded-xl bg-white px-3 py-2 ring-1 ring-black/[.04]">
                  <span className="min-w-0 flex-1 text-[12.5px]">
                    <b className="text-ink">{h.deal.company}</b> <span className="text-ink-4">· {h.deal.name}</span>
                  </span>
                  <Btn variant="soft" onClick={() => setHandoff(h)}>
                    {t('sales.dashboard.create')}
                  </Btn>
                </div>
              ))}
            </div>
          </Card>
        </Reveal>
      )}
      <Reveal i={3} className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <CardTitle title={t('sales.dashboard.action')} />
          <div className="mt-2 space-y-1">
            {m.action.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('sales.dashboard.actionEmpty')}</p>}
            {m.action.map(({ o, kind }) => {
              const late = dayDiff(o.deliveryDate) < 0;
              return (
                <button key={o.id} type="button" onClick={() => onNavigate('sales-orders', { order: o.id })} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white">
                  <Pill tone={kind === 'confirm' ? 'grey' : 'blue'}>{t(kind === 'confirm' ? 'sales.dashboard.toConfirm' : 'sales.dashboard.toShip')}</Pill>
                  <span className="min-w-0 flex-1 text-[12.5px]">
                    <b className="whitespace-nowrap text-ink">{o.number}</b> <span className="block truncate text-ink-3 sm:inline">{o.company}</span>
                  </span>
                  <span className={cx('hidden sm:inline', late ? 'text-[11.5px] font-semibold text-[#d64545]' : 'text-[11.5px] text-ink-4')}>{t(late ? 'sales.dashboard.late' : 'sales.dashboard.due', { date: fmtDay(o.deliveryDate) })}</span>
                  <span className="shrink-0 text-right text-[12.5px] font-bold tabular-nums sm:w-[96px]">{fmtMoney(totalsOf(o).total, o.currency)}</span>
                </button>
              );
            })}
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('sales.dashboard.top')} />
          <div className="mt-3 space-y-2.5">
            {m.top.map(([name, v]) => (
              <div key={name}>
                <div className="flex justify-between text-[12.5px]">
                  <span className="font-semibold text-ink">{name}</span>
                  <span className="tabular-nums text-ink-3">{fmtMoney(v, cur)}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-black/[.05]">
                  <div className="h-full rounded-full bg-brand-500" style={{ width: `${(v / (m.top[0]?.[1] || 1)) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </Reveal>
      <OrderEditor open={!!handoff} onClose={() => setHandoff(null)} handoff={handoff} onCreated={(o) => onNavigate('sales-orders', { order: o.id })} />
    </div>
  );
}
