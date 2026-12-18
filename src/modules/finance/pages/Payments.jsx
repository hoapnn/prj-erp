import { Banknote, Search } from 'lucide-react';
import { useState } from 'react';
import { TODAY_ISO, fmtDay, fmtMoney } from '../../../platform/format';
import { stripAccents } from '../../../platform/clock';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useMasterData } from '../../../platform/store';
import { ExportBtn, SortTh, useSort } from '../../../ui/reportKit';
import { Btn, Empty, PageHeader, Reveal } from '../../../ui/ui';
import PaymentModal from '../components/PaymentModal';
import '../messages.more';
import { useFinance, useToBase } from '../store';

export default function Payments({ onNavigate, params }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const toBase = useToBase();
  const payments = useFinance((s) => s.payments);
  const invoices = useFinance((s) => s.invoices);
  const [q, setQ] = useState('');
  const { sort, toggle, apply } = useSort();
  const [pay, setPay] = useState(params?.record ? '' : null);
  const s = stripAccents(q.trim().toLowerCase());
  const num = (id) => invoices.find((i) => i.id === id)?.number || '—';
  const filtered = payments.filter((p) => !s || stripAccents(`${p.number} ${p.company} ${num(p.invoice)} ${p.ref}`.toLowerCase()).includes(s)).sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number));
  const shown = apply(filtered, { number: (p) => p.number, date: (p) => p.date, customer: (p) => p.company, invoice: (p) => num(p.invoice), method: (p) => p.method, amount: (p) => toBase(p.amount, p.currency), by: (p) => personById(p.by)?.name || '' });
  const month = payments.filter((p) => p.date.startsWith(TODAY_ISO.slice(0, 7))).reduce((x, p) => x + toBase(p.amount, p.currency), 0);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('finance.payments.eyebrow')} title={t('finance.payments.title')} subtitle={t('finance.payments.subtitle', { count: payments.length, sum: fmtMoney(month, md.business.currency) })} actions={access.can('finance', 'payments', 'create') && <Btn icon={Banknote} onClick={() => setPay('')}>{t('finance.recordPayment')}</Btn>} />
      <Reveal i={1} className="mt-5 flex flex-wrap items-center gap-2">
        <ExportBtn filename="payments.csv" rows={shown} columns={[{ label: t('finance.payments.col.number'), get: (p) => p.number }, { label: t('finance.payments.col.date'), get: (p) => p.date }, { label: t('finance.payments.col.customer'), get: (p) => p.company }, { label: t('finance.payments.col.invoice'), get: (p) => num(p.invoice) }, { label: t('finance.payments.col.method'), get: (p) => t(`finance.method.${p.method}`) }, { label: t('rk.col.currency'), get: (p) => p.currency }, { label: t('finance.payments.col.amount'), get: (p) => p.amount }, { label: t('finance.payments.col.by'), get: (p) => personById(p.by)?.name || '' }]} />
        <div className="relative ml-auto w-full sm:w-[280px]">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('finance.search')} aria-label={t('finance.search')} className="h-10 w-full rounded-full bg-[#f1f3f2] pl-9 pr-3 text-[13px] outline-none ring-1 ring-black/[.03] focus:ring-2 focus:ring-brand-300" />
        </div>
      </Reveal>
      <Reveal i={2} className="mt-4">
        {shown.length === 0 ? (
          <Empty icon={Banknote} title={t('finance.payments.empty')} text="" />
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]">
            <table className="w-full min-w-[760px] text-left text-[12.5px]">
              <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
                <tr>
                  {['number', 'date', 'customer', 'invoice', 'method'].map((k) => (
                    <SortTh key={k} col={k} sort={sort} onSort={toggle}>
                      {t(`finance.payments.col.${k}`)}
                    </SortTh>
                  ))}
                  <SortTh col="amount" sort={sort} onSort={toggle} right>
                    {t('finance.payments.col.amount')}
                  </SortTh>
                  <SortTh col="by" sort={sort} onSort={toggle}>
                    {t('finance.payments.col.by')}
                  </SortTh>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id} onClick={() => onNavigate('finance-invoices', { invoice: p.invoice })} className="cursor-pointer border-t border-black/[.05] bg-white/60 transition hover:bg-white">
                    <td className="px-4 py-2.5 font-semibold text-ink">{p.number}</td>
                    <td className="px-4 py-2.5 text-ink-3">{fmtDay(p.date)}</td>
                    <td className="px-4 py-2.5 font-semibold text-ink">{p.company}</td>
                    <td className="px-4 py-2.5 text-ink-3">{num(p.invoice)}</td>
                    <td className="px-4 py-2.5 text-ink-3">
                      {t(`finance.method.${p.method}`)}
                      {p.ref && <span className="block text-[11px] text-ink-4">{p.ref}</span>}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums">{fmtMoney(p.amount, p.currency)}</td>
                    <td className="px-4 py-2.5 text-ink-3">{personById(p.by)?.name || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Reveal>
      <PaymentModal open={pay != null} onClose={() => setPay(null)} invoiceId={pay} />
    </div>
  );
}
