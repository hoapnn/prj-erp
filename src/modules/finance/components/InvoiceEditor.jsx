// Create or edit a draft invoice. Invoices made from a Sales order arrive here already filled in.
import { useEffect, useMemo, useState } from 'react';
import { TODAY_ISO, addDays } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useMasterData, useUi } from '../../../platform/store';
import { LinesEditor, TotalsBox, linesValid, newLine } from '../../../ui/LinesEditor';
import { Btn, Field, Modal, inputCls } from '../../../ui/ui';
import { useFinance, useFinanceActions } from '../store';

export default function InvoiceEditor({ open, onClose, invoice, onCreated }) {
  const { t } = useI18n();
  const md = useMasterData();
  const act = useFinanceActions();
  const terms = useFinance((s) => s.terms);
  const { toast } = useUi();
  const customers = useMemo(() => md.partners.filter((p) => p.roles.includes('customer')).sort((a, b) => a.name.localeCompare(b.name)), [md.partners]);
  const blank = () => ({ company: '', contactName: '', currency: md.business.currency, issueDate: TODAY_ISO, dueDate: addDays(TODAY_ISO, terms), notes: '', lines: [newLine(md.products[0])] });
  const [f, setF] = useState(blank);
  useEffect(() => {
    if (open) setF(invoice ? { ...invoice, notes: invoice.notes || '' } : blank());
  }, [open, invoice?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const valid = f.company && linesValid(f.lines) && f.dueDate >= f.issueDate;
  const fields = () => ({ company: f.company, contactName: f.contactName.trim(), currency: f.currency, issueDate: f.issueDate, dueDate: f.dueDate, notes: f.notes.trim(), lines: f.lines });
  const save = (issue) => {
    if (!valid) return;
    let inv = invoice;
    if (invoice) act.update(invoice.id, fields());
    else {
      inv = act.create(fields());
      toast(t('finance.invoice.created', { company: inv.company }));
      onCreated?.(inv);
    }
    if (issue) act.issue(inv.id);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      width={900}
      title={invoice ? t('finance.invoice.edit') : t('finance.invoice.new')}
      subtitle={invoice?.orderNumber ? t('finance.invoice.fromOrder', { number: invoice.orderNumber }) : t('finance.invoice.draftHint')}
      footer={
        <>
          <Btn variant="soft" disabled={!valid} onClick={() => save(false)}>
            {t('finance.invoice.save')}
          </Btn>
          <Btn disabled={!valid} onClick={() => save(true)}>
            {t('finance.invoice.issue')}
          </Btn>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t('finance.invoice.customer')} hint={f.company ? null : t('finance.invoice.pickCustomer')}>
            <select value={f.company} onChange={set('company')} disabled={!!invoice?.order} className={inputCls}>
              <option value="">—</option>
              {customers.map((p) => (
                <option key={p.id} value={p.name}>
                  {p.code} · {p.name}
                </option>
              ))}
              {f.company && !customers.some((p) => p.name === f.company) && <option value={f.company}>{f.company}</option>}
            </select>
          </Field>
          <Field label={t('finance.invoice.contact')}>
            <input value={f.contactName} onChange={set('contactName')} className={inputCls} />
          </Field>
          <Field label={t('finance.invoice.currency')}>
            <select value={f.currency} onChange={set('currency')} disabled={!!invoice?.order} className={inputCls}>
              {md.business.currencies.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label={t('finance.invoice.issueDate')}>
            <input type="date" value={f.issueDate} onChange={set('issueDate')} className={inputCls} />
          </Field>
          <Field label={t('finance.invoice.dueDate')}>
            <input type="date" value={f.dueDate} min={f.issueDate} onChange={set('dueDate')} className={inputCls} />
          </Field>
        </div>
        <LinesEditor lines={f.lines} onChange={(lines) => setF((s) => ({ ...s, lines }))} currency={f.currency} />
        <div className="grid gap-4 sm:grid-cols-[1fr_300px]">
          <Field label={t('finance.invoice.notes')}>
            <textarea rows={4} value={f.notes} onChange={set('notes')} className={`${inputCls} !h-auto py-2.5`} />
          </Field>
          <TotalsBox lines={f.lines} currency={f.currency} />
        </div>
      </div>
    </Modal>
  );
}
