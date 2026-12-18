// Purchasing overview: what waits for a decision, what is on its way, what runs low in Inventory, spend by vendor.
import { Check, ClipboardList, PackageCheck, ShoppingCart, Truck, Wallet, X } from 'lucide-react';
import { useMemo } from 'react';
import { dayDiff, fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useApprovals, useMasterData } from '../../../platform/store';
import { MeterRow } from '../../../ui/charts';
import Kpi from '../../../ui/Kpi';
import { Btn, Card, CardTitle, PageHeader, Pill, Reveal, cx } from '../../../ui/ui';
import { isLate, openQty, poTotals, useBills, useProc, useRequests, useToBase } from '../store';

export default function Dashboard({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const approvals = useApprovals();
  const toBase = useToBase();
  const orders = useProc((s) => s.orders);
  const catalog = useProc((s) => s.catalog);
  const limit = useProc((s) => s.settings.approvalLimit);
  const requests = useRequests();
  const bills = useBills();
  const base = md.business.currency;
  const money = (n) => fmtMoney(n, base);
  const m = useMemo(() => {
    const open = orders.filter((o) => ['pending', 'approved', 'sent', 'partial'].includes(o.status));
    const arriving = orders.filter((o) => ['sent', 'partial'].includes(o.status)).sort((a, b) => a.expectedDate.localeCompare(b.expectedDate));
    const spend = {};
    for (const o of orders.filter((x) => ['sent', 'partial', 'received'].includes(x.status) && x.orderDate.startsWith('2026'))) spend[o.vendorName] = (spend[o.vendorName] || 0) + toBase(poTotals(o).total, o.currency);
    const waitingPo = orders.filter((o) => o.status === 'pending');
    const waitingPr = requests.filter((r) => r.status === 'pending');
    return {
      open,
      arriving,
      value: open.reduce((s, o) => s + toBase(poTotals(o).total, o.currency), 0),
      waiting: [...waitingPo.map((o) => ({ kind: 'po', doc: o, ap: `ap-proc-${o.id}` })), ...waitingPr.map((r) => ({ kind: 'pr', doc: r, ap: `ap-proc-${r.id}` }))],
      owed: bills.filter((b) => b.balance > 0).reduce((s, b) => s + toBase(b.balance, b.currency), 0),
      lateBills: bills.filter((b) => b.state === 'overdue').length,
      low: catalog.items.filter((i) => i.active && i.reorder > 0 && i.onHand <= i.reorder).sort((a, b) => a.onHand - b.onHand),
      spend: Object.entries(spend).sort((a, b) => b[1] - a[1]),
    };
  }, [orders, requests, bills, catalog.items, toBase]);
  const apFor = (id) => approvals.list.find((a) => a.id === id && a.status === 'pending');
  const max = Math.max(1, ...m.spend.map(([, v]) => v));
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('procurement.name')}
        title={t('procurement.dash.title')}
        subtitle={t('procurement.dash.subtitle', { open: m.open.length, waiting: m.waiting.length })}
        actions={access.can('procurement', 'orders', 'create') && <Btn icon={ShoppingCart} onClick={() => onNavigate('procurement-orders', { create: Date.now() })}>{t('procurement.newOrder')}</Btn>}
      />
      <Reveal className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={ShoppingCart} label={t('procurement.dash.open')} value={money(m.value)} />
        <Kpi icon={ClipboardList} label={t('procurement.dash.waiting')} value={m.waiting.length} />
        <Kpi icon={Truck} label={t('procurement.dash.toReceive')} value={m.arriving.length} />
        <Kpi icon={Wallet} label={t('procurement.dash.owed')} value={money(m.owed)} down={m.lateBills > 0} />
      </Reveal>
      <Reveal i={1} className="mt-5 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card className="p-5">
          <CardTitle title={t('procurement.dash.decideTitle')} subtitle={t('procurement.dash.decideSub', { limit: money(limit) })} />
          {m.waiting.length === 0 ? (
            <p className="rounded-xl bg-soft p-4 text-center text-[12.5px] text-ink-4">{t('procurement.dash.nothing')}</p>
          ) : (
            <ul className="divide-y divide-black/[.05]">
              {m.waiting.map(({ kind, doc, ap }) => {
                const a = apFor(ap);
                const can = a && approvals.canDecide(a);
                const amount = kind === 'po' ? fmtMoney(poTotals(doc).total, doc.currency) : money(doc.lines.reduce((s, l) => s + l.qty * l.price, 0));
                return (
                  <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <button type="button" onClick={() => onNavigate(kind === 'po' ? 'procurement-orders' : 'procurement-requests', kind === 'po' ? { order: doc.id } : { request: doc.id })} className="min-w-0 flex-1 text-left">
                      <p className="truncate text-[13px] font-semibold text-ink">{doc.number} · {kind === 'po' ? doc.vendorName : doc.title}</p>
                      <p className="text-[11.5px] text-ink-4">{amount} · {t('procurement.dash.byRequester', { name: personById(kind === 'po' ? doc.buyer : doc.requester)?.name || '—' })}</p>
                    </button>
                    {can ? (
                      <span className="flex gap-1.5">
                        <Btn variant="soft" icon={X} onClick={() => approvals.decide(a.id, 'rejected', '')}>{t('procurement.reject')}</Btn>
                        <Btn icon={Check} onClick={() => approvals.decide(a.id, 'approved', '')}>{t('procurement.approve')}</Btn>
                      </span>
                    ) : (
                      <Pill tone="amber">{t('procurement.status.pending')}</Pill>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card className="p-5">
          <CardTitle title={t('procurement.dash.arrivingTitle')} subtitle={t('procurement.dash.arrivingSub')} right={<Btn variant="soft" onClick={() => onNavigate('procurement-orders')}>{t('procurement.dash.allOrders')}</Btn>} />
          {m.arriving.length === 0 ? (
            <p className="rounded-xl bg-soft p-4 text-center text-[12.5px] text-ink-4">{t('procurement.dash.noArriving')}</p>
          ) : (
            <ul className="mt-1 divide-y divide-black/[.05]">
              {m.arriving.map((o) => (
                <li key={o.id}>
                  <button type="button" onClick={() => onNavigate('procurement-orders', { order: o.id })} className="flex w-full items-center justify-between gap-3 py-2.5 text-left">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <PackageCheck size={16} className="shrink-0 text-ink-3" />
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-semibold text-ink">{o.number} · {o.vendorName}</span>
                        <span className="text-[11.5px] text-ink-4">{o.lines.reduce((s, l) => s + openQty(l), 0)} open · {fmtMoney(poTotals(o).total, o.currency)}</span>
                      </span>
                    </span>
                    <span className={cx('shrink-0 text-[12px] font-semibold', isLate(o) ? 'text-[#d64545]' : 'text-ink-3')}>
                      {fmtDay(o.expectedDate)}{isLate(o) ? ` · ${-dayDiff(o.expectedDate)}d ${t('procurement.dash.late')}` : ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </Reveal>
      <Reveal i={2} className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('procurement.dash.reorderTitle')} subtitle={t('procurement.dash.reorderSub')} />
          {!catalog.at && !catalog.items.length ? (
            <p className="rounded-xl bg-soft p-4 text-center text-[12.5px] text-ink-4">{t('procurement.dash.noInventory')}</p>
          ) : m.low.length === 0 ? (
            <p className="rounded-xl bg-soft p-4 text-center text-[12.5px] text-ink-4">{t('procurement.dash.noReorder')}</p>
          ) : (
            <ul className="divide-y divide-black/[.05]">
              {m.low.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-ink">{i.name}</p>
                    <p className="text-[11.5px] text-ink-4">{i.code} · {t('procurement.dash.onHand', { qty: i.onHand, reorder: i.reorder })}</p>
                  </div>
                  {access.can('procurement', 'requests', 'create') && <Btn variant="soft" onClick={() => onNavigate('procurement-requests', { restock: i.id })}>{t('procurement.dash.request')}</Btn>}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-5">
          <CardTitle title={t('procurement.dash.spendTitle')} subtitle={t('procurement.dash.spendSub')} />
          {m.spend.length === 0 ? (
            <p className="rounded-xl bg-soft p-4 text-center text-[12.5px] text-ink-4">{t('procurement.dash.noSpend')}</p>
          ) : (
            <div className="mt-3 space-y-3">
              {m.spend.map(([name, v]) => <MeterRow key={name} label={name} value={v} max={max} right={money(v)} />)}
            </div>
          )}
        </Card>
      </Reveal>
    </div>
  );
}
