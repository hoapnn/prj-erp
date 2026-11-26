// Create or edit a draft purchase order. Lines can be Inventory items (received into stock) or services.
// Prefilled from an approved purchase request when given.
import { useEffect, useMemo, useState } from 'react';
import { TODAY_ISO, addDays, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useMasterData, useUi } from '../../../platform/store';
import { LinesEditor, TotalsBox, linesValid, newLine } from '../../../ui/LinesEditor';
import { Btn, Field, Modal, inputCls } from '../../../ui/ui';
import { poTotals, useProc, useProcActions, useToBase, useVendors } from '../store';

export default function PoEditor({ open, onClose, order, request, onCreated }) {
  const { t } = useI18n();
  const md = useMasterData();
  const act = useProcActions();
  const { toast } = useUi();
  const toBase = useToBase();
  const vendors = useVendors();
  const catalog = useProc((s) => s.catalog);
  const limit = useProc((s) => s.settings.approvalLimit);
  const items = useMemo(() => catalog.items.filter((i) => i.active).map((i) => ({ id: i.id, code: i.code, name: i.name, unit: i.unit, price: i.cost })), [catalog.items]);
  const warehouses = catalog.warehouses.filter((w) => w.active);
  const blank = () => {
    const v = vendors.find((x) => x.id === request?.vendor);
    return {
      vendor: request?.vendor || '',
      currency: md.business.currency,
      orderDate: TODAY_ISO,
      expectedDate: addDays(TODAY_ISO, v?.info.leadDays ?? 7),
      warehouse: warehouses.find((w) => w.isDefault)?.id || '',
      notes: request ? request.note : '',
      lines: request ? request.lines.map((l) => ({ ...newLine(), vat: md.business.vat, item: l.item, name: l.name, unit: l.unit, qty: l.qty, price: l.price })) : [{ ...newLine(), vat: md.business.vat, item: null }],
      request: request?.id || null,
    };
  };
  const [f, setF] = useState(blank);
  useEffect(() => {
    if (!open) return;
    setF(order ? { ...order, notes: order.notes || '' } : blank());
  }, [open, order?.id, request?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const pickVendor = (e) => {
    const v = vendors.find((x) => x.id === e.target.value);
    setF((s) => ({ ...s, vendor: e.target.value, expectedDate: v ? addDays(s.orderDate || TODAY_ISO, v.info.leadDays) : s.expectedDate }));
  };
  const valid = f.vendor && linesValid(f.lines);
  const total = toBase(poTotals(f).total, f.currency);
  const over = total >= limit;
  const save = (submit) => {
    if (!valid) return;
    let o = order;
    if (order) {
      act.savePo(f, order.id);
      toast(t('procurement.po.saved', { number: order.number }));
    } else {
      o = act.savePo(f);
      toast(t('procurement.po.created', { number: o.number, vendor: o.vendorName }));
      onCreated?.(o);
    }
    if (submit) act.submit(o.id);
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      width={900}
      title={order ? t('procurement.po.edit', { number: order.number }) : t('procurement.po.new')}
      subtitle={request ? t('procurement.po.fromRequest', { number: request.number }) : null}
      footer={
        <>
          <Btn variant="soft" disabled={!valid} onClick={() => save(false)}>{t('procurement.po.saveDraft')}</Btn>
          <Btn disabled={!valid} onClick={() => save(true)}>{t('procurement.po.submit')}</Btn>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t('procurement.po.vendor')} hint={f.vendor ? vendors.find((v) => v.id === f.vendor)?.info.category : t('procurement.po.pickVendor')}>
            <select value={f.vendor} onChange={pickVendor} className={inputCls} aria-label={t('procurement.po.vendor')}>
              <option value="">—</option>
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>{v.code} · {v.name}</option>
              ))}
            </select>
          </Field>
          <Field label={t('procurement.po.currency')}>
            <select value={f.currency} onChange={set('currency')} className={inputCls}>
              {md.business.currencies.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label={t('procurement.po.warehouse')}>
            <select value={f.warehouse} onChange={set('warehouse')} className={inputCls} aria-label={t('procurement.po.warehouse')}>
              <option value="">{t('procurement.po.noWarehouse')}</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </Field>
          <Field label={t('procurement.po.orderDate')}>
            <input type="date" value={f.orderDate} onChange={set('orderDate')} className={inputCls} />
          </Field>
          <Field label={t('procurement.po.expectedDate')}>
            <input type="date" value={f.expectedDate} onChange={set('expectedDate')} className={inputCls} />
          </Field>
        </div>
        <LinesEditor lines={f.lines} onChange={(lines) => setF((s) => ({ ...s, lines }))} currency={f.currency} catalog={items} catalogKey="item" />
        <div className="grid gap-4 sm:grid-cols-[1fr_300px]">
          <div className="space-y-3">
            <Field label={t('procurement.po.notes')}>
              <textarea rows={3} value={f.notes} onChange={set('notes')} className={`${inputCls} !h-auto py-2.5`} />
            </Field>
            <p className={`rounded-xl px-3 py-2.5 text-[12.5px] ${over ? 'bg-amber-50 text-amber-800' : 'bg-soft text-ink-3'}`}>
              {t(over ? 'procurement.po.overLimit' : 'procurement.po.withinLimit', { limit: fmtMoney(limit, md.business.currency) })}
            </p>
          </div>
          <TotalsBox lines={f.lines} currency={f.currency} />
        </div>
      </div>
    </Modal>
  );
}
