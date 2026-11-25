// The Finance top bar, built like the CRM's: waffle, date, search, notifications, new invoice.
import { Calendar, ChevronRight, Menu, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { stripAccents } from '../../../platform/clock';
import { TODAY_ISO, fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { cx } from '../../../ui/ui';
import { useInvoices } from '../store';

export default function Topbar({ onNavigate, onMenu, slots = {} }) {
  const { t } = useI18n();
  const access = useAccess();
  const invoices = useInvoices();
  const [q, setQ] = useState('');
  const s = stripAccents(q.trim().toLowerCase());
  const hits = s.length < 2 ? [] : invoices.filter((o) => stripAccents(`${o.number || ''} ${o.orderNumber || ''} ${o.company}`.toLowerCase()).includes(s)).slice(0, 7);
  const chip = 'shadow-[0_1px_2px_rgba(16,24,20,.05),0_4px_14px_-6px_rgba(16,24,20,.12)]';
  return (
    <header className="relative z-40 flex h-[66px] shrink-0 items-center gap-2 px-4 pt-1.5 sm:px-5">
      <button onClick={onMenu} className="grid h-9 w-9 place-items-center rounded-full bg-white text-ink shadow-chip md:hidden" aria-label="Open menu">
        <Menu size={17} />
      </button>
      {slots.waffle}
      <button onClick={() => onNavigate('finance-payments')} className={cx('group flex h-[34px] items-center gap-2 rounded-full bg-white pl-3 pr-2.5 text-[12.5px] font-semibold text-ink transition hover:shadow-chip', chip)}>
        <Calendar size={14} className="text-ink-3" />
        <span>{fmtDay(TODAY_ISO)}</span>
        <ChevronRight size={13} className="text-ink-4 transition group-hover:translate-x-0.5" />
      </button>
      <div className="flex-1" />
      <div className="relative hidden sm:block">
        <Search size={14} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-3" />
        <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setQ('')} placeholder={t('finance.search')} aria-label={t('finance.search')} className="h-[39px] w-[min(400px,36vw)] rounded-full bg-[#f1f3f2] pl-10 pr-4 text-[12.5px] outline-none ring-1 ring-black/[.03] placeholder:text-ink-4 focus:bg-white focus:ring-2 focus:ring-brand-300" />
        {hits.length > 0 && (
          <div className="absolute left-0 right-0 top-[calc(100%+6px)] rounded-2xl bg-white p-1.5 shadow-pop">
            {hits.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => {
                  setQ('');
                  onNavigate('finance-invoices', { invoice: o.id });
                }}
                className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left hover:bg-soft"
              >
                <span className="min-w-0 truncate text-[12.5px]">
                  <b className="text-ink">{o.number || t('finance.invoices.draftNumber')}</b> <span className="text-ink-3">{o.company}</span>
                </span>
                <span className="shrink-0 text-[11.5px] tabular-nums text-ink-4">{fmtMoney(o.balance, o.currency)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {slots.bell}
      {access.can('finance', 'invoices', 'create') && (
        <button
          onClick={() => onNavigate('finance-invoices', { create: Date.now() })}
          className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-b from-brand-600 to-brand-800 text-white shadow-[0_8px_18px_-6px_rgb(var(--b-700)/.7),inset_0_1px_0_rgba(255,255,255,.2)] transition hover:brightness-110"
          aria-label={t('finance.newInvoice')}
          title={t('finance.newInvoice')}
        >
          <Plus size={18} strokeWidth={2.4} />
        </button>
      )}
    </header>
  );
}
