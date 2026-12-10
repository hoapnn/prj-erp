// Sales contracts on the server: draft → active → billed each period (draft invoices) → renewed, terminated or expired.
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { fmtMoney } from '../format';
import { useI18n } from '../i18n';
import { useMasterData, useUi } from '../store';
import { Btn, Card, Empty, Field, Modal, PageHeader, Pill, Reveal, Segmented, inputCls } from '../../ui/ui';
import { FormModal, LoadError, NeedsServer, useAct, useLoad, useMasterApi } from './kit';
import './messages.contracts';

const TONE = { draft: 'grey', active: 'green', terminated: 'red', expired: 'amber' };
const day = (x) => String(x).slice(0, 10);
const n = (x) => Number(x) || 0;
const VAT = ['', 'exempt', '0', '5', '8', '10'];

export default function Contracts({ onNavigate }) {
  const api = useMasterApi();
  return api ? <ContractsPage api={api} onNavigate={onNavigate} /> : <NeedsServer />;
}

function ContractsPage({ api, onNavigate }) {
  const { t } = useI18n();
  const act = useAct();
  const { toast } = useUi();
  const md = useMasterData();
  const money = (x) => fmtMoney(n(x), md.business.currency);
  const [filter, setFilter] = useState('');
  const [form, setForm] = useState(false);
  const [renewing, setRenewing] = useState(null);
  const [ending, setEnding] = useState(null);
  const list = useLoad(() => api.get(`/sales/contracts${filter ? `?status=${filter}` : ''}`), [api, filter]);
  const rows = list.data || [];
  const dueCount = rows.filter((r) => r.due).length;
  const run = (fn, ok) => act(async () => { const r = await fn(); list.reload(); if (typeof ok === 'function') toast(ok(r)); return r || true; }, typeof ok === 'string' ? ok : undefined);
  const billedMsg = (r) => { const k = r.invoices?.length ?? r.invoices ?? 0; return k ? t('contracts.billed', { n: k }) : t('contracts.none'); };
  const post = (path, body) => api.post(`/sales/contracts${path}`, body, crypto.randomUUID());
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5" data-screen="contracts">
      <PageHeader eyebrow={t('master.eyebrow')} title={t('contracts.title')} subtitle={t('contracts.subtitle')} actions={<Btn icon={Plus} onClick={() => setForm(true)}>{t('contracts.new')}</Btn>} />
      <Reveal className="mt-5 flex flex-wrap items-center gap-2">
        <Segmented value={filter} onChange={setFilter} options={['', 'active', 'draft', 'expired', 'terminated'].map((k) => ({ value: k, label: k ? t(`contracts.status.${k}`) : t('master.all') }))} />
        {dueCount > 0 && <Btn className="ml-auto" variant="soft" onClick={() => run(() => post('/run-due', {}), billedMsg)}>{t('contracts.runDue')} ({dueCount})</Btn>}
      </Reveal>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal i={1} className="mt-4 space-y-2">
        {!list.loading && !list.error && rows.length === 0 && <Empty title={t('contracts.empty')} text="" />}
        {rows.map((c) => (
          <Card key={c.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5" data-contract={c.number}>
            <div className="min-w-[220px] flex-1">
              <p className="text-[13px] font-bold text-ink">{c.number} <span className="font-normal text-ink-4">· {c.partner_name}</span></p>
              <p className="text-[11.5px] text-ink-4">{c.title} · {t(`contracts.cycles.${c.cycle}`)} · {money(c.period_net)} {t('contracts.perPeriod')} · {day(c.start_date)} → {c.end_date ? day(c.end_date) : '…'}{c.next_billing ? ` · ${t('contracts.nextBilling')} ${day(c.next_billing)}` : ''}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {c.due && <Pill tone="amber">{t('contracts.due')}</Pill>}
              <Pill tone={TONE[c.status]}>{t(`contracts.status.${c.status}`)}</Pill>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {c.status === 'draft' && <Btn variant="soft" onClick={() => run(() => post(`/${c.id}/activate`, { version: c.version }), t('contracts.activated'))}>{t('contracts.activate')}</Btn>}
              {c.status === 'active' && <Btn variant="soft" onClick={() => run(() => post(`/${c.id}/bill`, { version: c.version }), billedMsg)}>{t('contracts.bill')}</Btn>}
              {c.status === 'active' && <Btn variant="ghost" onClick={() => setRenewing(c)}>{t('contracts.renew')}</Btn>}
              {c.status === 'active' && <Btn variant="ghost" onClick={() => setEnding(c)}>{t('contracts.terminate')}</Btn>}
              {n(c.billed_periods) > 0 && <Btn variant="ghost" onClick={() => onNavigate?.('finance-invoices')}>{t('contracts.openInvoices')}</Btn>}
            </div>
          </Card>
        ))}
      </Reveal>
      <NewContract api={api} open={form} onClose={() => setForm(false)} onDone={() => { setForm(false); list.reload(); }} />
      <FormModal
        open={!!renewing}
        onClose={() => setRenewing(null)}
        title={t('contracts.renew')}
        subtitle={renewing ? renewing.number : ''}
        fields={[{ key: 'endDate', label: t('contracts.newEnd'), type: 'date', required: true }]}
        onSubmit={(v) => run(() => post(`/${renewing.id}/renew`, { endDate: v.endDate, version: renewing.version }), t('contracts.renewed'))}
      />
      <FormModal
        open={!!ending}
        onClose={() => setEnding(null)}
        title={t('contracts.terminate')}
        subtitle={ending ? ending.number : ''}
        fields={[{ key: 'reason', label: t('contracts.reason'), required: true }]}
        onSubmit={(v) => run(() => post(`/${ending.id}/terminate`, { reason: v.reason, version: ending.version }), t('contracts.terminated'))}
      />
    </div>
  );
}

function NewContract({ api, open, onClose, onDone }) {
  const { t } = useI18n();
  const act = useAct();
  const blank = () => ({ partnerId: '', title: '', terms: '', startDate: '', endDate: '', cycle: 'month', autoRenew: false, lines: [{ name: '', qty: '1', unitPrice: '', vatCode: '10' }] });
  const [f, setF] = useState(blank);
  const customers = useLoad(() => (open ? api.get('/partners?role=customer&limit=200') : Promise.resolve([])), [api, open]);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const setLine = (i, k, v) => setF((s) => ({ ...s, lines: s.lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)) }));
  const valid = f.partnerId && f.title.trim().length >= 2 && f.startDate && f.lines.every((l) => l.name.trim() && n(l.qty) > 0 && l.unitPrice !== '');
  const submit = () => act(async () => {
    await api.post('/sales/contracts', {
      partnerId: f.partnerId, title: f.title.trim(), terms: f.terms, startDate: f.startDate, ...(f.endDate ? { endDate: f.endDate } : {}), cycle: f.cycle, autoRenew: f.autoRenew,
      lines: f.lines.map((l) => ({ name: l.name.trim(), qty: n(l.qty), unitPrice: n(l.unitPrice), ...(l.vatCode ? { vatCode: l.vatCode } : {}) })),
    }, crypto.randomUUID());
    setF(blank());
    onDone();
    return true;
  }, t('contracts.created'));
  return (
    <Modal open={open} onClose={onClose} title={t('contracts.new')} footer={<><Btn variant="ghost" onClick={onClose}>{t('master.cancel')}</Btn><Btn onClick={submit} disabled={!valid}>{t('master.save')}</Btn></>}>
      <div className="space-y-3.5">
        <Field label={`${t('contracts.customer')} *`}>
          <select value={f.partnerId} onChange={set('partnerId')} className={inputCls}>
            <option value="">—</option>
            {(customers.data || []).map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
          </select>
        </Field>
        <Field label={`${t('contracts.titleLabel')} *`}><input value={f.title} onChange={set('title')} className={inputCls} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`${t('contracts.start')} *`}><input type="date" value={f.startDate} onChange={set('startDate')} className={inputCls} /></Field>
          <Field label={t('contracts.end')}><input type="date" value={f.endDate} onChange={set('endDate')} className={inputCls} /></Field>
        </div>
        <Field label={t('contracts.cycle')}>
          <select value={f.cycle} onChange={set('cycle')} className={inputCls}>{['month', 'quarter', 'year'].map((k) => <option key={k} value={k}>{t(`contracts.cycles.${k}`)}</option>)}</select>
        </Field>
        <label className="flex items-center gap-2 text-[12.5px] text-ink-2"><input type="checkbox" checked={f.autoRenew} onChange={(e) => setF((s) => ({ ...s, autoRenew: e.target.checked }))} /> {t('contracts.autoRenew')}</label>
        <p className="pt-1 text-[11.5px] font-bold uppercase tracking-wide text-ink-4">{t('contracts.lines')}</p>
        {f.lines.map((l, i) => (
          <div key={i} className="grid grid-cols-[1fr_64px_96px_64px_28px] items-end gap-2">
            <input value={l.name} onChange={(e) => setLine(i, 'name', e.target.value)} placeholder={t('contracts.lineName')} aria-label={t('contracts.lineName')} className={inputCls} />
            <input type="number" min="0" step="any" value={l.qty} onChange={(e) => setLine(i, 'qty', e.target.value)} aria-label={t('contracts.qty')} className={inputCls} />
            <input type="number" min="0" step="any" value={l.unitPrice} onChange={(e) => setLine(i, 'unitPrice', e.target.value)} aria-label={t('contracts.price')} className={inputCls} />
            <select value={l.vatCode} onChange={(e) => setLine(i, 'vatCode', e.target.value)} aria-label={t('contracts.vat')} className={inputCls}>{VAT.map((v) => <option key={v} value={v}>{v ? `${v}${/^\d/.test(v) ? '%' : ''}` : '—'}</option>)}</select>
            <button type="button" aria-label="remove" disabled={f.lines.length === 1} onClick={() => setF((s) => ({ ...s, lines: s.lines.filter((_, j) => j !== i) }))} className="grid h-9 w-7 place-items-center text-ink-4 disabled:opacity-30"><Trash2 size={14} /></button>
          </div>
        ))}
        <Btn variant="ghost" icon={Plus} onClick={() => setF((s) => ({ ...s, lines: [...s.lines, { name: '', qty: '1', unitPrice: '', vatCode: '10' }] }))}>{t('contracts.addLine')}</Btn>
      </div>
    </Modal>
  );
}
