import { ExternalLink } from 'lucide-react';
import { fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import { Btn, PageHeader, Pill, Reveal } from '../../../ui/ui';
import { totalsOf, useOrders } from '../store';

export default function Customers({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const orders = useOrders().filter((o) => o.status !== 'cancelled');
  const rows = md.partners
    .filter((p) => p.roles.includes('customer'))
    .map((p) => {
      const mine = orders.filter((o) => o.company === p.name);
      return { p, n: mine.length, value: mine.reduce((s, o) => s + totalsOf(o).net, 0), last: mine.map((o) => o.orderDate).sort().at(-1), cur: mine[0]?.currency };
    })
    .sort((a, b) => b.value - a.value || a.p.name.localeCompare(b.p.name));
  const crm = access.can('crm', 'companies');
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('sales.customers.eyebrow')} title={t('sales.customers.title')} subtitle={t('sales.customers.subtitle')} />
      <Reveal i={1} className="mt-5 overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]">
        <table className="w-full min-w-[680px] text-left text-[12.5px]">
          <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
            <tr>
              <th className="px-4 py-3">{t('sales.order.customer')}</th>
              <th className="px-3 py-3 text-right">{t('sales.customers.orders')}</th>
              <th className="px-3 py-3 text-right">{t('sales.customers.value')}</th>
              <th className="px-3 py-3">{t('sales.customers.last')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map(({ p, n, value, last, cur }) => (
              <tr key={p.id} className="border-t border-black/[.05] bg-white/60">
                <td className="px-4 py-2.5">
                  <span className="block font-semibold text-ink">{p.name}</span>
                  <span className="block text-[11px] text-ink-4">
                    {p.code}
                    {p.taxCode ? ` · MST ${p.taxCode}` : ''}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums">{n || '—'}</td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{n ? fmtMoney(value, cur) : '—'}</td>
                <td className="px-3 py-2.5 text-ink-3">{last ? fmtDay(last) : <Pill>—</Pill>}</td>
                <td className="px-3 py-2.5 text-right">
                  {crm && (
                    <Btn variant="ghost" icon={ExternalLink} onClick={() => onNavigate('companies', { partner: p.id })}>
                      {t('sales.customers.openCrm')}
                    </Btn>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Reveal>
    </div>
  );
}
