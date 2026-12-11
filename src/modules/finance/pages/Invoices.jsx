import { FileText, Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { stripAccents } from '../../../platform/clock';
import { fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { ExportBtn, SortTh, useSort } from '../../../ui/reportKit';
import { Btn, Empty, PageHeader, Pill, Reveal, Segmented, cx } from '../../../ui/ui';
import '../messages.more';
import InvoiceDrawer from '../components/InvoiceDrawer';
import InvoiceEditor from '../components/InvoiceEditor';
import PaymentModal from '../components/PaymentModal';
import { INVOICE_STATUS, useInvoices } from '../store';

const SORT = { number: (i) => i.number || '', customer: (i) => i.company, issued: (i) => i.issueDate, due: (i) => i.dueDate, status: (i) => i.state, total: (i) => i.total, balance: (i) => (i.status === 'issued' ? i.balance : null) };

export default function Invoices({ onNavigate, params }) {
  const { t } = useI18n();
  const access = useAccess();
  const invoices = useInvoices();
  const [status, setStatus] = useState(params?.status || 'all');
  const [q, setQ] = useState(params?.q || '');
  const [openId, setOpenId] = useState(params?.invoice || null);
  const [edit, setEdit] = useState(null); // { invoice } | {}
  const { sort, toggle, apply } = useSort();
  const [pay, setPay] = useState(null); // invoice id
  useEffect(() => {
    if (params?.invoice) setOpenId(params.invoice);
    if (params?.create) setEdit({});
    if (params?.q != null) setQ(params.q);
    if (params?.status) setStatus(params.status);
  }, [params]);
  const s = stripAccents(q.trim().toLowerCase());
  const filtered = invoices
    .filter((i) => (status === 'all' || i.state === status) && (!s || stripAccents(`${i.number || ''} ${i.orderNumber || ''} ${i.company} ${i.contactName || ''}`.toLowerCase()).includes(s)))
    .sort((a, b) => (a.status === 'draft') - (b.status === 'draft') || b.issueDate.localeCompare(a.issueDate) || String(b.number).localeCompare(String(a.number)));
  const shown = apply(filtered, SORT);
  const open = invoices.find((i) => i.id === openId) || null;
  const counts = Object.fromEntries(Object.keys(INVOICE_STATUS).map((k) => [k, invoices.filter((i) => i.state === k).length]));

  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('finance.invoices.eyebrow')} title={t('finance.invoices.title')} subtitle={t('finance.invoices.subtitle', { count: invoices.length })} actions={access.can('finance', 'invoices', 'create') && <Btn icon={Plus} onClick={() => setEdit({})}>{t('finance.newInvoice')}</Btn>} />
      <Reveal i={1} className="mt-5 flex flex-wrap items-center gap-2">
        <Segmented size="sm" value={status} onChange={setStatus} className="bg-[#f1f3f2]" options={[{ value: 'all', label: t('finance.invoices.all') }, ...Object.entries(INVOICE_STATUS).filter(([k]) => counts[k] || k === status).map(([k, [label]]) => ({ value: k, label: `${t(label)} ${counts[k]}` }))]} />
        {access.can('finance', 'invoices', 'view') && (
          <ExportBtn
            filename="invoices.csv"
            rows={shown}
            columns={[
              { label: t('finance.invoices.col.number'), get: (i) => i.number || '' },
              { label: t('finance.invoices.col.customer'), get: (i) => i.company },
              { label: t('finance.invoices.col.issued'), get: (i) => i.issueDate },
              { label: t('finance.invoices.col.due'), get: (i) => i.dueDate },
              { label: t('finance.invoices.col.status'), get: (i) => t(INVOICE_STATUS[i.state][0]) },
              { label: t('rk.col.currency'), get: (i) => i.currency },
              { label: t('rk.col.net'), get: (i) => i.totals.net },
              { label: t('rk.col.vat'), get: (i) => i.totals.vat },
              { label: t('finance.invoices.col.total'), get: (i) => i.total },
              { label: t('finance.invoices.col.balance'), get: (i) => (i.status === 'issued' ? i.balance : '') },
            ]}
          />
        )}
        <div className="relative ml-auto w-full sm:w-[280px]">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('finance.search')} aria-label={t('finance.search')} className="h-10 w-full rounded-full bg-[#f1f3f2] pl-9 pr-3 text-[13px] outline-none ring-1 ring-black/[.03] focus:ring-2 focus:ring-brand-300" />
        </div>
      </Reveal>
      <Reveal i={2} className="mt-4">
        {shown.length === 0 ? (
          <Empty icon={FileText} title={t('finance.invoices.empty')} text={t('finance.invoices.emptyText')} />
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]">
            <table className="w-full min-w-[780px] text-left text-[12.5px]">
              <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
                <tr>
                  {['number', 'customer', 'issued', 'due', 'status'].map((k) => (
                    <SortTh key={k} col={k} sort={sort} onSort={toggle}>
                      {t(`finance.invoices.col.${k}`)}
                    </SortTh>
                  ))}
                  <SortTh col="total" sort={sort} onSort={toggle} right>
                    {t('finance.invoices.col.total')}
                  </SortTh>
                  <SortTh col="balance" sort={sort} onSort={toggle} right>
                    {t('finance.invoices.col.balance')}
                  </SortTh>
                </tr>
              </thead>
              <tbody>
                {shown.map((i) => (
                  <tr key={i.id} onClick={() => setOpenId(i.id)} className="cursor-pointer border-t border-black/[.05] bg-white/60 transition hover:bg-white">
                    <td className="px-4 py-2.5">
                      <span className="block font-semibold text-ink">{i.number || t('finance.invoices.draftNumber')}</span>
                      {i.orderNumber && <span className="block text-[11px] text-ink-4">{i.orderNumber}</span>}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="block font-semibold text-ink">{i.company}</span>
                      <span className="block text-[11px] text-ink-4">{i.contactName}</span>
                    </td>
                    <td className="px-4 py-2.5 text-ink-3">{fmtDay(i.issueDate)}</td>
                    <td className={cx('px-4 py-2.5', i.late > 0 ? 'font-semibold text-[#d64545]' : 'text-ink-3')}>{fmtDay(i.dueDate)}</td>
                    <td className="px-4 py-2.5">
                      <Pill tone={INVOICE_STATUS[i.state][1]}>{t(INVOICE_STATUS[i.state][0])}</Pill>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-ink-3">{fmtMoney(i.total, i.currency)}</td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums">{i.status === 'issued' ? fmtMoney(i.balance, i.currency) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Reveal>
      <InvoiceDrawer invoice={open} onClose={() => setOpenId(null)} onEdit={() => setEdit({ invoice: open })} onPay={() => setPay(open.id)} onNavigate={onNavigate} />
      <InvoiceEditor open={!!edit} onClose={() => setEdit(null)} invoice={edit?.invoice} onCreated={(i) => setOpenId(i.id)} />
      <PaymentModal open={!!pay} onClose={() => setPay(null)} invoiceId={pay} />
    </div>
  );
}
