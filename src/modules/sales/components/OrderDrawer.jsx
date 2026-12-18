// Order panel: lines with what's been delivered, delivery notes, and the next step for the order.
import { Ban, CheckCircle2, Copy, ExternalLink, Pencil, Printer, Trash2, Truck } from 'lucide-react';
import { TODAY_ISO, addDays, fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { slotItems } from '../../../platform/registry';
import { personById } from '../../../platform/people';
import { useAccess, useMasterData, useStore as usePlatform, useUi } from '../../../platform/store';
import Drawer from '../../../ui/Drawer';
import { LinesEditor, TotalsBox, newLine } from '../../../ui/LinesEditor';
import { esc, printHtml } from '../../../ui/print';
import { Btn, Pill } from '../../../ui/ui';
import { ORDER_STATUS, remaining, totalsOf, useSalesActions } from '../store';

function orderHtml(o, org, partner) {
  const x = totalsOf(o);
  const rows = o.lines.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.name)}<br><small>per ${esc(l.unit)}</small></td><td class=r>${l.qty}</td><td class=r>${fmtMoney(l.price, o.currency)}</td><td class=r>${l.vat === 'exempt' ? 'Exempt' : `${l.vat}%`}</td><td class=r>${fmtMoney(l.qty * l.price * (1 - (l.discount || 0) / 100), o.currency)}</td></tr>`).join('');
  return `<!doctype html><html><head><meta charset=utf-8><title>${esc(o.number)}</title><style>@page{size:A4;margin:16mm}body{font:12px/1.5 system-ui,sans-serif;color:#121614}h1{font-size:20px;margin:0}table{width:100%;border-collapse:collapse;margin-top:16px}th{text-align:left;font-size:10px;text-transform:uppercase;color:#6f7572;border-bottom:1px solid #ccc;padding:6px 4px}td{padding:6px 4px;border-bottom:1px solid #eee;vertical-align:top}.r{text-align:right}.t{margin-left:auto;width:260px;margin-top:10px}.t div{display:flex;justify-content:space-between}.g{font-weight:700;font-size:14px;border-top:2px solid #121614;margin-top:4px;padding-top:4px}</style></head><body>
  <div style="display:flex;justify-content:space-between;border-bottom:2px solid #121614;padding-bottom:10px"><div><h1>Sales order</h1>${esc(o.number)} · ${fmtDay(o.orderDate)}</div><div style="text-align:right"><b>${esc(org.name)}</b><br>${esc(org.domain || '')}</div></div>
  <p><b>${esc(o.company)}</b>${partner ? ` (${esc(partner.code)}${partner.taxCode ? ` · MST ${esc(partner.taxCode)}` : ''})` : ''}<br>${esc(o.contactName || '')}${o.address?.province ? ` · deliver to ${esc(o.address.province)}` : ''} · by ${fmtDay(o.deliveryDate)}</p>
  <table><thead><tr><th>#</th><th>Item</th><th class=r>Qty</th><th class=r>Unit price</th><th class=r>VAT</th><th class=r>Amount</th></tr></thead><tbody>${rows}</tbody></table>
  <div class=t><div><span>Subtotal</span><span>${fmtMoney(x.net, o.currency)}</span></div><div><span>VAT</span><span>${fmtMoney(x.vat, o.currency)}</span></div><div class=g><span>Total</span><span>${fmtMoney(x.total, o.currency)}</span></div></div>${o.notes ? `<p>${esc(o.notes)}</p>` : ''}</body></html>`;
}

export default function OrderDrawer({ order: o, onClose, onEdit, onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useSalesActions();
  const md = useMasterData();
  const { state } = usePlatform();
  const { toast } = useUi();
  if (!o) return <Drawer open={false} onClose={onClose} />;
  const can = (r, a) => access.can('sales', r, a);
  const [label, tone] = ORDER_STATUS[o.status];
  const left = o.lines.reduce((s, l) => s + remaining(l), 0);
  const partner = md.partnerByName(o.company);
  const duplicate = () => {
    const n = act.create({ company: o.company, contactName: o.contactName || '', currency: o.currency, orderDate: TODAY_ISO, deliveryDate: addDays(TODAY_ISO, 7), address: o.address, notes: o.notes || '', lines: o.lines.map((l) => ({ ...l, id: newLine().id, delivered: 0 })) });
    toast(t('sales.order.duplicated', { number: n.number || '—', from: o.number }));
    onNavigate('sales-orders', { order: n.id });
  };
  return (
    <Drawer open onClose={onClose} width={620} label={o.number}>
      <div className="p-5 pr-12">
        <p className="text-[12px] font-semibold text-ink-4">{o.company}</p>
        <p className="mt-0.5 text-[19px] font-bold tracking-[-0.02em] text-ink">{o.number}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-ink-3">
          <Pill tone={tone}>{t(label)}</Pill>
          <span>
            {fmtDay(o.orderDate)} · {t('sales.order.deliveryDate')} {fmtDay(o.deliveryDate)} · {personById(o.owner)?.name || o.owner}
          </span>
        </div>
        {o.quoteNumber && <p className="mt-1.5 text-[12px] text-ink-4">{t('sales.order.fromQuote', { number: o.quoteNumber })}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {o.status === 'draft' && can('orders', 'edit') && (
            <>
              <Btn variant="soft" icon={Pencil} onClick={onEdit}>
                {t('common.actions.edit')}
              </Btn>
              <Btn icon={CheckCircle2} onClick={() => act.confirm(o.id)}>
                {t('sales.order.confirm')}
              </Btn>
            </>
          )}
          {['confirmed', 'delivering'].includes(o.status) && left > 0 && can('deliveries', 'create') && (
            <Btn icon={Truck} onClick={() => act.ship(o.id)}>
              {t('sales.order.ship')}
            </Btn>
          )}
          <Btn variant="soft" icon={Printer} onClick={() => printHtml(orderHtml(o, state.erp.org, partner))}>
            {t('sales.order.print')}
          </Btn>
          {can('orders', 'create') && (
            <Btn variant="soft" icon={Copy} onClick={duplicate}>
              {t('sales.order.duplicate')}
            </Btn>
          )}
          {o.deal && access.can('crm', 'deals') && (
            <Btn variant="soft" icon={ExternalLink} onClick={() => onNavigate('deals', { deal: o.deal })}>
              {t('sales.order.inCrm')}
            </Btn>
          )}
          {['draft', 'confirmed'].includes(o.status) && can('orders', 'edit') && (
            <Btn variant="ghost" icon={Ban} onClick={() => act.cancel(o.id)}>
              {t('sales.order.cancel')}
            </Btn>
          )}
          {o.status === 'draft' && can('orders', 'delete') && (
            <Btn
              variant="ghost"
              icon={Trash2}
              onClick={() => {
                act.remove(o.id);
                onClose();
              }}
            >
              {t('sales.order.delete')}
            </Btn>
          )}
        </div>
      </div>
      <div className="space-y-4 px-5 pb-6">
        {slotItems('sales.order.actions').map((a) => (
          <a.component key={`${a.module}-${a.id}`} order={o} onNavigate={onNavigate} />
        ))}
        <LinesEditor lines={o.lines} onChange={() => {}} currency={o.currency} editable={false} extraColumn={{ label: t('sales.order.delivered'), render: (l) => `${l.delivered || 0}/${l.qty}` }} />
        <div className="ml-auto max-w-[300px]">
          <TotalsBox lines={o.lines} currency={o.currency} />
        </div>
        <div>
          <p className="mb-1.5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('sales.order.deliveries')}</p>
          {o.deliveries.length === 0 && <p className="rounded-xl bg-soft px-3 py-3 text-[12.5px] text-ink-3">{t('sales.order.noDeliveries')}</p>}
          <div className="space-y-1.5">
            {o.deliveries.map((d) => (
              <div key={d.id} className="flex items-center gap-3 rounded-xl bg-white px-3 py-2.5 ring-1 ring-black/[.04]">
                <Truck size={16} className="text-ink-3" />
                <span className="min-w-0 flex-1 text-[12.5px]">
                  <b className="text-ink">{d.number}</b> <span className="text-ink-4">· {fmtDay(d.date)} · {d.lines.reduce((s, x) => s + x.qty, 0).toLocaleString('en-US')} units</span>
                </span>
                <Pill tone={d.status === 'delivered' ? 'green' : 'violet'}>{t(`sales.status.${d.status}`)}</Pill>
                {d.status === 'shipped' && can('deliveries', 'edit') && (
                  <Btn variant="soft" onClick={() => act.delivered(o.id, d.id)}>
                    {t('sales.order.markDelivered')}
                  </Btn>
                )}
              </div>
            ))}
          </div>
        </div>
        {o.notes && <p className="whitespace-pre-wrap rounded-xl bg-soft px-3 py-2.5 text-[12.5px] text-ink-2">{o.notes}</p>}
      </div>
    </Drawer>
  );
}
