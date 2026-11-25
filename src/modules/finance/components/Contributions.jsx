// What Finance adds to other modules' screens (through slots): the money side of a company in the CRM,
// and the invoice of a Sales order.
import { FileText, Receipt } from 'lucide-react';
import { fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import { Btn, Pill } from '../../../ui/ui';
import { INVOICE_STATUS, useFinanceActions, useFinanceAvailable, useInvoices, useToBase } from '../store';

export function PartnerFinance({ partner, onNavigate }) {
  const { t } = useI18n();
  const md = useMasterData();
  const toBase = useToBase();
  const all = useInvoices().filter((i) => i.company === partner.name && i.status !== 'void');
  if (!all.length) return <p className="px-2 text-[12.5px] text-ink-4">{t('finance.partner.empty')}</p>;
  const base = md.business.currency;
  const sum = (list, k) => list.reduce((s, i) => s + toBase(i[k], i.currency), 0);
  const issued = all.filter((i) => i.status === 'issued');
  const stats = [
    ['owed', sum(issued, 'balance'), false],
    ['overdue', sum(issued.filter((i) => i.late > 0), 'balance'), true],
    ['invoiced', sum(issued.filter((i) => i.issueDate.startsWith('2026')), 'total'), false],
  ];
  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        {stats.map(([k, v, warn]) => (
          <div key={k} className="rounded-xl bg-white px-3 py-2 ring-1 ring-black/[.04]">
            <p className="text-[11px] font-semibold text-ink-4">{t(`finance.partner.${k}`)}</p>
            <p className={`mt-0.5 text-[13.5px] font-bold tabular-nums ${warn && v > 0 ? 'text-[#d64545]' : 'text-ink'}`}>{fmtMoney(v, base)}</p>
          </div>
        ))}
      </div>
      <div className="mt-2 space-y-1">
        {all.map((i) => (
          <button key={i.id} type="button" onClick={() => onNavigate('finance-invoices', { invoice: i.id })} className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-[12.5px] hover:bg-soft">
            <span>
              <b className="text-ink">{i.number || t('finance.invoices.draftNumber')}</b> <span className="text-ink-4">· {fmtDay(i.issueDate)}</span>
            </span>
            <span className="flex items-center gap-2">
              <Pill tone={INVOICE_STATUS[i.state][1]}>{t(INVOICE_STATUS[i.state][0])}</Pill>
              <span className="font-bold tabular-nums">{fmtMoney(i.status === 'issued' ? i.balance : i.total, i.currency)}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function OrderInvoice({ order, onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const ok = useFinanceAvailable();
  const invoices = useInvoices().filter((i) => i.order === order.id && i.status !== 'void');
  const act = useFinanceActions();
  if (!ok || !access.can('finance', 'invoices', 'view')) return null;
  if (invoices.length)
    return (
      <div className="space-y-1.5">
        {invoices.map((i) => (
          <button key={i.id} type="button" onClick={() => onNavigate('finance-invoices', { invoice: i.id })} className="flex w-full items-center gap-2.5 rounded-xl bg-white px-3 py-2.5 text-left ring-1 ring-black/[.04] hover:ring-brand-200">
            <Receipt size={16} className="text-[#0f6b8a]" />
            <span className="min-w-0 flex-1 text-[12.5px] font-semibold text-ink">{i.number ? t('finance.order.invoice', { number: i.number, status: t(INVOICE_STATUS[i.state][0]) }) : t('finance.order.draft', { total: fmtMoney(i.total, i.currency) })}</span>
            <span className="text-[12px] font-bold tabular-nums">{fmtMoney(i.status === 'issued' ? i.balance : i.total, i.currency)}</span>
          </button>
        ))}
      </div>
    );
  if (order.status !== 'delivered' || !access.can('finance', 'invoices', 'create')) return null;
  return (
    <div className="rounded-xl bg-[#ecf6f8] px-3 py-3">
      <p className="text-[12px] text-[#0d5871]">{t('finance.order.hint')}</p>
      <Btn
        className="mt-2"
        icon={FileText}
        onClick={() => {
          const inv = act.fromOrder(order);
          onNavigate('finance-invoices', { invoice: inv.id });
        }}
      >
        {t('finance.order.create')}
      </Btn>
    </div>
  );
}
