// Sales returns on the server: pick an issued invoice and the quantities coming back, receive the goods into stock,
// then raise the credit note (an "adjust down" invoice the e-invoice flow issues like any other).
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../i18n';
import { Btn, Card, Empty, Field, Modal, PageHeader, Pill, Reveal, inputCls } from '../../ui/ui';
import { FormModal, LoadError, NeedsServer, useAct, useLoad, useMasterApi } from './kit';
import './messages.returns';

const TONE = { draft: 'amber', received: 'blue', credited: 'green', cancelled: 'grey' };
const day = (x) => String(x).slice(0, 10);

export default function Returns({ onNavigate }) {
  const api = useMasterApi();
  return api ? <ReturnsPage api={api} onNavigate={onNavigate} /> : <NeedsServer />;
}

function ReturnsPage({ api, onNavigate }) {
  const { t } = useI18n();
  const act = useAct();
  const list = useLoad(() => api.get('/sales/returns'), [api]);
  const [form, setForm] = useState(false);
  const [receiving, setReceiving] = useState(null);
  const warehouses = useLoad(() => (receiving ? api.get('/warehouses') : Promise.resolve([])), [api, receiving]);
  const rows = list.data || [];
  const run = (fn, ok) => act(async () => (await fn(), list.reload(), true), ok);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5" data-screen="returns">
      <PageHeader eyebrow={t('master.eyebrow')} title={t('returns.title')} subtitle={t('returns.subtitle')} actions={<Btn icon={Plus} onClick={() => setForm(true)}>{t('returns.new')}</Btn>} />
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal className="mt-5 space-y-2">
        {!list.loading && !list.error && rows.length === 0 && <Empty title={t('returns.empty')} text="" />}
        {rows.map((r) => (
          <Card key={r.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5" data-return={r.number}>
            <div className="min-w-[220px] flex-1">
              <p className="text-[13px] font-bold text-ink">{r.number} <span className="font-normal text-ink-4">· {r.partner_name}</span></p>
              <p className="text-[11.5px] text-ink-4">{t('returns.invoice')} {r.invoice_number} · {day(r.return_date)} · {r.reason}{r.credit_number ? ` · ${t('returns.creditNote')} ${r.credit_number || ''}` : ''}</p>
            </div>
            <Pill tone={TONE[r.status]}>{t(`returns.status.${r.status}`)}</Pill>
            <div className="flex flex-wrap gap-1.5">
              {r.status === 'draft' && <Btn variant="soft" onClick={() => setReceiving(r)}>{t('returns.receive')}</Btn>}
              {r.status === 'draft' && <Btn variant="ghost" onClick={() => run(() => api.post(`/sales/returns/${r.id}/cancel`, { version: r.version }), t('returns.cancelled_ok'))}>{t('returns.cancel')}</Btn>}
              {r.status === 'received' && <Btn variant="soft" onClick={() => run(() => api.post(`/sales/returns/${r.id}/credit`, { version: r.version }), t('returns.credited_ok'))}>{t('returns.credit')}</Btn>}
              {r.status === 'credited' && <Btn variant="ghost" onClick={() => onNavigate?.('finance-einvoice')}>{t('returns.openInbox')}</Btn>}
            </div>
          </Card>
        ))}
      </Reveal>
      <NewReturn api={api} open={form} onClose={() => setForm(false)} onDone={() => { setForm(false); list.reload(); }} />
      <FormModal
        open={!!receiving}
        onClose={() => setReceiving(null)}
        title={t('returns.receive')}
        subtitle={receiving ? `${receiving.number} · ${t('returns.receiveHint')}` : ''}
        fields={[{ key: 'warehouseId', label: t('returns.warehouse'), type: 'select', optional: true, options: (warehouses.data || []).filter((w) => w.active).map((w) => ({ value: w.id, label: `${w.code} · ${w.name}` })) }]}
        onSubmit={(v) => act(async () => (await api.post(`/sales/returns/${receiving.id}/receive`, { version: receiving.version, ...(v.warehouseId ? { warehouseId: v.warehouseId } : {}) }), list.reload(), true), t('returns.received_ok'))}
      />
    </div>
  );
}

function NewReturn({ api, open, onClose, onDone }) {
  const { t } = useI18n();
  const act = useAct();
  const [invoiceId, setInvoiceId] = useState('');
  const [reason, setReason] = useState('');
  const [qty, setQty] = useState({});
  const invoices = useLoad(() => (open ? api.get('/finance/invoices?full=1') : Promise.resolve([])), [api, open]);
  const eligible = (invoices.data || []).filter((i) => ['issued', 'partial', 'paid'].includes(i.status) && ['original', 'replace'].includes(i.kind));
  const inv = eligible.find((i) => i.id === invoiceId);
  const picked = inv ? inv.lines.filter((l) => Number(qty[l.id]) > 0) : [];
  const submit = () => act(async () => {
    await api.post('/sales/returns', { invoiceId, reason: reason.trim(), lines: picked.map((l) => ({ invoiceLineId: l.id, qty: Number(qty[l.id]) })) }, crypto.randomUUID());
    setInvoiceId(''); setReason(''); setQty({});
    onDone();
    return true;
  }, t('returns.created'));
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('returns.new')}
      footer={<><Btn variant="ghost" onClick={onClose}>{t('master.cancel')}</Btn><Btn onClick={submit} disabled={!inv || picked.length === 0 || reason.trim().length < 3}>{t('master.save')}</Btn></>}
    >
      <div className="space-y-3.5">
        {!invoices.loading && eligible.length === 0 && <p className="text-[12.5px] text-ink-3">{t('returns.noInvoices')}</p>}
        <Field label={t('returns.invoice')}>
          <select value={invoiceId} onChange={(e) => { setInvoiceId(e.target.value); setQty({}); }} className={inputCls}>
            <option value="">{t('returns.pickInvoice')}</option>
            {eligible.map((i) => <option key={i.id} value={i.id}>{i.number} · {i.partner_name}</option>)}
          </select>
        </Field>
        {inv && inv.lines.map((l) => (
          <Field key={l.id} label={`${l.name} (${t('returns.sold', { n: Number(l.qty) })})`}>
            <input type="number" min="0" max={Number(l.qty)} step="any" value={qty[l.id] ?? ''} onChange={(e) => setQty((s) => ({ ...s, [l.id]: e.target.value }))} className={inputCls} aria-label={t('returns.qty')} />
          </Field>
        ))}
        <Field label={t('returns.reason')}><input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} /></Field>
      </div>
    </Modal>
  );
}
