import { Truck } from 'lucide-react';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { Btn, Empty, PageHeader, Pill, Reveal } from '../../../ui/ui';
import { useOrders, useSalesActions } from '../store';

export default function Deliveries({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useSalesActions();
  const rows = useOrders().flatMap((o) => o.deliveries.map((d) => ({ o, d }))).sort((a, b) => b.d.date.localeCompare(a.d.date) || b.d.number.localeCompare(a.d.number));
  const shipped = rows.filter((r) => r.d.status === 'shipped').length;
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('sales.deliveries.eyebrow')} title={t('sales.deliveries.title')} subtitle={t('sales.deliveries.subtitle', { shipped, delivered: rows.length - shipped })} />
      <Reveal i={1} className="mt-5">
        {rows.length === 0 ? (
          <Empty icon={Truck} title={t('sales.deliveries.empty')} text="" />
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]">
            <table className="w-full min-w-[680px] text-left text-[12.5px]">
              <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
                <tr>
                  {['number', 'order', 'customer', 'date', 'items', 'status'].map((k) => (
                    <th key={k} className="px-4 py-3">
                      {t(`sales.deliveries.col.${k}`)}
                    </th>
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
                    <td className="px-4 py-2.5 tabular-nums">{d.lines.reduce((s, x) => s + x.qty, 0).toLocaleString('en-US')}</td>
                    <td className="px-4 py-2.5">
                      <Pill tone={d.status === 'delivered' ? 'green' : 'violet'}>{t(`sales.status.${d.status}`)}</Pill>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {d.status === 'shipped' && access.can('sales', 'deliveries', 'edit') && (
                        <Btn variant="soft" onClick={() => act.delivered(o.id, d.id)}>
                          {t('sales.order.markDelivered')}
                        </Btn>
                      )}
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
