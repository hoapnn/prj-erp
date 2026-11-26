// Purchase order panel: lines with what's been received and billed, receipts, bills and the next step.
import { Ban, Check, CheckCircle2, FileText, PackageCheck, Pencil, Printer, RotateCcw, Send, Trash2, X } from 'lucide-react';
import { fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useApprovals, useMasterData, useStore as usePlatform } from '../../../platform/store';
import Drawer from '../../../ui/Drawer';
import { LinesEditor, TotalsBox } from '../../../ui/LinesEditor';
import { esc, printHtml } from '../../../ui/print';
import { Btn, Pill } from '../../../ui/ui';
import { BILL_STATUS, PO_STATUS, billState, openQty, poState, poTotals, unbilledQty, useProc, useProcActions } from '../store';

function poHtml(o, org, vendor) {
  const x = poTotals(o);
  const rows = o.lines.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.name)}<br><small>per ${esc(l.unit)}</small></td><td class=r>${l.qty}</td><td class=r>${fmtMoney(l.price, o.currency)}</td><td class=r>${l.vat === 'exempt' ? 'Exempt' : `${l.vat}%`}</td><td class=r>${fmtMoney(l.qty * l.price * (1 - (l.discount || 0) / 100), o.currency)}</td></tr>`).join('');
  return `<!doctype html><html><head><meta charset=utf-8><title>${esc(o.number)}</title><style>@page{size:A4;margin:16mm}body{font:12px/1.5 system-ui,sans-serif;color:#121614}h1{font-size:20px;margin:0}table{width:100%;border-collapse:collapse;margin-top:16px}th{text-align:left;font-size:10px;text-transform:uppercase;color:#6f7572;border-bottom:1px solid #ccc;padding:6px 4px}td{padding:6px 4px;border-bottom:1px solid #eee;vertical-align:top}.r{text-align:right}.t{margin-left:auto;width:260px;margin-top:10px}.t div{display:flex;justify-content:space-between}.g{font-weight:700;font-size:14px;border-top:2px solid #121614;margin-top:4px;padding-top:4px}</style></head><body>
  <div style="display:flex;justify-content:space-between;border-bottom:2px solid #121614;padding-bottom:10px"><div><h1>Purchase order</h1>${esc(o.number)} · ${fmtDay(o.orderDate)}</div><div style="text-align:right"><b>${esc(org.name)}</b><br>${esc(org.domain || '')}</div></div>
  <p>To <b>${esc(o.vendorName)}</b>${vendor ? ` (${esc(vendor.code)}${vendor.taxCode ? ` · MST ${esc(vendor.taxCode)}` : ''})` : ''}<br>Deliver by ${fmtDay(o.expectedDate)}</p>
  <table><thead><tr><th>#</th><th>Item</th><th class=r>Qty</th><th class=r>Unit price</th><th class=r>VAT</th><th class=r>Amount</th></tr></thead><tbody>${rows}</tbody></table>
  <div class=t><div><span>Subtotal</span><span>${fmtMoney(x.net, o.currency)}</span></div><div><span>VAT</span><span>${fmtMoney(x.vat, o.currency)}</span></div><div class=g><span>Total</span><span>${fmtMoney(x.total, o.currency)}</span></div></div>${o.notes ? `<p>${esc(o.notes)}</p>` : ''}</body></html>`;
}

export default function PoDrawer({ order: o, onClose, onEdit, onReceive, onBill, onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useProcActions();
  const approvals = useApprovals();
  const md = useMasterData();
  const { state } = usePlatform();
  const bills = useProc((s) => s.bills);
  const requests = useProc((s) => s.requests);
  const warehouses = useProc((s) => s.catalog.warehouses);
  if (!o) return <Drawer open={false} onClose={onClose} />;
  const can = (r, a) => access.can('procurement', r, a);
  const st = poState(o);
  const [label, tone] = PO_STATUS[st];
  const ap = approvals.list.find((a) => a.id === `ap-proc-${o.id}` && a.status === 'pending');
  const decide = o.status === 'pending' && ap && approvals.canDecide(ap);
  const mine = bills.filter((b) => b.po === o.id).map(billState);
  const left = o.lines.reduce((s, l) => s + openQty(l), 0);
  const toBill = o.lines.reduce((s, l) => s + unbilledQty(l), 0);
  const req = o.request && requests.find((r) => r.id === o.request);
  const whName = (id) => warehouses.find((w) => w.id === id)?.name || '';
  const approver = o.approvedBy === 'auto' ? t('procurement.po.autoApproved') : o.approvedBy ? t(o.status === 'rejected' ? 'procurement.po.rejectedBy' : 'procurement.po.approvedBy', { name: personById(o.approvedBy)?.name || o.approvedBy }) : null;
  return (
    <Drawer open onClose={onClose} width={640} label={o.number}>
      <div className="p-5 pr-12">
        <p className="text-[12px] font-semibold text-ink-4">{o.vendorName}</p>
        <p className="mt-0.5 text-[19px] font-bold tracking-[-0.02em] text-ink">{o.number}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-ink-3">
          <Pill tone={tone}>{t(label)}</Pill>
          <span>
            {fmtDay(o.orderDate)} · {t('procurement.po.expectedDate')} {fmtDay(o.expectedDate)} · {personById(o.buyer)?.name || o.buyer}
          </span>
        </div>
        {approver && !['draft', 'pending'].includes(o.status) && <p className="mt-1.5 text-[12px] text-ink-4">{approver}{o.decisionNote ? ` · “${o.decisionNote}”` : ''}</p>}
        {o.status === 'pending' && <p className="mt-1.5 text-[12px] font-semibold text-amber-700">{t('procurement.po.waitingFor')}</p>}
        {req && <p className="mt-1 text-[12px] text-ink-4">{t('procurement.po.request', { number: req.number })} · {req.title}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {decide && (
            <>
              <Btn variant="soft" icon={X} onClick={() => approvals.decide(ap.id, 'rejected', '')}>{t('procurement.reject')}</Btn>
              <Btn icon={Check} onClick={() => approvals.decide(ap.id, 'approved', '')}>{t('procurement.approve')}</Btn>
            </>
          )}
          {o.status === 'draft' && can('orders', 'edit') && (
            <>
              <Btn variant="soft" icon={Pencil} onClick={onEdit}>{t('procurement.edit')}</Btn>
              <Btn icon={CheckCircle2} onClick={() => act.submit(o.id)}>{t('procurement.po.submit')}</Btn>
            </>
          )}
          {o.status === 'rejected' && can('orders', 'edit') && <Btn variant="soft" icon={RotateCcw} onClick={() => act.reopen(o.id)}>{t('procurement.po.reopen')}</Btn>}
          {o.status === 'approved' && can('orders', 'edit') && <Btn icon={Send} onClick={() => act.send(o.id)}>{t('procurement.po.send')}</Btn>}
          {['approved', 'sent', 'partial'].includes(o.status) && left > 0 && can('receipts', 'create') && <Btn icon={PackageCheck} onClick={onReceive}>{t('procurement.po.receive')}</Btn>}
          {toBill > 0 && can('bills', 'create') && <Btn variant="soft" icon={FileText} onClick={onBill}>{t('procurement.po.bill')}</Btn>}
          {o.status !== 'draft' && <Btn variant="soft" icon={Printer} onClick={() => printHtml(poHtml(o, state.erp.org, md.partnerById(o.vendor)))}>{t('procurement.po.print')}</Btn>}
          {['pending', 'approved', 'sent'].includes(o.status) && !o.lines.some((l) => l.received) && can('orders', 'edit') && (
            <Btn variant="ghost" icon={Ban} onClick={() => act.cancel(o.id)}>{t('procurement.po.cancelOrder')}</Btn>
          )}
          {o.status === 'draft' && can('orders', 'edit') && (
            <Btn variant="ghost" icon={Trash2} onClick={() => { act.remove(o.id); onClose(); }}>{t('procurement.delete')}</Btn>
          )}
        </div>
      </div>
      <div className="space-y-4 px-5 pb-6">
        <LinesEditor lines={o.lines} onChange={() => {}} currency={o.currency} editable={false} extraColumn={{ label: `${t('procurement.po.received')} / ${t('procurement.po.billed')}`, render: (l) => `${l.received || 0}/${l.qty} · ${l.billed || 0}` }} />
        <div className="ml-auto max-w-[300px]">
          <TotalsBox lines={o.lines} currency={o.currency} />
        </div>
        <div>
          <p className="mb-1.5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('procurement.po.receipts')}</p>
          {o.receipts.length === 0 && <p className="rounded-xl bg-soft px-3 py-3 text-[12.5px] text-ink-3">{t('procurement.po.noReceipts')}</p>}
          <div className="space-y-1.5">
            {o.receipts.map((r) => (
              <button key={r.id} type="button" disabled={!r.number || !access.can('inventory', 'stock')} onClick={() => onNavigate('inventory-moves')} className="flex w-full items-center gap-3 rounded-xl bg-white px-3 py-2.5 text-left ring-1 ring-black/[.04] enabled:hover:ring-black/10">
                <PackageCheck size={16} className="text-ink-3" />
                <span className="min-w-0 flex-1 text-[12.5px]">
                  <b className="text-ink">{r.number ? t('procurement.po.stockReceipt', { number: r.number }) : t('procurement.po.serviceReceipt')}</b>
                  <span className="text-ink-4"> · {fmtDay(r.date)}{r.warehouse && r.number ? ` · ${whName(r.warehouse)}` : ''} · {r.lines.reduce((s, x) => s + x.qty, 0).toLocaleString('en-US')} units · {personById(r.by)?.name || r.by}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('procurement.po.bills')}</p>
          {mine.length === 0 && <p className="rounded-xl bg-soft px-3 py-3 text-[12.5px] text-ink-3">{t('procurement.po.noBills')}</p>}
          <div className="space-y-1.5">
            {mine.map((b) => (
              <button key={b.id} type="button" onClick={() => onNavigate('procurement-bills', { bill: b.id })} className="flex w-full items-center gap-3 rounded-xl bg-white px-3 py-2.5 text-left ring-1 ring-black/[.04] hover:ring-black/10">
                <FileText size={16} className="text-ink-3" />
                <span className="min-w-0 flex-1 text-[12.5px]">
                  <b className="text-ink">{b.number}</b> <span className="text-ink-4">· {b.vendorInvoice} · {fmtDay(b.date)}</span>
                </span>
                <Pill tone={BILL_STATUS[b.state][1]}>{t(BILL_STATUS[b.state][0])}</Pill>
                <span className="text-[12.5px] font-bold tabular-nums">{fmtMoney(b.total, b.currency)}</span>
              </button>
            ))}
          </div>
        </div>
        {o.notes && <p className="whitespace-pre-wrap rounded-xl bg-soft px-3 py-2.5 text-[12.5px] text-ink-2">{o.notes}</p>}
      </div>
    </Drawer>
  );
}
