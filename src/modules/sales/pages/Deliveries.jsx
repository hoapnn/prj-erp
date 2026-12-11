import { Printer, Search, Truck } from 'lucide-react';
import { useState } from 'react';
import { stripAccents } from '../../../platform/clock';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData, useStore as usePlatform } from '../../../platform/store';
import { printHtml } from '../../../ui/print';
import { docHtml } from '../../../ui/printKit';
import { ExportBtn, SortTh, useSort } from '../../../ui/reportKit';
import { Btn, Empty, PageHeader, Pill, Reveal, Segmented } from '../../../ui/ui';
import '../messages.more';
import { useOrders, useSalesActions } from '../store';

/** The printable delivery note of one shipment */
export function deliveryNote({ o, d, org, partner, t }) {
  const rows = d.lines.map((x, i) => {
    const l = o.lines.find((y) => y.id === x.line) || {};
    return [String(i + 1), l.name || '', l.unit || '', String(x.qty)];
  });
  return docHtml({
    title: t('sales.deliveries.note'), number: d.number, date: fmtDay(d.date),
    org: { name: org?.name, sub: org?.domain },
    parties: [
      { label: t('sales.order.customer'), lines: [o.company, o.contactName, partner?.taxCode ? `${t('sales.customers.tax')} ${partner.taxCode}` : ''] },
      { label: t('sales.deliveries.to'), lines: [[o.address?.street, o.address?.province].filter(Boolean).join(', ') || '—', `${t('sales.deliveries.col.order')} ${o.number}`] },
    ],
    columns: [{ label: '#' }, { label: t('sales.reports.item') }, { label: t('sales.deliveries.unit') }, { label: t('sales.deliveries.qty'), right: true }],
    rows,
    notes: o.notes,
    signatures: [t('sales.deliveries.preparedBy'), t('sales.deliveries.deliveredBy'), t('sales.deliveries.receivedBy')],
  });
}

export default function Deliveries({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useSalesActions();
  const md = useMasterData();
  const { state } = usePlatform();
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const { sort, toggle, apply } = useSort();
  const all = useOrders().flatMap((o) => o.deliveries.map((d) => ({ o, d }))).sort((a, b) => b.d.date.localeCompare(a.d.date) || b.d.number.localeCompare(a.d.number));
  const shipped = all.filter((r) => r.d.status === 'shipped').length;
  const s = stripAccents(q.trim().toLowerCase());
  const filtered = all.filter(({ o, d }) => (status === 'all' || d.status === status) && (!s || stripAccents(`${d.number} ${o.number} ${o.company}`.toLowerCase()).includes(s)));
  const rows = apply(filtered, {
    number: (r) => r.d.number,
    order: (r) => r.o.number,
    customer: (r) => r.o.company,
    date: (r) => r.d.date,
    items: (r) => r.d.lines.reduce((n, x) => n + x.qty, 0),
    status: (r) => r.d.status,
  });
  const cols = [
    { label: t('sales.deliveries.col.number'), get: (r) => r.d.number },
    { label: t('sales.deliveries.col.order'), get: (r) => r.o.number },
    { label: t('sales.deliveries.col.customer'), get: (r) => r.o.company },
    { label: t('sales.deliveries.col.date'), get: (r) => r.d.date },
    { label: t('sales.deliveries.col.items'), get: (r) => r.d.lines.reduce((n, x) => n + x.qty, 0) },
    { label: t('sales.deliveries.col.status'), get: (r) => t(`sales.status.${r.d.status}`) },
  ];
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('sales.deliveries.eyebrow')} title={t('sales.deliveries.title')} subtitle={t('sales.deliveries.subtitle', { shipped, delivered: all.length - shipped })} />
      <Reveal i={1} className="mt-5 flex flex-wrap items-center gap-2">
        <Segmented size="sm" value={status} onChange={setStatus} className="bg-[#f1f3f2]" options={[{ value: 'all', label: t('sales.deliveries.all') }, { value: 'shipped', label: `${t('sales.status.shipped')} ${shipped}` }, { value: 'delivered', label: `${t('sales.status.delivered')} ${all.length - shipped}` }]} />
        <ExportBtn filename="sales-deliveries.csv" rows={rows} columns={cols} />
        <div className="relative ml-auto w-full sm:w-[280px]">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('sales.deliveries.search')} aria-label={t('sales.deliveries.search')} className="h-10 w-full rounded-full bg-[#f1f3f2] pl-9 pr-3 text-[13px] outline-none ring-1 ring-black/[.03] focus:ring-2 focus:ring-brand-300" />
        </div>
      </Reveal>
      <Reveal i={2} className="mt-4">
        {rows.length === 0 ? (
          <Empty icon={Truck} title={t('sales.deliveries.empty')} text="" />
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]">
            <table className="w-full min-w-[760px] text-left text-[12.5px]">
              <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
                <tr>
                  {['number', 'order', 'customer', 'date', 'items', 'status'].map((k) => (
                    <SortTh key={k} col={k} sort={sort} onSort={toggle}>
                      {t(`sales.deliveries.col.${k}`)}
                    </SortTh>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map(({ o, d }) => (
                  <tr key={d.id} className="border-t border-black/[.05] bg-white/60">
                    <td className="px-4 py-2.5 font-semibold text-ink">{d.number}</td>
                    <td className="px-4 py-2.5">
                      <button type="button" onClick={() => onNavigate('sales-orders', { order: o.id })} className="font-semibold text-brand-700 hover:underline">
                        {o.number}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 text-ink-2">{o.company}</td>
                    <td className="px-4 py-2.5 text-ink-3">{fmtDay(d.date)}</td>
                    <td className="px-4 py-2.5 tabular-nums">{d.lines.reduce((n, x) => n + x.qty, 0).toLocaleString('en-US')}</td>
                    <td className="px-4 py-2.5">
                      <Pill tone={d.status === 'delivered' ? 'green' : 'violet'}>{t(`sales.status.${d.status}`)}</Pill>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-1.5">
                        <Btn variant="soft" icon={Printer} aria-label={`${t('sales.deliveries.print')} ${d.number}`} title={t('sales.deliveries.print')} onClick={() => printHtml(deliveryNote({ o, d, org: state.erp.org, partner: md.partnerByName(o.company), t }))} />
                        {d.status === 'shipped' && access.can('sales', 'deliveries', 'edit') && (
                          <Btn variant="soft" onClick={() => act.delivered(o.id, d.id)}>
                            {t('sales.order.markDelivered')}
                          </Btn>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Reveal>
    </div>
  );
}
