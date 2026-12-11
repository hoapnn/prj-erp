// Create or edit a draft sales order. Prefilled from a CRM hand-over (accepted quote or won deal) when given.
import { useEffect, useMemo, useState } from 'react';
import { PROVINCES } from '../../../platform/data/vn';
import { TODAY_ISO, addDays } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useMasterData, useUi } from '../../../platform/store';
import { LinesEditor, TotalsBox, linesValid, newLine } from '../../../ui/LinesEditor';
import { Btn, Field, Modal, inputCls } from '../../../ui/ui';
import { useSalesActions } from '../store';

export default function OrderEditor({ open, onClose, order, handoff, company: presetCompany, onCreated }) {
  const { t } = useI18n();
  const md = useMasterData();
  const act = useSalesActions();
  const { toast } = useUi();
  const customers = useMemo(() => md.partners.filter((p) => p.roles.includes('customer')).sort((a, b) => a.name.localeCompare(b.name)), [md.partners]);
  const blank = () => {
    const q = handoff?.quote;
    const d = handoff?.deal;
    const company = q?.company || d?.company || presetCompany || '';
    const p = md.partnerByName(company);
    return {
      company,
      contactName: '',
      currency: q?.currency || md.business.currency,
      orderDate: TODAY_ISO,
      deliveryDate: addDays(TODAY_ISO, 7),
      street: p?.address?.street || '',
      province: p?.address?.province || '',
      notes: '',
      lines: q ? q.lines.map((l) => ({ ...l, id: l.id })) : [newLine(md.products[0])],
      quote: q?.id,
      quoteNumber: q?.number,
      deal: q?.deal || d?.id,
    };
  };
  const [f, setF] = useState(blank);
  useEffect(() => {
    if (!open) return;
    setF(order ? { ...order, street: order.address?.street || '', province: order.address?.province || '', notes: order.notes || '' } : blank());
  }, [open, order?.id, handoff, presetCompany]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const valid = f.company && linesValid(f.lines);
  const fields = () => ({ company: f.company, contactName: f.contactName.trim(), currency: f.currency, orderDate: f.orderDate, deliveryDate: f.deliveryDate, address: { street: f.street.trim(), province: f.province }, notes: f.notes.trim(), lines: f.lines, quote: f.quote, quoteNumber: f.quoteNumber, deal: f.deal });
  const save = (confirm) => {
    if (!valid) return;
    let o = order;
    if (order) {
      act.update(order.id, fields());
      toast(t('sales.order.saved', { number: order.number }));
    } else {
      o = act.create(fields());
      toast(t('sales.order.created', { number: o.number, company: o.company }));
      onCreated?.(o);
    }
    if (confirm) act.confirm(o.id);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      width={900}
      title={order ? t('sales.order.edit', { number: order.number }) : t('sales.order.new')}
      subtitle={f.quoteNumber ? t('sales.order.fromQuote', { number: f.quoteNumber }) : handoff?.deal ? t('sales.order.fromDeal', { name: handoff.deal.name }) : null}
      footer={
        <>
          <Btn variant="soft" disabled={!valid} onClick={() => save(false)}>
            {t('sales.order.saveDraft')}
          </Btn>
          <Btn disabled={!valid} onClick={() => save(true)}>
            {t('sales.order.confirm')}
          </Btn>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t('sales.order.customer')} hint={f.company ? null : t('sales.order.pickCustomer')}>
            <select value={f.company} onChange={set('company')} className={inputCls}>
              <option value="">—</option>
              {customers.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.code} · {p.name}
                </option>
              ))}
              {f.company && !customers.some((p) => p.name === f.company) && <option value={f.company}>{f.company}</option>}
            </select>
          </Field>
          <Field label={t('sales.order.contact')}>
            <input value={f.contactName} onChange={set('contactName')} className={inputCls} />
          </Field>
          <Field label={t('sales.order.currency')}>
            <select value={f.currency} onChange={set('currency')} className={inputCls}>
              {md.business.currencies.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label={t('sales.order.orderDate')}>
            <input type="date" value={f.orderDate} onChange={set('orderDate')} className={inputCls} />
          </Field>
          <Field label={t('sales.order.deliveryDate')}>
            <input type="date" value={f.deliveryDate} onChange={set('deliveryDate')} className={inputCls} />
          </Field>
          <Field label={t('sales.order.address')}>
            <select value={f.province} onChange={set('province')} className={inputCls}>
              <option value="">—</option>
              {PROVINCES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </Field>
        </div>
        <LinesEditor lines={f.lines} onChange={(lines) => setF((s) => ({ ...s, lines }))} currency={f.currency} />
        <div className="grid gap-4 sm:grid-cols-[1fr_300px]">
          <Field label={t('sales.order.notes')}>
            <textarea rows={4} value={f.notes} onChange={set('notes')} className={`${inputCls} !h-auto py-2.5`} />
          </Field>
          <TotalsBox lines={f.lines} currency={f.currency} />
        </div>
      </div>
    </Modal>
  );
}
