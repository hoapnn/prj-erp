// Record money received against an issued invoice (part or all of the balance).
import { useEffect, useState } from 'react';
import { TODAY_ISO, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { Btn, Field, Modal, inputCls } from '../../../ui/ui';
import { useFinanceActions, useInvoices } from '../store';

export default function PaymentModal({ open, onClose, invoiceId }) {
  const { t } = useI18n();
  const act = useFinanceActions();
  const open_ = useInvoices().filter((i) => i.status === 'issued' && i.balance > 0);
  const [f, setF] = useState({ invoice: '', amount: '', date: TODAY_ISO, method: 'bank', ref: '' });
  const inv = open_.find((i) => i.id === f.invoice);
  useEffect(() => {
    if (!open) return;
    const i = open_.find((x) => x.id === invoiceId);
    setF({ invoice: i?.id || '', amount: i ? String(i.balance) : '', date: TODAY_ISO, method: 'bank', ref: '' });
  }, [open, invoiceId]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const amount = Number(f.amount);
  const tooMuch = inv && amount > inv.balance + 1e-6;
  const valid = inv && amount > 0 && !tooMuch && f.date;
  const save = () => {
    if (!valid) return;
    act.pay(inv.id, { amount, date: f.date, method: f.method, ref: f.ref.trim() });
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} width={520} title={t('finance.payment.title')} footer={<Btn disabled={!valid} onClick={save}>{t('finance.payment.save')}</Btn>}>
      <div className="space-y-3">
        <Field label={t('finance.payment.invoice')} hint={inv ? `${inv.company} · ${t('finance.invoice.balance')} ${fmtMoney(inv.balance, inv.currency)}` : t('finance.payment.pick')}>
          <select
            value={f.invoice}
            onChange={(e) => {
              const i = open_.find((x) => x.id === e.target.value);
              setF((s) => ({ ...s, invoice: e.target.value, amount: i ? String(i.balance) : '' }));
            }}
            className={inputCls}
            aria-label={t('finance.payment.invoice')}
          >
            <option value="">—</option>
            {open_.map((i) => (
              <option key={i.id} value={i.id}>
                {i.number} · {i.company} · {fmtMoney(i.balance, i.currency)}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={`${t('finance.payment.amount')}${inv ? ` (${inv.currency})` : ''}`} hint={tooMuch ? t('finance.payment.tooMuch', { balance: fmtMoney(inv.balance, inv.currency) }) : null}>
            <input type="number" min="0" step="any" value={f.amount} onChange={set('amount')} className={inputCls} aria-label={t('finance.payment.amount')} />
          </Field>
          <Field label={t('finance.payment.date')}>
            <input type="date" value={f.date} max={TODAY_ISO} onChange={set('date')} className={inputCls} />
          </Field>
          <Field label={t('finance.payment.method')}>
            <select value={f.method} onChange={set('method')} className={inputCls}>
              {['bank', 'cash', 'card'].map((m) => (
                <option key={m} value={m}>
                  {t(`finance.method.${m}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('finance.payment.ref')}>
            <input value={f.ref} onChange={set('ref')} placeholder="VCB 000-000" className={inputCls} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
