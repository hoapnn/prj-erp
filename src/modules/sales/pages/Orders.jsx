import { Plus, Search, ShoppingBag } from 'lucide-react';
import { useEffect, useState } from 'react';
import { stripAccents } from '../../../platform/clock';
import { dayDiff, fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess } from '../../../platform/store';
import { ExportBtn, SortTh, useSort } from '../../../ui/reportKit';
import { Btn, Empty, PageHeader, Pill, Reveal, Segmented, cx, inputCls } from '../../../ui/ui';
import OrderDrawer from '../components/OrderDrawer';
import OrderEditor from '../components/OrderEditor';
import { ORDER_STATUS, totalsOf, useOrders, useSales } from '../store';

const SORT = {
  number: (o) => o.number,
  customer: (o) => o.company,
  date: (o) => o.orderDate,
  delivery: (o) => o.deliveryDate,
  status: (o) => o.status,
  total: (o) => totalsOf(o).total,
  owner: (o) => personById(o.owner)?.name || '',
};

const EXPORT_COLS = (t) => [
  { label: t('sales.orders.col.number'), get: (o) => o.number },
  { label: t('sales.orders.col.customer'), get: (o) => o.company },
  { label: t('sales.orders.col.date'), get: (o) => o.orderDate },
  { label: t('sales.orders.col.delivery'), get: (o) => o.deliveryDate },
  { label: t('sales.orders.col.status'), get: (o) => t(ORDER_STATUS[o.status][0]) },
  { label: t('rk.col.currency'), get: (o) => o.currency },
  { label: t('rk.col.net'), get: (o) => totalsOf(o).net },
  { label: t('sales.orders.col.total'), get: (o) => totalsOf(o).total },
  { label: t('sales.orders.col.owner'), get: (o) => personById(o.owner)?.name || o.owner },
];

export default function Orders({ onNavigate, params }) {
  const { t } = useI18n();
  const access = useAccess();
  const orders = useOrders();
  const handoffs = useSales((s) => s.handoffs);
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const [owner, setOwner] = useState('all');
  const { sort, toggle, apply } = useSort();
  const [openId, setOpenId] = useState(params?.order || null);
  const [edit, setEdit] = useState(null); // { order } | { handoff } | {}
  useEffect(() => {
    if (params?.order) setOpenId(params.order);
    if (params?.create) setEdit(params.company ? { company: params.company } : {});
    if (params?.fromDeal && handoffs[params.fromDeal]) setEdit({ handoff: handoffs[params.fromDeal] });
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const s = stripAccents(q.trim().toLowerCase());
  const owners = [...new Set(orders.map((o) => o.owner))].filter(Boolean);
  const filtered = orders.filter((o) => (status === 'all' || o.status === status) && (owner === 'all' || o.owner === owner) && (!s || stripAccents(`${o.number} ${o.company} ${o.contactName || ''}`.toLowerCase()).includes(s))).sort((a, b) => b.orderDate.localeCompare(a.orderDate) || b.number.localeCompare(a.number));
  const shown = apply(filtered, SORT);
  const open = orders.find((o) => o.id === openId) || null;
  const counts = Object.fromEntries(Object.keys(ORDER_STATUS).map((k) => [k, orders.filter((o) => o.status === k).length]));

  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('sales.orders.eyebrow')} title={t('sales.orders.title')} subtitle={t('sales.orders.subtitle', { count: orders.length })} actions={access.can('sales', 'orders', 'create') && <Btn icon={Plus} onClick={() => setEdit({})}>{t('sales.newOrder')}</Btn>} />
      <Reveal i={1} className="mt-5 flex flex-wrap items-center gap-2">
        <Segmented size="sm" value={status} onChange={setStatus} className="bg-[#f1f3f2]" options={[{ value: 'all', label: t('sales.orders.all') }, ...Object.entries(ORDER_STATUS).filter(([k]) => counts[k]).map(([k, [label]]) => ({ value: k, label: `${t(label)} ${counts[k]}` }))]} />
        {owners.length > 1 && (
          <select value={owner} onChange={(e) => setOwner(e.target.value)} aria-label={t('sales.orders.col.owner')} className={cx(inputCls, '!h-10 !w-auto !rounded-full !bg-[#f1f3f2]')}>
            <option value="all">{t('sales.orders.allOwners')}</option>
            {owners.map((id) => (
              <option key={id} value={id}>
                {personById(id)?.name || id}
              </option>
            ))}
          </select>
        )}
        {access.can('sales', 'orders', 'export') && <ExportBtn filename="sales-orders.csv" rows={shown} columns={EXPORT_COLS(t)} />}
        <div className="relative ml-auto w-full sm:w-[280px]">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('sales.search')} aria-label={t('sales.search')} className="h-10 w-full rounded-full bg-[#f1f3f2] pl-9 pr-3 text-[13px] outline-none ring-1 ring-black/[.03] focus:ring-2 focus:ring-brand-300" />
        </div>
      </Reveal>
      <Reveal i={2} className="mt-4">
        {shown.length === 0 ? (
          <Empty icon={ShoppingBag} title={t('sales.orders.empty')} text={t('sales.orders.emptyText')} />
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]">
            <table className="w-full min-w-[760px] text-left text-[12.5px]">
              <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
                <tr>
                  {['number', 'customer', 'date', 'delivery', 'status'].map((k) => (
                    <SortTh key={k} col={k} sort={sort} onSort={toggle}>
                      {t(`sales.orders.col.${k}`)}
                    </SortTh>
                  ))}
                  <SortTh col="total" sort={sort} onSort={toggle} right>
                    {t('sales.orders.col.total')}
                  </SortTh>
                  <SortTh col="owner" sort={sort} onSort={toggle}>
                    {t('sales.orders.col.owner')}
                  </SortTh>
                </tr>
              </thead>
              <tbody>
                {shown.map((o) => {
                  const late = ['confirmed', 'delivering'].includes(o.status) && dayDiff(o.deliveryDate) < 0;
                  return (
                    <tr key={o.id} onClick={() => setOpenId(o.id)} className="cursor-pointer border-t border-black/[.05] bg-white/60 transition hover:bg-white">
                      <td className="px-4 py-2.5 font-semibold text-ink">{o.number}</td>
                      <td className="px-4 py-2.5">
                        <span className="block font-semibold text-ink">{o.company}</span>
                        <span className="block text-[11px] text-ink-4">{o.contactName}</span>
                      </td>
                      <td className="px-4 py-2.5 text-ink-3">{fmtDay(o.orderDate)}</td>
                      <td className={cx('px-4 py-2.5', late ? 'font-semibold text-[#d64545]' : 'text-ink-3')}>{fmtDay(o.deliveryDate)}</td>
                      <td className="px-4 py-2.5">
                        <Pill tone={ORDER_STATUS[o.status][1]}>{t(ORDER_STATUS[o.status][0])}</Pill>
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums">{fmtMoney(totalsOf(o).total, o.currency)}</td>
                      <td className="px-4 py-2.5 text-ink-3">{personById(o.owner)?.name || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Reveal>
      <OrderDrawer order={open} onClose={() => setOpenId(null)} onEdit={() => setEdit({ order: open })} onNavigate={onNavigate} />
      <OrderEditor open={!!edit} onClose={() => setEdit(null)} order={edit?.order} handoff={edit?.handoff} company={edit?.company} onCreated={(o) => setOpenId(o.id)} />
    </div>
  );
}
