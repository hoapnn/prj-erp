// Invoice panel: lines, what's been paid and what's left, payments, and the next step.
import { Ban, Banknote, ExternalLink, FileCheck2, Pencil, Printer, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useMasterData, useStore as usePlatform } from '../../../platform/store';
import Drawer from '../../../ui/Drawer';
import { LinesEditor, TotalsBox } from '../../../ui/LinesEditor';
import { esc, printHtml } from '../../../ui/print';
import { Btn, Field, Pill, inputCls } from '../../../ui/ui';
import { INVOICE_STATUS, useFinanceActions } from '../store';

function invoiceHtml(i, org, partner, t) {
  const x = i.totals;
  const rows = i.lines.map((l, n) => `<tr><td>${n + 1}</td><td>${esc(l.name)}<br><small>per ${esc(l.unit)}</small></td><td class=r>${l.qty}</td><td class=r>${fmtMoney(l.price, i.currency)}</td><td class=r>${l.discount ? `${l.discount}%` : ''}</td><td class=r>${l.vat === 'exempt' ? 'Exempt' : `${l.vat}%`}</td><td class=r>${fmtMoney(l.qty * l.price * (1 - (l.discount || 0) / 100), i.currency)}</td></tr>`).join('');
  return `<!doctype html><html><head><meta charset=utf-8><title>${esc(i.number || 'Draft invoice')}</title><style>@page{size:A4;margin:16mm}body{font:12px/1.5 system-ui,sans-serif;color:#121614}h1{font-size:20px;margin:0}table{width:100%;border-collapse:collapse;margin-top:16px}th{text-align:left;font-size:10px;text-transform:uppercase;color:#6f7572;border-bottom:1px solid #ccc;padding:6px 4px}td{padding:6px 4px;border-bottom:1px solid #eee;vertical-align:top}.r{text-align:right}.t{margin-left:auto;width:280px;margin-top:10px}.t div{display:flex;justify-content:space-between}.g{font-weight:700;font-size:14px;border-top:2px solid #121614;margin-top:4px;padding-top:4px}.d{color:#b3261e;font-weight:700}${i.status === 'draft' ? 'body:before{content:"DRAFT";position:fixed;top:40%;left:25%;font-size:110px;color:rgba(0,0,0,.06);transform:rotate(-20deg)}' : ''}</style></head><body>
  <div style="display:flex;justify-content:space-between;border-bottom:2px solid #121614;padding-bottom:10px"><div><h1>Invoice</h1>${esc(i.number || 'Draft')} · ${fmtDay(i.issueDate)}${i.orderNumber ? ` · order ${esc(i.orderNumber)}` : ''}</div><div style="text-align:right"><b>${esc(org.name)}</b><br>${esc(org.domain || '')}</div></div>
  <p><b>Bill to: ${esc(i.company)}</b>${partner ? ` (${esc(partner.code)}${partner.taxCode ? ` · MST ${esc(partner.taxCode)}` : ''})` : ''}${partner?.address?.province ? `<br>${esc([partner.address.street, partner.address.ward, partner.address.province].filter(Boolean).join(', '))}` : ''}${i.contactName ? `<br>Attn: ${esc(i.contactName)}` : ''}</p>
  <table><thead><tr><th>#</th><th>Item</th><th class=r>Qty</th><th class=r>Unit price</th><th class=r>Disc.</th><th class=r>VAT</th><th class=r>Amount</th></tr></thead><tbody>${rows}</tbody></table>
  <div class=t><div><span>Subtotal</span><span>${fmtMoney(x.net, i.currency)}</span></div><div><span>VAT</span><span>${fmtMoney(x.vat, i.currency)}</span></div><div class=g><span>Total</span><span>${fmtMoney(i.total, i.currency)}</span></div>${i.paid ? `<div><span>Paid</span><span>${fmtMoney(i.paid, i.currency)}</span></div><div class=d><span>${esc(t('finance.invoice.balance'))}</span><span>${fmtMoney(i.balance, i.currency)}</span></div>` : ''}</div>
  <p>Payment due by <b>${fmtDay(i.dueDate)}</b>.${i.notes ? `<br>${esc(i.notes)}` : ''}</p></body></html>`;
}

export default function InvoiceDrawer({ invoice: i, onClose, onEdit, onPay, onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useFinanceActions();
  const md = useMasterData();
  const { state } = usePlatform();
  const [voiding, setVoiding] = useState(null);
  if (!i) return <Drawer open={false} onClose={onClose} />;
  const can = (r, a) => access.can('finance', r, a);
  const [label, tone] = INVOICE_STATUS[i.state];
  const partner = md.partnerByName(i.company);
  return (
    <Drawer open onClose={onClose} width={620} label={i.number || t('finance.invoices.draftNumber')}>
      <div className="p-5 pr-12">
        <p className="text-[12px] font-semibold text-ink-4">{i.company}</p>
        <p className="mt-0.5 text-[19px] font-bold tracking-[-0.02em] text-ink">{i.number || t('finance.invoices.draftNumber')}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-ink-3">
          <Pill tone={tone}>{t(label)}</Pill>
          <span>
            {fmtDay(i.issueDate)} · {i.late > 0 ? <b className="text-[#d64545]">{t('finance.invoice.late', { days: i.late })}</b> : t('finance.invoice.dueIn', { date: fmtDay(i.dueDate) })}
            {i.owner && ` · ${t('finance.invoice.rep')} ${personById(i.owner)?.name || i.owner}`}
          </span>
        </div>
        {i.status === 'draft' && <p className="mt-1.5 text-[12px] text-ink-4">{t('finance.invoice.draftHint')}</p>}
        {i.status === 'void' && <p className="mt-1.5 text-[12px] text-ink-4">{t('finance.invoice.voided', { reason: i.voidReason || '—' })}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {i.status === 'draft' && can('invoices', 'edit') && (
            <>
              <Btn variant="soft" icon={Pencil} onClick={onEdit}>
                {t('common.actions.edit')}
              </Btn>
              <Btn icon={FileCheck2} onClick={() => act.issue(i.id)}>
                {t('finance.invoice.issue')}
              </Btn>
            </>
          )}
          {i.status === 'issued' && i.balance > 0 && can('payments', 'create') && (
            <Btn icon={Banknote} onClick={onPay}>
              {t('finance.recordPayment')}
            </Btn>
          )}
          <Btn variant="soft" icon={Printer} onClick={() => printHtml(invoiceHtml(i, state.erp.org, partner, t))}>
            {t('finance.invoice.print')}
          </Btn>
          {i.order && access.can('sales', 'orders') && (
            <Btn variant="soft" icon={ExternalLink} onClick={() => onNavigate('sales-orders', { order: i.order })}>
              {t('finance.invoice.order')}
            </Btn>
          )}
          {i.status === 'issued' && i.paid === 0 && can('invoices', 'delete') && (
            <Btn variant="ghost" icon={Ban} onClick={() => setVoiding('')}>
              {t('finance.invoice.void')}
            </Btn>
          )}
          {i.status === 'draft' && can('invoices', 'delete') && (
            <Btn
              variant="ghost"
              icon={Trash2}
              onClick={() => {
                act.remove(i.id);
                onClose();
              }}
            >
              {t('finance.invoice.delete')}
            </Btn>
          )}
        </div>
        {voiding != null && (
          <div className="mt-3 flex items-end gap-2 rounded-xl bg-[#fdecea] p-3">
            <div className="flex-1">
              <Field label={t('finance.invoice.voidReason')}>
                <input autoFocus value={voiding} onChange={(e) => setVoiding(e.target.value)} className={inputCls} />
              </Field>
            </div>
            <Btn
              disabled={!voiding.trim()}
              onClick={() => {
                act.void(i.id, voiding.trim());
                setVoiding(null);
              }}
            >
              {t('finance.invoice.void')}
            </Btn>
            <Btn variant="ghost" onClick={() => setVoiding(null)}>
              {t('common.actions.cancel')}
            </Btn>
          </div>
        )}
      </div>
      <div className="space-y-4 px-5 pb-6">
        <LinesEditor lines={i.lines} onChange={() => {}} currency={i.currency} editable={false} />
        <div className="ml-auto max-w-[300px] space-y-2">
          <TotalsBox lines={i.lines} currency={i.currency} />
          {i.status === 'issued' && (
            <div className="space-y-1 rounded-xl bg-white px-3.5 py-2.5 text-[12.5px] ring-1 ring-black/[.04]">
              <div className="flex justify-between text-ink-3">
                <span>{t('finance.invoice.paid')}</span>
                <span className="tabular-nums">{fmtMoney(i.paid, i.currency)}</span>
              </div>
              <div className="flex justify-between font-bold text-ink">
                <span>{t('finance.invoice.balance')}</span>
                <span className={i.late > 0 ? 'tabular-nums text-[#d64545]' : 'tabular-nums'}>{fmtMoney(i.balance, i.currency)}</span>
              </div>
            </div>
          )}
        </div>
        {i.status !== 'draft' && (
          <div>
            <p className="mb-1.5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('finance.invoice.payments')}</p>
            {i.payments.length === 0 && <p className="rounded-xl bg-soft px-3 py-3 text-[12.5px] text-ink-3">{t('finance.invoice.noPayments')}</p>}
            <div className="space-y-1.5">
              {i.payments.map((p) => (
                <div key={p.id} className="flex items-center gap-3 rounded-xl bg-white px-3 py-2.5 ring-1 ring-black/[.04]">
                  <Banknote size={16} className="text-ink-3" />
                  <span className="min-w-0 flex-1 text-[12.5px]">
                    <b className="text-ink">{p.number}</b>{' '}
                    <span className="text-ink-4">
                      · {fmtDay(p.date)} · {t(`finance.method.${p.method}`)}
                      {p.ref && ` · ${p.ref}`}
                    </span>
                  </span>
                  <span className="text-[12.5px] font-bold tabular-nums">{fmtMoney(p.amount, p.currency)}</span>
                  {can('payments', 'delete') && (
                    <button type="button" onClick={() => act.removePayment(p.id)} className="grid h-7 w-7 place-items-center rounded-full text-ink-4 hover:bg-soft hover:text-[#d64545]" aria-label={`Delete ${p.number}`}>
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
        {i.notes && <p className="whitespace-pre-wrap rounded-xl bg-soft px-3 py-2.5 text-[12.5px] text-ink-2">{i.notes}</p>}
      </div>
    </Drawer>
  );
}
