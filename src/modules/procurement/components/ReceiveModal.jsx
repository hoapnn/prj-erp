// Receive goods on a purchase order, in full or in part. Stocked lines become an Inventory receipt.
import { useEffect, useState } from 'react';
import { TODAY_ISO } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { Btn, Field, Modal, cx, inputCls } from '../../../ui/ui';
import { openQty, useProc, useProcActions } from '../store';

export default function ReceiveModal({ order: o, open, onClose }) {
  const { t } = useI18n();
  const act = useProcActions();
  const warehouses = useProc((s) => s.catalog.warehouses).filter((w) => w.active);
  const [f, setF] = useState({ warehouse: '', date: TODAY_ISO, qty: {} });
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!open || !o) return;
    setF({ warehouse: o.warehouse || warehouses.find((w) => w.isDefault)?.id || warehouses[0]?.id || '', date: TODAY_ISO, qty: {} });
    setErr('');
  }, [open, o?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!o) return null;
  const hasStock = o.lines.some((l) => l.item);
  const all = () => setF((s) => ({ ...s, qty: Object.fromEntries(o.lines.map((l) => [l.id, String(openQty(l))])) }));
  const post = () => {
    const r = act.receive(o.id, f);
    if (r.error) return setErr(t(`procurement.receive.${r.error === 'noLines' ? 'none' : 'tooMany'}`));
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      width={640}
      title={t('procurement.receive.title', { number: o.number })}
      subtitle={t('procurement.receive.subtitle')}
      footer={
        <>
          {err && <p className="mr-auto text-[12.5px] font-semibold text-red-600">{err}</p>}
          <Btn variant="soft" onClick={onClose}>{t('procurement.cancel')}</Btn>
          <Btn onClick={post}>{t('procurement.receive.post')}</Btn>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {hasStock && (
          <Field label={t('procurement.receive.warehouse')}>
            <select value={f.warehouse} onChange={(e) => setF((s) => ({ ...s, warehouse: e.target.value }))} className={inputCls} aria-label={t('procurement.receive.warehouse')}>
              {warehouses.length === 0 && <option value="">—</option>}
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </Field>
        )}
        <Field label={t('procurement.receive.date')}>
          <input type="date" value={f.date} max={TODAY_ISO} onChange={(e) => setF((s) => ({ ...s, date: e.target.value }))} className={inputCls} />
        </Field>
      </div>
      <div className="mt-4 overflow-x-auto rounded-2xl ring-1 ring-black/[.05]">
        <table className="w-full text-left text-[12.5px]">
          <thead className="bg-soft text-[11px] font-bold uppercase tracking-wide text-ink-4">
            <tr>
              <th className="px-3 py-2">{t('procurement.po.lines')}</th>
              <th className="w-[52px] px-1.5 py-2 text-right">{t('procurement.receive.ordered')}</th>
              <th className="w-[64px] px-1.5 py-2 text-right">{t('procurement.receive.already')}</th>
              <th className="w-[84px] px-1.5 py-2 sm:w-[110px]">{t('procurement.receive.now')}</th>
            </tr>
          </thead>
          <tbody>
            {o.lines.map((l) => {
              const left = openQty(l);
              return (
                <tr key={l.id} className="border-t border-black/[.05]">
                  <td className="px-3 py-2">
                    <span className="block font-semibold text-ink">{l.name}</span>
                    <span className="text-[11px] text-ink-4">{l.unit}{l.item ? '' : ` · ${t('procurement.receive.service')}`}</span>
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums">{l.qty}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-ink-3">{l.received || 0}</td>
                  <td className="px-2 py-2">
                    <input type="number" min="0" max={left} disabled={left <= 0} value={f.qty[l.id] ?? ''} placeholder={left > 0 ? String(left) : '—'} onChange={(e) => setF((s) => ({ ...s, qty: { ...s.qty, [l.id]: e.target.value } }))} aria-label={t('procurement.receive.qtyFor', { name: l.name })} className={cx(inputCls, '!h-9 !px-2')} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button type="button" onClick={all} className="mt-3 text-[12.5px] font-semibold text-brand-700 hover:underline">{t('procurement.receive.all')}</button>
    </Modal>
  );
}
