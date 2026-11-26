// Pay a vendor bill (part or all of what is left). The voucher gets a PC- number and Purchasing is told.
import { useEffect, useState } from 'react';
import { TODAY_ISO, fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { Btn, Field, Modal, inputCls } from '../../../ui/ui';
import { useFinanceActions, usePayables } from '../store';

export default function PayBillModal({ open, onClose, billId }) {
  const { t } = useI18n();
  const act = useFinanceActions();
  const all = usePayables();
  const open_ = all.filter((b) => b.balance > 0);
  const [f, setF] = useState({ bill: '', amount: '', date: TODAY_ISO, method: 'bank', ref: '' });
  const b = open_.find((x) => x.id === f.bill);
  const shown = all.find((x) => x.id === f.bill);
  useEffect(() => {
    if (!open) return;
    const x = open_.find((y) => y.id === billId);
    setF({ bill: x?.id || '', amount: x ? String(x.balance) : '', date: TODAY_ISO, method: 'bank', ref: '' });
  }, [open, billId]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const amount = Number(f.amount);
  const tooMuch = b && amount > b.balance + 1e-6;
  const valid = b && amount > 0 && !tooMuch && f.date;
  const save = () => {
    if (!valid) return;
    act.payBill(b.id, { amount, date: f.date, method: f.method, ref: f.ref.trim() });
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} width={520} title={t('finance.payables.payTitle')} footer={<Btn disabled={!valid} onClick={save}>{t('finance.payables.paySave')}</Btn>}>
      <div className="space-y-3">
        <Field label={t('finance.payables.payBill')} hint={b ? `${b.vendorName} · ${b.vendorInvoice} · ${t('finance.payables.col.due')} ${fmtDay(b.dueDate)}` : t('finance.payables.payPick')}>
          <select
            value={f.bill}
            onChange={(e) => {
              const x = open_.find((y) => y.id === e.target.value);
              setF((s) => ({ ...s, bill: e.target.value, amount: x ? String(x.balance) : '' }));
            }}
            className={inputCls}
            aria-label={t('finance.payables.payBill')}
          >
            <option value="">—</option>
            {open_.map((x) => (
              <option key={x.id} value={x.id}>
                {x.number} · {x.vendorName} · {fmtMoney(x.balance, x.currency)}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={`${t('finance.payables.payAmount')}${b ? ` (${b.currency})` : ''}`} hint={tooMuch ? t('finance.payables.tooMuch', { balance: fmtMoney(b.balance, b.currency) }) : null}>
            <input type="number" min="0" step="any" value={f.amount} onChange={set('amount')} className={inputCls} aria-label={t('finance.payables.payAmount')} />
          </Field>
          <Field label={t('finance.payables.payDate')}>
            <input type="date" value={f.date} max={TODAY_ISO} onChange={set('date')} className={inputCls} />
          </Field>
          <Field label={t('finance.payment.method')}>
            <select value={f.method} onChange={set('method')} className={inputCls}>
              {['bank', 'cash', 'card'].map((m) => (
                <option key={m} value={m}>{t(`finance.method.${m}`)}</option>
              ))}
            </select>
          </Field>
          <Field label={t('finance.payment.ref')}>
            <input value={f.ref} onChange={set('ref')} placeholder="VCB 000-000" className={inputCls} />
          </Field>
        </div>
        {shown?.payments?.length > 0 && (
          <div>
            <p className="mb-1 text-[12px] font-semibold text-ink-2">{t('finance.payables.history')}</p>
            {shown.payments.map((p) => (
              <p key={p.id} className="text-[12px] text-ink-3">
                {p.number} · {fmtDay(p.date)} · {fmtMoney(p.amount, p.currency)}
              </p>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
