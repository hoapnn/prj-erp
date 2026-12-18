import { ExternalLink, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { stripAccents } from '../../../platform/clock';
import { fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import Drawer from '../../../ui/Drawer';
import { ExportBtn, SortTh, useSort } from '../../../ui/reportKit';
import { Btn, PageHeader, Pill, Reveal, Segmented } from '../../../ui/ui';
import '../messages.more';
import { ORDER_STATUS, totalsOf, useOrders } from '../store';

export default function Customers({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const all = useOrders();
  const orders = all.filter((o) => o.status !== 'cancelled');
  const [q, setQ] = useState('');
  const [seg, setSeg] = useState('all');
  const [openId, setOpenId] = useState(null);
  const { sort, toggle, apply } = useSort();
  const rows = useMemo(
    () =>
      md.partners
        .filter((p) => p.roles.includes('customer'))
        .map((p) => {
          const mine = orders.filter((o) => o.company === p.name);
          return { p, n: mine.length, value: mine.reduce((s, o) => s + totalsOf(o).net, 0), last: mine.map((o) => o.orderDate).sort().at(-1) || null, cur: mine[0]?.currency, open: mine.filter((o) => ['draft', 'confirmed', 'delivering'].includes(o.status)).length };
        })
        .sort((a, b) => b.value - a.value || a.p.name.localeCompare(b.p.name)),
    [md.partners, all], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const s = stripAccents(q.trim().toLowerCase());
  const shown = apply(
    rows.filter((r) => (seg === 'all' || (seg === 'active' ? r.n > 0 : r.n === 0)) && (!s || stripAccents(`${r.p.name} ${r.p.code}`.toLowerCase()).includes(s))),
    { customer: (r) => r.p.name, orders: (r) => r.n, value: (r) => r.value, last: (r) => r.last },
  );
  const crm = access.can('crm', 'companies');
  const sel = rows.find((r) => r.p.id === openId);
  const selOrders = sel ? all.filter((o) => o.company === sel.p.name).sort((a, b) => b.orderDate.localeCompare(a.orderDate)) : [];
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('sales.customers.eyebrow')} title={t('sales.customers.title')} subtitle={t('sales.customers.subtitle')} />
      <Reveal i={1} className="mt-5 flex flex-wrap items-center gap-2">
        <Segmented size="sm" value={seg} onChange={setSeg} className="bg-[#f1f3f2]" options={['all', 'active', 'idle'].map((k) => ({ value: k, label: t(`sales.customers.segment.${k}`) }))} />
        <ExportBtn filename="sales-customers.csv" rows={shown} columns={[{ label: t('sales.customers.code'), get: (r) => r.p.code }, { label: t('sales.order.customer'), get: (r) => r.p.name }, { label: t('sales.customers.tax'), get: (r) => r.p.taxCode || '' }, { label: t('sales.customers.orders'), get: (r) => r.n }, { label: t('sales.customers.value'), get: (r) => r.value }, { label: t('rk.col.currency'), get: (r) => r.cur || '' }, { label: t('sales.customers.last'), get: (r) => r.last || '' }]} />
        <div className="relative ml-auto w-full sm:w-[280px]">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('sales.customers.search')} aria-label={t('sales.customers.search')} className="h-10 w-full rounded-full bg-[#f1f3f2] pl-9 pr-3 text-[13px] outline-none ring-1 ring-black/[.03] focus:ring-2 focus:ring-brand-300" />
        </div>
      </Reveal>
      <Reveal i={2} className="mt-4 overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]">
        <table className="w-full min-w-[680px] text-left text-[12.5px]">
          <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
            <tr>
              <SortTh col="customer" sort={sort} onSort={toggle}>
                {t('sales.order.customer')}
              </SortTh>
              <SortTh col="orders" sort={sort} onSort={toggle} right className="!px-3">
                {t('sales.customers.orders')}
              </SortTh>
              <SortTh col="value" sort={sort} onSort={toggle} right className="!px-3">
                {t('sales.customers.value')}
              </SortTh>
              <SortTh col="last" sort={sort} onSort={toggle}>
                {t('sales.customers.last')}
              </SortTh>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map(({ p, n, value, last, cur }) => (
              <tr key={p.id} onClick={() => setOpenId(p.id)} className="cursor-pointer border-t border-black/[.05] bg-white/60 transition hover:bg-white">
                <td className="px-4 py-2.5">
                  <span className="block font-semibold text-ink">{p.name}</span>
                  <span className="block text-[11px] text-ink-4">{p.code}</span>
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">{n || '—'}</td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{n ? fmtMoney(value, cur) : '—'}</td>
                <td className="px-4 py-2.5 text-ink-3">{last ? fmtDay(last) : <span className="rounded-md bg-black/[.05] px-2 py-0.5 text-ink-4">—</span>}</td>
                <td className="px-4 py-2.5 text-right">
                  {crm && (
                    <button type="button" onClick={(e) => (e.stopPropagation(), onNavigate('companies', { partner: p.id }))} className="inline-flex items-center gap-1.5 font-semibold text-brand-700 hover:underline">
                      <ExternalLink size={13} /> {t('sales.customers.openCrm')}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Reveal>
      <Drawer open={!!sel} onClose={() => setOpenId(null)} width={520} label={sel?.p.name || ''}>
        {sel && (
          <div className="p-5 pr-12">
            <p className="text-[12px] font-semibold text-ink-4">
              {sel.p.code}
              {sel.p.taxCode ? ` · ${t('sales.customers.tax')} ${sel.p.taxCode}` : ''}
            </p>
            <p className="mt-0.5 text-[19px] font-bold tracking-[-0.02em] text-ink">{sel.p.name}</p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {[
                [t('sales.customers.orders'), sel.n],
                [t('sales.customers.value'), sel.n ? fmtMoney(sel.value, sel.cur) : '—'],
                [t('sales.customers.avg'), sel.n ? fmtMoney(sel.value / sel.n, sel.cur) : '—'],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-soft px-3 py-2.5">
                  <p className="text-[10.5px] font-bold uppercase tracking-wide text-ink-4">{k}</p>
                  <p className="mt-0.5 truncate text-[14px] font-bold tabular-nums text-ink">{v}</p>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[12px] text-ink-3">{t('sales.customers.openOrders')}: <b>{sel.open}</b></p>
            {access.can('sales', 'orders', 'create') && (
              <Btn className="mt-3" icon={Plus} onClick={() => onNavigate('sales-orders', { create: Date.now(), company: sel.p.name })}>
                {t('sales.customers.newOrder')}
              </Btn>
            )}
            <p className="mb-1.5 mt-5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('sales.customers.recent')}</p>
            {selOrders.length === 0 && <p className="rounded-xl bg-soft px-3 py-3 text-[12.5px] text-ink-3">{t('sales.customers.noOrders')}</p>}
            <div className="space-y-1.5">
              {selOrders.slice(0, 8).map((o) => (
                <button key={o.id} type="button" onClick={() => onNavigate('sales-orders', { order: o.id })} className="flex w-full items-center gap-3 rounded-xl bg-white px-3 py-2.5 text-left ring-1 ring-black/[.04] hover:bg-soft">
                  <span className="min-w-0 flex-1 text-[12.5px]">
                    <b className="text-ink">{o.number}</b> <span className="text-ink-4">· {fmtDay(o.orderDate)}</span>
                  </span>
                  <Pill tone={ORDER_STATUS[o.status][1]}>{t(ORDER_STATUS[o.status][0])}</Pill>
                  <span className="w-[92px] text-right text-[12.5px] font-bold tabular-nums">{fmtMoney(totalsOf(o).total, o.currency)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
