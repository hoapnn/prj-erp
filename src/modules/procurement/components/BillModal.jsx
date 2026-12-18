// Record the vendor's invoice for what was received and not billed yet (three-way match: ordered, received, billed).
import { useEffect, useState } from 'react';
import { TODAY_ISO, addDays } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { TotalsBox } from '../../../ui/LinesEditor';
import { Btn, Field, Modal, cx, inputCls } from '../../../ui/ui';
import { unbilledQty, useProc, useProcActions } from '../store';

export default function BillModal({ order: o, open, onClose }) {
  const { t } = useI18n();
  const act = useProcActions();
  const vendors = useProc((s) => s.vendors);
  const defaultTerms = useProc((s) => s.settings.defaultTerms);
  const terms = (o && vendors[o.vendor]?.terms) ?? defaultTerms;
  const [f, setF] = useState({ vendorInvoice: '', date: TODAY_ISO, dueDate: '', lines: {} });
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!open || !o) return;
    setF({ vendorInvoice: '', date: TODAY_ISO, dueDate: addDays(TODAY_ISO, terms), lines: Object.fromEntries(o.lines.filter((l) => unbilledQty(l) > 0).map((l) => [l.id, { qty: String(unbilledQty(l)), price: String(l.price) }])) });
    setErr('');
  }, [open, o?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!o) return null;
  const rows = o.lines.filter((l) => unbilledQty(l) > 0);
  const setLine = (id, k) => (e) => setF((s) => ({ ...s, lines: { ...s.lines, [id]: { ...s.lines[id], [k]: e.target.value } } }));
  const preview = rows.map((l) => ({ ...l, qty: Number(f.lines[l.id]?.qty) || 0, price: Number(f.lines[l.id]?.price) || 0 }));
  const post = () => {
    const r = act.recordBill(o.id, { vendorInvoice: f.vendorInvoice, date: f.date, dueDate: f.dueDate, lines: rows.map((l) => ({ line: l.id, qty: f.lines[l.id]?.qty, price: f.lines[l.id]?.price })) });
    if (r.error) return setErr(t(`procurement.bill.${r.error === 'noLines' ? 'none' : r.error}`));
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      width={720}
      title={t('procurement.bill.title', { number: o.number })}
      subtitle={t('procurement.bill.subtitle')}
      footer={
        <>
          {err && <p className="mr-auto text-[12.5px] font-semibold text-red-600">{err}</p>}
          <Btn variant="soft" onClick={onClose}>{t('procurement.cancel')}</Btn>
          <Btn onClick={post} disabled={!rows.length}>{t('procurement.bill.post')}</Btn>
        </>
      }
    >
      {rows.length === 0 ? (
        <p className="rounded-xl bg-soft p-4 text-center text-[12.5px] text-ink-4">{t('procurement.bill.none')}</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t('procurement.bill.vendorInvoice')}>
              <input value={f.vendorInvoice} onChange={(e) => setF((s) => ({ ...s, vendorInvoice: e.target.value }))} placeholder="AA/26E 0001234" className={inputCls} aria-label={t('procurement.bill.vendorInvoice')} />
            </Field>
            <Field label={t('procurement.bill.date')}>
              <input type="date" value={f.date} onChange={(e) => setF((s) => ({ ...s, date: e.target.value, dueDate: addDays(e.target.value || TODAY_ISO, terms) }))} className={inputCls} />
            </Field>
            <Field label={t('procurement.bill.due')} hint={t('procurement.bill.dueHint', { days: terms })}>
              <input type="date" value={f.dueDate} onChange={(e) => setF((s) => ({ ...s, dueDate: e.target.value }))} className={inputCls} />
            </Field>
          </div>
          <div className="mt-4 overflow-x-auto rounded-2xl ring-1 ring-black/[.05]">
            <table className="w-full text-left text-[12.5px]">
              <thead className="bg-soft text-[11px] font-bold uppercase tracking-wide text-ink-4">
                <tr>
                  <th className="px-3 py-2">{t('procurement.po.lines')}</th>
                  <th className="w-[60px] px-1.5 py-2 text-right sm:w-[96px]">{t('procurement.bill.unbilled')}</th>
                  <th className="w-[70px] px-1.5 py-2 sm:w-[96px]">{t('procurement.bill.qty')}</th>
                  <th className="w-[92px] px-1.5 py-2 sm:w-[130px]">{t('procurement.bill.price')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => {
                  const diff = Number(f.lines[l.id]?.price) !== l.price;
                  return (
                    <tr key={l.id} className="border-t border-black/[.05] align-top">
                      <td className="px-3 py-2">
                        <span className="block font-semibold text-ink">{l.name}</span>
                        {diff && <span className="text-[11px] font-semibold text-amber-700">{t('procurement.bill.priceDiff')}</span>}
                      </td>
                      <td className="px-2 py-2 pt-3 text-right tabular-nums text-ink-3">{unbilledQty(l)}</td>
                      <td className="px-2 py-2">
                        <input type="number" min="0" max={unbilledQty(l)} value={f.lines[l.id]?.qty ?? ''} onChange={setLine(l.id, 'qty')} aria-label={t('procurement.bill.qtyFor', { name: l.name })} className={cx(inputCls, '!h-9 !px-2')} />
                      </td>
                      <td className="px-2 py-2">
                        <input type="number" min="0" step="any" value={f.lines[l.id]?.price ?? ''} onChange={setLine(l.id, 'price')} aria-label={t('procurement.bill.priceFor', { name: l.name })} className={cx(inputCls, '!h-9 !px-2', diff && '!shadow-[0_0_0_2px_rgb(217_119_6/.5)]')} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="ml-auto mt-4 max-w-[300px]">
            <TotalsBox lines={preview} currency={o.currency} />
          </div>
        </>
      )}
    </Modal>
  );
}
