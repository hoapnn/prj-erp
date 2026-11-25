// Quote editor: lines from the shared product catalogue, per-line discount and VAT, currency, totals.
// A discount above the organization's threshold goes to a sales manager for approval before it can be sent.
import { CheckCircle2, Clock3, Plus, Printer, ShieldAlert, Trash2, Trophy } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { TODAY_ISO, fmtDay, fmtMoney } from '../../../platform/format';
import { VAT_RATES, vatRate } from '../../../platform/data/vn';
import { useApprovals, useMasterData } from '../../../platform/store';
import { Btn, Field, Modal, Pill, cx, inputCls } from '../../../ui/ui';
import { STAGE_META, repById, useStore, useUi } from '../store';
import { useCrm } from './Modals';
import { printQuote } from './QuotePrint';

export const QUOTE_STATUS = {
  draft: ['Draft', 'grey'],
  pending: ['Waiting for approval', 'amber'],
  approved: ['Approved', 'blue'],
  sent: ['Sent', 'violet'],
  accepted: ['Accepted', 'green'],
  declined: ['Declined', 'red'],
};

let lineSeq = 0;
const newLine = (p) => ({ id: `l${Date.now().toString(36)}${lineSeq++}`, product: p?.id || null, name: p?.name || '', unit: p?.unit || 'unit', qty: 1, price: p?.price || 0, discount: 0, vat: p?.vat ?? '10' });

export function quoteTotals(lines) {
  let net = 0;
  let vat = 0;
  const byRate = {};
  for (const l of lines) {
    const n = (Number(l.qty) || 0) * (Number(l.price) || 0) * (1 - (Number(l.discount) || 0) / 100);
    net += n;
    const v = n * vatRate(l.vat);
    vat += v;
    const k = l.vat === 'exempt' ? 'exempt' : `${l.vat}%`;
    byRate[k] = (byRate[k] || 0) + v;
  }
  return { net, vat, total: net + vat, byRate };
}

export default function QuoteEditor({ open, onClose, deal, quote }) {
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const { can, me } = useCrm();
  const md = useMasterData();
  const approvals = useApprovals();
  const editable = !quote || ['draft'].includes(quote.status);
  const canEdit = can('quotes', quote ? 'edit' : 'create') && editable;
  const contacts = state.contacts.filter((c) => c.company === deal?.company);
  const blank = () => ({ contact: deal?.contact || contacts[0]?.id || '', currency: md.business.currency, validUntil: '', notes: '', lines: [newLine(md.products[0])] });
  const [f, setF] = useState(blank);
  useEffect(() => {
    if (!open) return;
    setF(quote ? { contact: quote.contact, currency: quote.currency, validUntil: quote.validUntil, notes: quote.notes || '', lines: quote.lines.map((l) => ({ ...l })) } : blank());
  }, [open, quote?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const t = useMemo(() => quoteTotals(f.lines), [f.lines]);
  const maxDiscount = Math.max(0, ...f.lines.map((l) => Number(l.discount) || 0));
  const threshold = Number(md.business.discountApproval) || 0;
  const needsApproval = threshold > 0 && maxDiscount > threshold;
  const fx = f.currency !== md.business.currency && md.business.fx?.[f.currency];
  const valid = f.lines.length > 0 && f.lines.every((l) => l.name.trim() && Number(l.qty) > 0 && Number(l.price) >= 0 && Number(l.discount) >= 0 && Number(l.discount) <= 100);

  const setLine = (id, patch) => setF((s) => ({ ...s, lines: s.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) }));
  const pickProduct = (id, pid) => {
    const p = md.products.find((x) => x.id === pid);
    setLine(id, p ? { product: p.id, name: p.name, unit: p.unit, price: f.currency === p.currency ? p.price : convert(p.price, p.currency, f.currency, md.business), vat: p.vat } : { product: null });
  };
  const fields = () => ({ deal: deal.id, company: deal.company, contact: f.contact, currency: f.currency, validUntil: f.validUntil || undefined, notes: f.notes.trim(), lines: f.lines.map((l) => ({ ...l, qty: Number(l.qty), price: Number(l.price), discount: Number(l.discount) || 0 })), net: t.net, vat: t.vat, total: t.total });

  const save = (status) => {
    if (!valid) return null;
    if (quote) {
      dispatch({ type: 'quote/update', id: quote.id, patch: { ...fields(), ...(status ? { status } : {}) } });
      return { ...quote, ...fields() };
    }
    return dispatch({ type: 'quote/add', quote: { ...fields(), ...(status ? { status } : {}) } });
  };
  const submitForApproval = () => {
    const q = save();
    if (!q) return;
    const ap = approvals.request({
      module: 'crm',
      resource: 'deals',
      kind: 'quote.discount',
      title: `${maxDiscount}% discount on ${q.number} · ${deal.company}`,
      detail: `${fmtMoney(t.net, f.currency)} before VAT · threshold ${threshold}%`,
      ref: { page: 'deals', params: { deal: deal.id, quote: q.id } },
      payload: { quoteId: q.id },
    });
    dispatch({ type: 'quote/update', id: q.id, patch: { status: 'pending', approval: { id: ap.id, status: 'pending' } } });
    dispatch({ type: 'notif/add', n: { kind: 'approval', title: `${repById(me.id).name} asks to approve a ${maxDiscount}% discount for ${deal.company}`, page: 'home' } });
    toast(`Sent to a sales manager: ${maxDiscount}% discount on ${q.number}`);
    onClose();
  };
  const markSent = () => {
    const q = quote?.status === 'approved' ? quote : save();
    if (!q) return;
    dispatch({ type: 'quote/update', id: q.id, patch: { status: 'sent', sentAt: TODAY_ISO } });
    toast(`${q.number} marked as sent to ${deal.company}`);
    onClose();
  };
  const decide = (status) => {
    dispatch({ type: 'quote/update', id: quote.id, patch: { status, net: quote.net, decidedAt: TODAY_ISO } });
    toast(status === 'accepted' ? `${quote.number} accepted · deal value updated` : `${quote.number} marked as declined`);
    if (status !== 'accepted') onClose();
  };
  const status = quote?.status || 'draft';
  const accepted = status === 'accepted';
  const dealWon = deal?.stage === 'won';

  if (!deal) return null;
  return (
    <Modal
      open={open}
      onClose={onClose}
      width={900}
      title={quote ? `Quote ${quote.number}` : 'New quote'}
      subtitle={`${deal.company} · ${deal.name}`}
      footer={
        <div className="flex w-full flex-wrap items-center gap-2">
          {quote && can('quotes', 'delete') && status === 'draft' && (
            <Btn
              variant="ghost"
              icon={Trash2}
              onClick={() => {
                dispatch({ type: 'quote/remove', id: quote.id });
                toast(`${quote.number} deleted`);
                onClose();
              }}
            >
              Delete
            </Btn>
          )}
          {quote && f.lines.length > 0 && (
            <Btn variant="ghost" icon={Printer} onClick={() => printQuote({ quote: { ...quote, ...(editable ? fields() : {}) }, deal, contact: state.contacts.find((c) => c.id === f.contact), partner: md.partnerByName(deal.company), org: state.erp.org, author: repById(quote.createdBy) })}>
              Print / PDF
            </Btn>
          )}
          <span className="flex-1" />
          {canEdit && (
            <Btn
              variant="soft"
              disabled={!valid}
              onClick={() => {
                const q = save('draft');
                if (q) toast(`${q.number} saved as draft`);
                onClose();
              }}
            >
              Save draft
            </Btn>
          )}
          {canEdit && needsApproval && (
            <Btn icon={ShieldAlert} disabled={!valid} onClick={submitForApproval}>
              Ask for approval
            </Btn>
          )}
          {((canEdit && !needsApproval) || (status === 'approved' && can('quotes', 'edit'))) && (
            <Btn disabled={!valid} onClick={markSent}>
              Mark as sent
            </Btn>
          )}
          {status === 'sent' && can('quotes', 'edit') && (
            <>
              <Btn variant="soft" onClick={() => decide('declined')}>
                Customer declined
              </Btn>
              <Btn icon={CheckCircle2} onClick={() => decide('accepted')}>
                Customer accepted
              </Btn>
            </>
          )}
          {accepted && !dealWon && can('deals', 'edit') && (
            <Btn
              icon={Trophy}
              onClick={() => {
                dispatch({ type: 'deal/move', id: deal.id, stage: 'won' });
                toast(`${deal.company} → Won`);
                onClose();
              }}
            >
              Mark deal as won
            </Btn>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {quote && (
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-ink-3">
            <Pill tone={QUOTE_STATUS[status][1]}>{QUOTE_STATUS[status][0]}</Pill>
            <span>
              By {repById(quote.createdBy).name} · {fmtDay(quote.createdAt)}
              {quote.sentAt && ` · sent ${fmtDay(quote.sentAt)}`}
            </span>
            {quote.approval?.status === 'rejected' && <span className="text-[#b3541e]">Discount rejected{quote.approval.note ? `: “${quote.approval.note}”` : ''}. Lower it or ask again.</span>}
            {status === 'approved' && <span className="text-brand-700">Discount approved by {repById(quote.approval?.by).name}.</span>}
          </div>
        )}
        {status === 'pending' && (
          <p className="flex items-center gap-2 rounded-xl bg-[#fdf3dc] px-3 py-2 text-[12.5px] text-[#8a560c]">
            <Clock3 size={14} /> Waiting for a sales manager to approve the {maxDiscount}% discount. It can’t be sent or edited until then.
          </p>
        )}
        {accepted && (
          <p className="flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-[12.5px] text-brand-800">
            <CheckCircle2 size={14} /> Accepted. The deal value now follows this quote ({fmtMoney(quote.net, quote.currency)} before VAT){dealWon ? '.' : `; the deal is still in ${STAGE_META[deal.stage].label}.`}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Contact">
            <select disabled={!canEdit} value={f.contact || ''} onChange={(e) => setF((s) => ({ ...s, contact: e.target.value }))} className={inputCls}>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Currency">
            <select
              disabled={!canEdit}
              value={f.currency}
              onChange={(e) => {
                const to = e.target.value;
                setF((s) => ({ ...s, currency: to, lines: s.lines.map((l) => ({ ...l, price: convert(l.price, s.currency, to, md.business) })) }));
              }}
              className={inputCls}
            >
              {md.business.currencies.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Valid until">
            <input disabled={!canEdit} type="date" value={f.validUntil || ''} onChange={(e) => setF((s) => ({ ...s, validUntil: e.target.value }))} className={inputCls} />
          </Field>
        </div>

        {/* lines */}
        <div className="overflow-x-auto rounded-2xl ring-1 ring-black/[.05]">
          <table className="w-full min-w-[760px] text-left text-[12.5px]">
            <thead className="bg-soft text-[11px] font-bold uppercase tracking-wide text-ink-4">
              <tr>
                <th className="px-3 py-2">Item</th>
                <th className="w-[84px] px-2 py-2">Qty</th>
                <th className="w-[120px] px-2 py-2">Unit price</th>
                <th className="w-[76px] px-2 py-2">Disc. %</th>
                <th className="w-[112px] px-2 py-2">VAT</th>
                <th className="w-[120px] px-2 py-2 text-right">Amount</th>
                <th className="w-[36px]" />
              </tr>
            </thead>
            <tbody>
              {f.lines.map((l) => {
                const amount = (Number(l.qty) || 0) * (Number(l.price) || 0) * (1 - (Number(l.discount) || 0) / 100);
                const over = threshold > 0 && Number(l.discount) > threshold;
                return (
                  <tr key={l.id} className="border-t border-black/[.05] align-top">
                    <td className="px-3 py-2">
                      <select disabled={!canEdit} aria-label="Product" value={l.product || ''} onChange={(e) => pickProduct(l.id, e.target.value)} className={cx(inputCls, '!h-9')}>
                        <option value="">Custom item</option>
                        {md.products.filter((p) => p.active).map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.code} · {p.name}
                          </option>
                        ))}
                      </select>
                      <input disabled={!canEdit} aria-label="Description" value={l.name} onChange={(e) => setLine(l.id, { name: e.target.value })} placeholder="Description" className={cx(inputCls, '!mt-1.5 !h-9')} />
                      <span className="mt-1 block text-[11px] text-ink-4">per {l.unit}</span>
                    </td>
                    <td className="px-2 py-2">
                      <input disabled={!canEdit} aria-label="Quantity" type="number" min="0" value={l.qty} onChange={(e) => setLine(l.id, { qty: e.target.value })} className={cx(inputCls, '!h-9 !px-2')} />
                    </td>
                    <td className="px-2 py-2">
                      <input disabled={!canEdit} aria-label="Unit price" type="number" min="0" value={l.price} onChange={(e) => setLine(l.id, { price: e.target.value })} className={cx(inputCls, '!h-9 !px-2')} />
                    </td>
                    <td className="px-2 py-2">
                      <input disabled={!canEdit} aria-label="Discount percent" type="number" min="0" max="100" value={l.discount} onChange={(e) => setLine(l.id, { discount: e.target.value })} className={cx(inputCls, '!h-9 !px-2', over && '!bg-[#fdf3dc]')} />
                    </td>
                    <td className="px-2 py-2">
                      <select disabled={!canEdit} aria-label="VAT" value={l.vat} onChange={(e) => setLine(l.id, { vat: e.target.value })} className={cx(inputCls, '!h-9 !px-2')}>
                        {VAT_RATES.map((v) => (
                          <option key={v.value} value={v.value}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-2 pt-4 text-right font-semibold tabular-nums text-ink">{fmtMoney(amount, f.currency)}</td>
                    <td className="py-2 pr-2 pt-3">
                      {canEdit && f.lines.length > 1 && (
                        <button type="button" aria-label="Remove line" onClick={() => setF((s) => ({ ...s, lines: s.lines.filter((x) => x.id !== l.id) }))} className="grid h-7 w-7 place-items-center rounded-full text-ink-4 hover:bg-black/5 hover:text-ink">
                          <Trash2 size={13} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {canEdit && (
          <button type="button" onClick={() => setF((s) => ({ ...s, lines: [...s.lines, newLine()] }))} className="flex items-center gap-1.5 rounded-full px-2 py-1 text-[12.5px] font-semibold text-brand-700 hover:bg-brand-50">
            <Plus size={14} /> Add line
          </button>
        )}

        <div className="grid gap-4 sm:grid-cols-[1fr_300px]">
          <Field label="Notes for the customer">
            <textarea disabled={!canEdit} rows={4} value={f.notes} onChange={(e) => setF((s) => ({ ...s, notes: e.target.value }))} className={cx(inputCls, '!h-auto py-2.5')} placeholder="Payment terms, delivery, scope…" />
          </Field>
          <div className="rounded-2xl bg-soft p-4 text-[13px]">
            <div className="flex justify-between py-1 text-ink-3">
              <span>Subtotal</span>
              <span className="tabular-nums">{fmtMoney(t.net, f.currency)}</span>
            </div>
            {Object.entries(t.byRate).map(([k, v]) => (
              <div key={k} className="flex justify-between py-1 text-ink-3">
                <span>VAT {k === 'exempt' ? '(exempt)' : k}</span>
                <span className="tabular-nums">{fmtMoney(v, f.currency)}</span>
              </div>
            ))}
            <div className="mt-1 flex justify-between border-t border-black/[.06] pt-2 text-[15px] font-bold text-ink">
              <span>Total</span>
              <span className="tabular-nums">{fmtMoney(t.total, f.currency)}</span>
            </div>
            {fx && <p className="mt-1 text-right text-[11px] text-ink-4">≈ {fmtMoney(t.total * (f.currency === 'VND' ? 1 / fx : fx), md.business.currency)} at {fx.toLocaleString('en-US')} VND/{f.currency === 'VND' ? md.business.currency : f.currency}</p>}
          </div>
        </div>
        {needsApproval && canEdit && (
          <p className="flex items-center gap-2 rounded-xl bg-[#fdf3dc] px-3 py-2 text-[12.5px] text-[#8a560c]">
            <ShieldAlert size={14} /> A {maxDiscount}% discount is above your organization’s {threshold}% limit, so a sales manager has to approve it before the quote goes out.
          </p>
        )}
      </div>
    </Modal>
  );
}

/** Price in another currency through the organization's VND rate (fx: { USD: 25400 } = VND per USD) */
function convert(price, from, to, business) {
  if (from === to) return Number(price) || 0;
  const rate = business.fx?.[from === 'VND' ? to : from];
  if (!rate) return Number(price) || 0;
  const v = from === 'VND' ? price / rate : price * rate;
  return to === 'VND' ? Math.round(v / 1000) * 1000 : Math.round(v * 100) / 100;
}
