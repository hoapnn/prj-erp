// Vendor bills recorded against purchase orders. Finance pays them from Payables; the paid amount comes back here.
import { ExternalLink, FileText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import { ExportBtn } from '../../../ui/reportKit';
import { Btn, Empty, PageHeader, Pill, Reveal, Segmented, cx } from '../../../ui/ui';
import '../messages.more';
import { BILL_STATUS, useBills, useToBase } from '../store';

export default function Bills({ onNavigate, params }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const toBase = useToBase();
  const bills = useBills();
  const [filter, setFilter] = useState('all');
  const [focus, setFocus] = useState(params?.bill || null);
  useEffect(() => setFocus(params?.bill || null), [params?.bill]);
  const owed = bills.reduce((s, b) => s + toBase(b.balance, b.currency), 0);
  const shown = bills.filter((b) => filter === 'all' || b.state === filter).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('procurement.name')}
        title={t('procurement.bills.title')}
        subtitle={t('procurement.bills.subtitle', { count: bills.length, owed: fmtMoney(owed, md.business.currency) })}
        actions={access.can('finance', 'payables') && <Btn variant="soft" icon={ExternalLink} onClick={() => onNavigate('finance-payables')}>{t('procurement.bills.inFinance')}</Btn>}
      />
      <Reveal className="mt-5 flex flex-wrap items-center gap-2">
        <div className="max-w-full overflow-x-auto"><Segmented size="sm" value={filter} onChange={setFilter} className="w-max bg-[#f1f3f2]" options={[{ value: 'all', label: t('procurement.all') }, ...Object.entries(BILL_STATUS).map(([k, [label]]) => ({ value: k, label: t(label) }))]} /></div>
        {access.can('procurement', 'reports', 'export') && <ExportBtn filename="vendor-bills.csv" rows={shown} columns={[{ label: t('procurement.bills.col.number'), get: (b) => b.number }, { label: t('procurement.bills.col.invoice'), get: (b) => b.vendorInvoice }, { label: t('procurement.bills.col.vendor'), get: (b) => b.vendorName }, { label: t('procurement.bills.col.po'), get: (b) => b.poNumber }, { label: t('procurement.bills.col.date'), get: (b) => b.date }, { label: t('procurement.bills.col.due'), get: (b) => b.dueDate }, { label: t('procurement.bills.col.status'), get: (b) => t(BILL_STATUS[b.state][0]) }, { label: t('rk.col.currency'), get: (b) => b.currency }, { label: t('procurement.bills.col.total'), get: (b) => b.total }, { label: t('procurement.bills.col.balance'), get: (b) => b.balance }]} />}
      </Reveal>
      <Reveal i={1} className="mt-4">
        {shown.length === 0 ? (
          <Empty icon={FileText} title={t('procurement.bills.empty')} text={t('procurement.bills.emptyText')} />
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]">
            <table className="w-full min-w-[780px] text-left text-[12.5px]">
              <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
                <tr>
                  {['number', 'invoice', 'vendor', 'po', 'date', 'due', 'status'].map((k) => <th key={k} className="px-4 py-3">{t(`procurement.bills.col.${k}`)}</th>)}
                  <th className="px-4 py-3 text-right">{t('procurement.bills.col.total')}</th>
                  <th className="px-4 py-3 text-right">{t('procurement.bills.col.balance')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((b) => (
                  <tr key={b.id} onClick={() => onNavigate('procurement-orders', { order: b.po })} className={cx('cursor-pointer border-t border-black/[.05] transition hover:bg-white', focus === b.id ? 'bg-brand-50' : 'bg-white/60')}>
                    <td className="px-4 py-2.5 font-semibold text-ink">{b.number}</td>
                    <td className="px-4 py-2.5 text-ink-3">{b.vendorInvoice}</td>
                    <td className="px-4 py-2.5 font-semibold text-ink">{b.vendorName}</td>
                    <td className="px-4 py-2.5 text-ink-3">{b.poNumber}</td>
                    <td className="px-4 py-2.5 text-ink-3">{fmtDay(b.date)}</td>
                    <td className={cx('px-4 py-2.5', b.state === 'overdue' ? 'font-semibold text-[#d64545]' : 'text-ink-3')}>{fmtDay(b.dueDate)}</td>
                    <td className="px-4 py-2.5"><Pill tone={BILL_STATUS[b.state][1]}>{t(BILL_STATUS[b.state][0])}</Pill></td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{fmtMoney(b.total, b.currency)}</td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums">{fmtMoney(b.balance, b.currency)}</td>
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
