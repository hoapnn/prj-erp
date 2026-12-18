// Purchasing on the server: purchase orders (draft → approval by limit → sent → received), vendor bills matched to what
// was received (three-way match), payments, and what is still owed to suppliers. The server decides numbers, totals,
// status and the ledger entries; this screen only asks and shows.
import { Plus, Trash2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { fmtMoney } from '../format';
import { useI18n } from '../i18n';
import { useMasterData } from '../store';
import Drawer from '../../ui/Drawer';
import { Btn, Card, Empty, Field, Modal, PageHeader, Pill, Reveal, Segmented, inputCls } from '../../ui/ui';
import { FormModal, LoadError, NeedsServer, Row, useAct, useLoad, useMasterApi } from './kit';
import './messages.purchasing';

const TONE = { draft: 'grey', pending: 'amber', approved: 'blue', rejected: 'red', sent: 'violet', partial: 'amber', received: 'green', cancelled: 'grey', open: 'blue', paid: 'green' };
const STATUSES = ['draft', 'pending', 'approved', 'sent', 'partial', 'received', 'rejected', 'cancelled'];
const n = (x) => Number(x) || 0;

export default function Purchasing() {
  const api = useMasterApi();
  return api ? <PurchasingPage api={api} /> : <NeedsServer />;
}

function useMoney() {
  const md = useMasterData();
  return (x) => fmtMoney(n(x), md.business.currency);
}

function PurchasingPage({ api }) {
  const { t } = useI18n();
  const [tab, setTab] = useState('orders');
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('master.eyebrow')} title={t('purch.title')} subtitle={t('purch.subtitle')} />
      <Reveal className="mt-5">
        <Segmented value={tab} onChange={setTab} options={['orders', 'bills', 'payables'].map((k) => ({ value: k, label: t(`purch.tab.${k}`) }))} />
      </Reveal>
      {tab === 'orders' && <Orders api={api} />}
      {tab === 'bills' && <Bills api={api} />}
      {tab === 'payables' && <Payables api={api} />}
    </div>
  );
}

function Orders({ api }) {
  const { t } = useI18n();
  const money = useMoney();
  const [status, setStatus] = useState('');
  const list = useLoad(() => api.get(`/purchasing/orders${status ? `?status=${status}` : ''}`), [api, status]);
  const [form, setForm] = useState(false);
  const [openId, setOpenId] = useState(null);
  const rows = list.data || [];
  return (
    <>
      <Reveal i={1} className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={status} onChange={setStatus} options={[{ value: '', label: t('master.all') }, ...STATUSES.map((k) => ({ value: k, label: t(`purch.status.${k}`) }))]} />
        <Btn icon={Plus} onClick={() => setForm(true)}>{t('purch.newOrder')}</Btn>
      </Reveal>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal i={2} className="mt-4 space-y-2">
        {!list.loading && !list.error && rows.length === 0 && <Empty title={t('purch.noOrders')} text="" />}
        {rows.map((o) => (
          <button key={o.id} type="button" onClick={() => setOpenId(o.id)} className="block w-full text-left">
            <Card className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5 transition hover:shadow-card">
              <div className="min-w-[200px] flex-1">
                <p className="text-[13px] font-bold text-ink">{o.number}</p>
                <p className="text-[11.5px] text-ink-4">{o.partner_name} · {String(o.order_date).slice(0, 10)}</p>
              </div>
              <p className="text-right text-[12.5px] font-semibold tabular-nums text-ink">{money(o.total)}</p>
              <Pill tone={TONE[o.status]}>{t(`purch.status.${o.status}`)}</Pill>
            </Card>
          </button>
        ))}
      </Reveal>
      <OrderDrawer api={api} id={openId} onClose={() => setOpenId(null)} onChanged={list.reload} money={money} />
      <OrderForm api={api} open={form} onClose={() => setForm(false)} onSaved={(o) => (list.reload(), setOpenId(o.id))} />
    </>
  );
}

function OrderForm({ api, open, onClose, onSaved }) {
  const { t } = useI18n();
  const act = useAct();
  const suppliers = useLoad(() => (open ? api.get('/partners?role=supplier&active=true&limit=200') : []), [api, open]);
  const products = useLoad(() => (open ? api.get('/products?limit=500&active=true') : []), [api, open]);
  const [partner, setPartner] = useState('');
  const [lines, setLines] = useState([{ productId: '', qty: '', unitPrice: '' }]);
  const [busy, setBusy] = useState(false);
  const set = (i, k, v) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const valid = partner && lines.every((l) => l.productId && n(l.qty) > 0 && l.unitPrice !== '');
  const submit = async () => {
    setBusy(true);
    const r = await act(() => api.post('/purchasing/orders', { partnerId: partner, lines: lines.map((l) => ({ productId: l.productId, qty: n(l.qty), unitPrice: n(l.unitPrice) })) }, crypto.randomUUID()), t('master.saved'));
    setBusy(false);
    if (r && r !== true) {
      setLines([{ productId: '', qty: '', unitPrice: '' }]);
      onSaved(r);
      onClose();
    }
  };
  return (
    <Modal open={open} onClose={onClose} title={t('purch.newOrder')} width={620} footer={<><Btn variant="ghost" onClick={onClose}>{t('master.cancel')}</Btn><Btn onClick={submit} disabled={!valid || busy}>{t('master.save')}</Btn></>}>
      <div className="space-y-3.5">
        <Field label={t('purch.supplier') + ' *'} hint={(suppliers.data || []).length === 0 && !suppliers.loading ? t('purch.noSupplier') : undefined}>
          <select value={partner} onChange={(e) => setPartner(e.target.value)} className={inputCls}>
            <option value="">—</option>
            {(suppliers.data || []).map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
          </select>
        </Field>
        <div className="space-y-2">
          {lines.map((l, i) => (
            <div key={i} className="grid grid-cols-[1fr_88px_28px] items-center gap-2 sm:grid-cols-[1fr_96px_120px_28px]">
              <select value={l.productId} onChange={(e) => set(i, 'productId', e.target.value)} aria-label={t('master.products.product')} className={`${inputCls} col-span-3 sm:col-span-1`}>
                <option value="">{t('master.products.product')}</option>
                {(products.data || []).map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
              </select>
              <input type="number" inputMode="decimal" step="any" value={l.qty} onChange={(e) => set(i, 'qty', e.target.value)} placeholder={t('master.stock.qty')} aria-label={t('master.stock.qty')} className={inputCls} />
              <input type="number" inputMode="decimal" step="any" value={l.unitPrice} onChange={(e) => set(i, 'unitPrice', e.target.value)} placeholder={t('purch.price')} aria-label={t('purch.price')} className={inputCls} />
              <button type="button" aria-label={t('master.remove')} disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} className="grid h-8 w-7 place-items-center text-ink-4 hover:text-ink disabled:opacity-30"><Trash2 size={15} /></button>
            </div>
          ))}
          <Btn variant="soft" icon={Plus} onClick={() => setLines((ls) => [...ls, { productId: '', qty: '', unitPrice: '' }])}>{t('master.stock.addLine')}</Btn>
        </div>
      </div>
    </Modal>
  );
}

/** Quantity per order line (receive: what is still open; bill: what was received and not billed yet) */
function QtyModal({ open, onClose, title, subtitle, lines, field, extra, onSubmit, extraFields = [] }) {
  const { t } = useI18n();
  const [qty, setQty] = useState({});
  const [vals, setVals] = useState({});
  const [busy, setBusy] = useState(false);
  const open_ = lines.map((l) => ({ ...l, open: field === 'receive' ? n(l.qty) - n(l.received_qty) : n(l.received_qty) - n(l.billed_qty) })).filter((l) => l.open > 0);
  const picked = open_.filter((l) => n(qty[l.line_no]) > 0);
  const valid = picked.length > 0 && extraFields.every((f) => !f.required || vals[f.key]);
  const submit = async () => {
    setBusy(true);
    const ok = await onSubmit(picked.map((l) => ({ lineNo: l.line_no, qty: n(qty[l.line_no]) })), vals);
    setBusy(false);
    if (ok) {
      setQty({});
      setVals({});
      onClose();
    }
  };
  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={subtitle} footer={<><Btn variant="ghost" onClick={onClose}>{t('master.cancel')}</Btn><Btn onClick={submit} disabled={!valid || busy}>{t('master.save')}</Btn></>}>
      <div className="space-y-3.5">
        {extraFields.map((f) => (
          <Field key={f.key} label={f.label + (f.required ? ' *' : '')}><input type={f.type || 'text'} value={vals[f.key] ?? ''} onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))} className={inputCls} /></Field>
        ))}
        {open_.length === 0 && <p className="text-[13px] text-ink-3">{t('purch.nothingOpen')}</p>}
        {open_.map((l) => (
          <div key={l.line_no} className="grid grid-cols-[1fr_96px] items-center gap-3">
            <div>
              <p className="text-[13px] font-semibold text-ink">{l.name}</p>
              <p className="text-[11.5px] text-ink-4">{t('purch.open')}: {l.open} {l.unit}</p>
            </div>
            <input type="number" inputMode="decimal" step="any" min="0" max={l.open} value={qty[l.line_no] ?? ''} onChange={(e) => setQty((q) => ({ ...q, [l.line_no]: e.target.value }))} aria-label={l.name} className={inputCls} />
          </div>
        ))}
        {extra}
      </div>
    </Modal>
  );
}

function OrderDrawer({ api, id, onClose, onChanged, money }) {
  const { t } = useI18n();
  const act = useAct();
  const d = useLoad(() => (id ? api.get(`/purchasing/orders/${id}`) : null), [api, id]);
  const o = id ? d.data : null;
  const [modal, setModal] = useState(null);
  const post = (path, body, ok) => act(() => api.post(`/purchasing/orders/${id}/${path}`, body, crypto.randomUUID()).then(() => (d.reload(), onChanged(), true)), ok || t('master.saved'));
  const v = { version: o?.version };
  const canReceive = o && ['approved', 'sent', 'partial'].includes(o.status);
  const canBill = o && o.lines.some((l) => n(l.received_qty) - n(l.billed_qty) > 0);
  return (
    <Drawer open={!!id} onClose={onClose} width={560} label={o?.number}>
      {o && (
        <div className="p-6">
          <p className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-4">{String(o.order_date).slice(0, 10)}</p>
          <h2 className="mt-1 text-[20px] font-bold text-ink">{o.number}</h2>
          <div className="mt-2 flex flex-wrap gap-1.5"><Pill tone={TONE[o.status]}>{t(`purch.status.${o.status}`)}</Pill></div>
          <section className="mt-4">
            <Row label={t('purch.supplier')}>{o.partner_name}</Row>
            <Row label={t('purch.total')}>{money(o.total)} <span className="text-ink-4">({t('purch.vat')} {money(o.vat)})</span></Row>
            {o.decision_note && <Row label={t('purch.decision')}>{o.decision_note}</Row>}
          </section>
          <section className="mt-5">
            {o.lines.map((l) => (
              <Row key={l.line_no} label={`${l.name} · ${money(l.unit_price)}`}>
                {n(l.qty)} {l.unit} · {t('purch.received')} {n(l.received_qty)} · {t('purch.billed')} {n(l.billed_qty)}
              </Row>
            ))}
          </section>
          {(o.receipts.length > 0 || o.bills.length > 0) && (
            <section className="mt-5 text-[12px] text-ink-3">
              {o.receipts.map((r) => <p key={r.id}>{t('purch.receipt')} {r.number} · {String(r.date).slice(0, 10)}</p>)}
              {o.bills.map((b) => <p key={b.id}>{t('purch.bill')} {b.number} · {b.vendor_invoice} · {money(b.total)}</p>)}
            </section>
          )}
          <div className="mt-6 flex flex-wrap gap-2">
            {o.status === 'draft' && <Btn onClick={() => post('submit', v)}>{t('purch.submit')}</Btn>}
            {o.status === 'pending' && <Btn onClick={() => post('decide', { ...v, approve: true })}>{t('purch.approve')}</Btn>}
            {o.status === 'pending' && <Btn variant="soft" onClick={() => setModal('reject')}>{t('purch.reject')}</Btn>}
            {o.status === 'rejected' && <Btn variant="soft" onClick={() => post('reopen', v)}>{t('purch.reopen')}</Btn>}
            {o.status === 'approved' && <Btn variant="soft" onClick={() => post('send', v)}>{t('purch.send')}</Btn>}
            {canReceive && <Btn onClick={() => setModal('receive')}>{t('purch.receive')}</Btn>}
            {canBill && <Btn variant="soft" onClick={() => setModal('bill')}>{t('purch.recordBill')}</Btn>}
            {['draft', 'pending', 'approved', 'sent'].includes(o.status) && <Btn variant="ghost" onClick={() => post('cancel', v)}>{t('purch.cancel')}</Btn>}
          </div>
          <FormModal
            open={modal === 'reject'}
            onClose={() => setModal(null)}
            title={t('purch.reject')}
            fields={[{ key: 'note', label: t('purch.decision'), type: 'textarea', required: true }]}
            onSubmit={(x) => post('decide', { ...v, approve: false, note: x.note })}
          />
          <QtyModal
            open={modal === 'receive'}
            onClose={() => setModal(null)}
            title={t('purch.receive')}
            subtitle={t('purch.receiveHint')}
            lines={o.lines}
            field="receive"
            onSubmit={(lines) => post('receipts', { lines }, t('purch.received'))}
          />
          <QtyModal
            open={modal === 'bill'}
            onClose={() => setModal(null)}
            title={t('purch.recordBill')}
            subtitle={t('purch.billHint')}
            lines={o.lines}
            field="bill"
            extraFields={[{ key: 'vendorInvoice', label: t('purch.vendorInvoice'), required: true }]}
            onSubmit={(lines, x) => post('bills', { vendorInvoice: x.vendorInvoice, lines }, t('purch.billRecorded'))}
          />
        </div>
      )}
    </Drawer>
  );
}

function Bills({ api }) {
  const { t } = useI18n();
  const money = useMoney();
  const [status, setStatus] = useState('open');
  const list = useLoad(() => api.get(`/purchasing/bills${status ? `?status=${status}` : ''}`), [api, status]);
  const [openId, setOpenId] = useState(null);
  const rows = list.data || [];
  return (
    <>
      <Reveal i={1} className="mt-4">
        <Segmented value={status} onChange={setStatus} options={[{ value: 'open', label: t('purch.status.open') }, { value: 'paid', label: t('purch.status.paid') }, { value: '', label: t('master.all') }]} />
      </Reveal>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal i={2} className="mt-4 space-y-2">
        {!list.loading && !list.error && rows.length === 0 && <Empty title={t('purch.noBills')} text="" />}
        {rows.map((b) => (
          <button key={b.id} type="button" onClick={() => setOpenId(b.id)} className="block w-full text-left">
            <Card className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5 transition hover:shadow-card">
              <div className="min-w-[200px] flex-1">
                <p className="text-[13px] font-bold text-ink">{b.number} · {b.vendor_invoice}</p>
                <p className="text-[11.5px] text-ink-4">{b.partner_name} · {t('purch.due')} {String(b.due_date).slice(0, 10)}</p>
              </div>
              <p className="text-right text-[12.5px] tabular-nums text-ink-3">{t('purch.balance')} <b className="text-ink">{money(b.balance)}</b></p>
              <Pill tone={TONE[b.status]}>{t(`purch.status.${b.status}`)}</Pill>
            </Card>
          </button>
        ))}
      </Reveal>
      <BillDrawer api={api} id={openId} onClose={() => setOpenId(null)} onChanged={list.reload} money={money} />
    </>
  );
}

function BillDrawer({ api, id, onClose, onChanged, money }) {
  const { t } = useI18n();
  const act = useAct();
  const d = useLoad(() => (id ? api.get(`/purchasing/bills/${id}`) : null), [api, id]);
  const b = id ? d.data : null;
  const [pay, setPay] = useState(false);
  const [ret, setRet] = useState(false);
  const balance = b ? n(b.total) - n(b.paid) - n(b.returned) : 0;
  return (
    <Drawer open={!!id} onClose={onClose} width={520} label={b?.number}>
      {b && (
        <div className="p-6">
          <p className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-4">{String(b.date).slice(0, 10)}</p>
          <h2 className="mt-1 text-[20px] font-bold text-ink">{b.number}</h2>
          <div className="mt-2 flex flex-wrap gap-1.5"><Pill tone={TONE[b.status]}>{t(`purch.status.${b.status}`)}</Pill></div>
          <section className="mt-4">
            <Row label={t('purch.supplier')}>{b.partner_name}</Row>
            <Row label={t('purch.vendorInvoice')}>{b.vendor_invoice} · {b.order_number}</Row>
            <Row label={t('purch.total')}>{money(b.total)}</Row>
            <Row label={t('purch.paid')}>{money(b.paid)}</Row>
            {n(b.returned) > 0 && <Row label={t('purch.returned')}>{money(b.returned)}</Row>}
            <Row label={t('purch.due')}>{String(b.due_date).slice(0, 10)}</Row>
          </section>
          {b.payments.length > 0 && <section className="mt-5 text-[12px] text-ink-3">{b.payments.map((p) => <p key={p.id}>{p.number} · {String(p.date).slice(0, 10)} · {money(p.amount)} · {t(`purch.method.${p.method}`)}</p>)}</section>}
          {(b.returns || []).length > 0 && <section className="mt-3 text-[12px] text-ink-3">{b.returns.map((r) => <p key={r.id}>{r.number} · {String(r.return_date).slice(0, 10)} · {money(r.total)} · {r.reason}</p>)}</section>}
          {balance > 0 && (
            <div className="mt-6 flex flex-wrap gap-2">
              <Btn onClick={() => setPay(true)}>{t('purch.pay')}</Btn>
              <Btn variant="soft" onClick={() => setRet(true)}><Undo2 size={14} /> {t('purch.returnGoods')}</Btn>
            </div>
          )}
          <ReturnModal open={ret} onClose={() => setRet(false)} bill={b} onSubmit={(lines, reason) => act(() => api.post('/purchasing/returns', { billId: id, reason, lines }, crypto.randomUUID()).then(() => (d.reload(), onChanged(), true)), t('purch.returnedOk'))} />
          <FormModal
            open={pay}
            onClose={() => setPay(false)}
            title={t('purch.pay')}
            subtitle={`${t('purch.balance')}: ${money(balance)}`}
            initial={{ amount: balance, method: 'bank' }}
            fields={[
              { key: 'amount', label: t('purch.amount'), type: 'number', required: true },
              { key: 'method', label: t('purch.methodLabel'), type: 'select', options: ['bank', 'cash'].map((k) => ({ value: k, label: t(`purch.method.${k}`) })) },
            ]}
            onSubmit={(x) => act(() => api.post(`/purchasing/bills/${id}/payments`, { amount: n(x.amount), method: x.method }, crypto.randomUUID()).then(() => (d.reload(), onChanged(), true)), t('purch.paidOk'))}
          />
        </div>
      )}
    </Drawer>
  );
}

function ReturnModal({ open, onClose, bill, onSubmit }) {
  const { t } = useI18n();
  const [qty, setQty] = useState({});
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = (bill?.lines || []).map((l) => ({ ...l, left: n(l.qty) - n(l.returned_qty) })).filter((l) => l.left > 0);
  const picked = rows.filter((l) => n(qty[l.line_no]) > 0);
  const submit = async () => {
    setBusy(true);
    const ok = await onSubmit(picked.map((l) => ({ billLineNo: l.line_no, qty: n(qty[l.line_no]) })), reason.trim());
    setBusy(false);
    if (ok) { setQty({}); setReason(''); onClose(); }
  };
  return (
    <Modal open={open} onClose={onClose} title={t('purch.returnGoods')} subtitle={t('purch.returnHint')} footer={<><Btn variant="ghost" onClick={onClose}>{t('master.cancel')}</Btn><Btn onClick={submit} disabled={busy || picked.length === 0 || reason.trim().length < 3}>{t('master.save')}</Btn></>}>
      <div className="space-y-3.5">
        {rows.map((l) => (
          <div key={l.line_no} className="grid grid-cols-[1fr_96px] items-center gap-3">
            <div>
              <p className="text-[13px] font-semibold text-ink">{l.name}</p>
              <p className="text-[11.5px] text-ink-4">{t('purch.open')}: {l.left} {l.unit}</p>
            </div>
            <input type="number" inputMode="decimal" step="any" min="0" max={l.left} value={qty[l.line_no] ?? ''} onChange={(e) => setQty((q) => ({ ...q, [l.line_no]: e.target.value }))} aria-label={l.name} className={inputCls} />
          </div>
        ))}
        <Field label={t('purch.returnReason')}><input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} /></Field>
      </div>
    </Modal>
  );
}

function Payables({ api }) {
  const { t } = useI18n();
  const money = useMoney();
  const list = useLoad(() => api.get('/purchasing/payables'), [api]);
  const rows = list.data || [];
  const total = rows.reduce((s, r) => s + n(r.balance), 0);
  return (
    <>
      <Reveal i={1} className="mt-4"><p className="text-[13px] text-ink-3">{t('purch.totalOwed')}: <b className="text-ink">{money(total)}</b></p></Reveal>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal i={2} className="mt-4 space-y-2">
        {!list.loading && !list.error && rows.length === 0 && <Empty title={t('purch.noPayables')} text="" />}
        {rows.map((r) => (
          <Card key={r.partner_id} className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5">
            <div className="min-w-[200px] flex-1">
              <p className="text-[13px] font-bold text-ink">{r.name}</p>
              <p className="text-[11.5px] text-ink-4">{r.code} · {t('purch.billCount', { count: r.bills })}</p>
            </div>
            {n(r.overdue) > 0 && <Pill tone="red">{t('purch.overdue')} {money(r.overdue)}</Pill>}
            <p className="w-[130px] text-right text-[12.5px] font-semibold tabular-nums text-ink">{money(r.balance)}</p>
          </Card>
        ))}
      </Reveal>
    </>
  );
}
