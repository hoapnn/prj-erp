// Replacement / adjustment invoice for an issued invoice (NĐ123): create the draft, then issue it like any invoice.
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../i18n';
import { Btn, Card, Field, PageHeader, Pill, Reveal, inputCls } from '../../ui/ui';
import { LoadError, NeedsServer, useAct, useLoad, useMasterApi } from '../master/kit';
import { useBookMoney } from './kit';

const KINDS = ['replace', 'adjust_up', 'adjust_down', 'adjust_info'];
const VAT = ['exempt', '0', '5', '8', '10'];
const blank = () => ({ name: '', unit: '', qty: 1, unitPrice: 0, vatCode: '10' });

export default function Successor({ params, onNavigate }) {
  const api = useMasterApi();
  if (!api) return <NeedsServer />;
  return <SuccessorPage api={api} id={params?.invoiceId} onNavigate={onNavigate} />;
}

function SuccessorPage({ api, id, onNavigate }) {
  const { t } = useI18n();
  const act = useAct();
  const money = useBookMoney();
  const inv = useLoad(() => (id ? api.get(`/finance/invoices/${id}`) : Promise.resolve(null)), [api, id]);
  const [kind, setKind] = useState('replace');
  const [reason, setReason] = useState('');
  const [lines, setLines] = useState([]);
  const [draft, setDraft] = useState(null);
  const back = () => onNavigate?.('finance-einvoice');
  if (!id) return <div className="px-4 pt-[26px] sm:px-5"><PageHeader eyebrow={t('books.eyebrow')} title={t('books.succ.title')} subtitle={t('books.succ.pickInvoice')} actions={<Btn variant="ghost" onClick={back}>{t('books.succ.back')}</Btn>} /></div>;
  const o = inv.data;
  const set = (i, k, v) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const needLines = kind === 'adjust_up' || kind === 'adjust_down';
  const bad = reason.trim().length < 3 || (needLines && !lines.some((l) => l.name.trim() && Number(l.qty) > 0));
  const create = () => act(async () => {
    const body = { kind, reason: reason.trim() };
    const real = lines.filter((l) => l.name.trim());
    if (real.length && kind !== 'adjust_info') body.lines = real.map((l) => ({ name: l.name.trim(), unit: l.unit, qty: Number(l.qty), unitPrice: Number(l.unitPrice), discountPct: 0, vatCode: l.vatCode }));
    setDraft(await api.post(`/finance/invoices/${id}/successors`, body, crypto.randomUUID()));
    return true;
  }, t('books.succ.created'));
  const issue = () => act(async () => (await api.post(`/finance/invoices/${draft.id}/issue`, { version: draft.version }), back()), t('books.succ.issued'));
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('books.eyebrow')} title={t('books.succ.title')} subtitle={t('books.succ.subtitle')} actions={<Btn variant="ghost" onClick={back}>{t('books.succ.back')}</Btn>} />
      <LoadError error={inv.error} onRetry={inv.reload} />
      {o && (
        <Reveal i={1} className="mt-5">
          <Card className="space-y-4 p-4">
            <p className="text-[13px] text-ink-3">{t('books.succ.original')}: <b className="text-ink">{o.number}</b> · {o.partner_name} · {money(Math.round(Number(o.total) * 10 ** (money.currency === 'VND' ? 0 : 2)))}</p>
            {draft ? (
              <div className="flex flex-wrap items-center gap-3">
                <Pill tone="amber">{t('books.succ.draft', { number: draft.number || draft.id.slice(0, 8) })}</Pill>
                <span className="text-[13px] tabular-nums text-ink">{t('books.succ.total')} {money(Math.round(Number(draft.total) * 10 ** (money.currency === 'VND' ? 0 : 2)))}</span>
                <Btn onClick={issue}>{t('books.succ.issue')}</Btn>
              </div>
            ) : (
              <>
                <Field label={t('books.succ.kind')}>
                  <select value={kind} onChange={(e) => setKind(e.target.value)} className={inputCls}>
                    {KINDS.map((k) => <option key={k} value={k}>{t(`books.succ.kinds.${k}`)}</option>)}
                  </select>
                </Field>
                <Field label={t('books.succ.reason')}>
                  <input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} />
                </Field>
                {kind !== 'adjust_info' && (
                  <div className="space-y-2">
                    <p className="text-[12px] font-semibold text-ink-2">{t('books.succ.lines')} <span className="font-normal text-ink-4">· {kind === 'replace' ? t('books.succ.hintReplace') : t('books.succ.hintAdjust')}</span></p>
                    {lines.map((l, i) => (
                      <div key={i} className="grid grid-cols-2 gap-2 rounded-xl bg-black/[0.03] p-2.5 sm:grid-cols-[2fr_80px_80px_130px_90px_auto]">
                        <input aria-label={t('books.succ.name')} placeholder={t('books.succ.name')} value={l.name} onChange={(e) => set(i, 'name', e.target.value)} className={`${inputCls} col-span-2 sm:col-span-1`} />
                        <input aria-label={t('books.succ.unit')} placeholder={t('books.succ.unit')} value={l.unit} onChange={(e) => set(i, 'unit', e.target.value)} className={inputCls} />
                        <input aria-label={t('books.succ.qty')} type="number" inputMode="decimal" value={l.qty} onChange={(e) => set(i, 'qty', e.target.value)} className={inputCls} />
                        <input aria-label={t('books.succ.price')} type="number" inputMode="decimal" value={l.unitPrice} onChange={(e) => set(i, 'unitPrice', e.target.value)} className={inputCls} />
                        <select aria-label={t('books.succ.vat')} value={l.vatCode} onChange={(e) => set(i, 'vatCode', e.target.value)} className={inputCls}>
                          {VAT.map((v) => <option key={v} value={v}>{v === 'exempt' ? 'KCT' : `${v}%`}</option>)}
                        </select>
                        <Btn variant="ghost" icon={Trash2} aria-label={t('books.succ.removeLine')} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} />
                      </div>
                    ))}
                    <Btn variant="soft" icon={Plus} onClick={() => setLines((ls) => [...ls, blank()])}>{t('books.succ.addLine')}</Btn>
                  </div>
                )}
                <Btn onClick={create} disabled={bad}>{t('books.succ.create')}</Btn>
              </>
            )}
          </Card>
        </Reveal>
      )}
    </div>
  );
}
