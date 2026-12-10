// Journal entries on the server: posted entries (never edited; fixed by a reversing entry) and manual drafts
// (draft → post → reversed). Debit must equal credit before an entry can be posted; the database checks it again.
import { Plus, Printer, Search, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { TODAY_ISO } from '../clock';
import { useI18n } from '../i18n';
import Drawer from '../../ui/Drawer';
import { printHtml } from '../../ui/print';
import { Btn, Card, Empty, Field, Modal, PageHeader, Pill, Reveal, Segmented, inputCls } from '../../ui/ui';
import { FormModal, LoadError, NeedsServer, Row, useAct, useDebounced, useLoad, useMasterApi } from '../master/kit';
import { useBookMoney } from './kit';
import { entryPrintHtml } from './printDocs';
import './messages';

const KIND_TONE = { auto: 'grey', manual: 'blue', reversal: 'red', closing: 'amber', fx_reval: 'amber', opening: 'green' };

export default function Journal({ onNavigate, params }) {
  const api = useMasterApi();
  return api ? <JournalPage api={api} onNavigate={onNavigate} params={params} /> : <NeedsServer />;
}

function JournalPage({ api, onNavigate, params }) {
  const { t } = useI18n();
  const money = useBookMoney();
  const [tab, setTab] = useState('posted');
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const posted = useLoad(() => api.get(`/finance/journal?limit=200${dq ? `&q=${encodeURIComponent(dq)}` : ''}`), [api, dq]);
  const drafts = useLoad(() => api.get('/finance/journal-drafts'), [api]);
  const [openId, setOpenId] = useState(params?.entry || null);
  const [editor, setEditor] = useState(null); // { draft? }
  const reload = () => (posted.reload(), drafts.reload());
  const rows = tab === 'posted' ? posted.data || [] : drafts.data || [];
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('books.eyebrow')} title={t('books.journal.title')} subtitle={t('books.journal.subtitle')} actions={<Btn icon={Plus} onClick={() => setEditor({})}>{t('books.journal.new')}</Btn>} />
      <Reveal className="mt-5 flex flex-wrap items-center gap-3">
        <Segmented value={tab} onChange={setTab} options={[{ value: 'posted', label: t('books.journal.tab.posted') }, { value: 'drafts', label: `${t('books.journal.tab.drafts')}${drafts.data?.length ? ` (${drafts.data.length})` : ''}` }]} />
        {tab === 'posted' && (
          <div className="relative min-w-[220px] flex-1">
            <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('books.journal.search')} aria-label={t('books.journal.search')} className={`${inputCls} pl-9`} />
          </div>
        )}
      </Reveal>
      <LoadError error={tab === 'posted' ? posted.error : drafts.error} onRetry={reload} />
      <Reveal i={1} className="mt-4 space-y-2">
        {!posted.loading && !drafts.loading && rows.length === 0 && <Empty icon={Search} title={tab === 'posted' ? t('books.journal.empty') : t('books.journal.emptyDrafts')} text="" />}
        {tab === 'posted' && rows.map((e) => (
          <button key={e.id} type="button" onClick={() => setOpenId(e.id)} className="block w-full text-left">
            <Card className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5 transition hover:shadow-card">
              <div className="min-w-[200px] flex-1">
                <p className="text-[13px] font-bold text-ink">{e.number}</p>
                <p className="text-[11.5px] text-ink-4">{e.date} · {e.memo}</p>
              </div>
              <p className="text-right text-[12.5px] font-semibold tabular-nums text-ink">{money(e.total)}</p>
              <div className="flex gap-1.5">
                <Pill tone={KIND_TONE[e.kind]}>{t(`books.journal.kind.${e.kind}`)}</Pill>
                {e.reversed_by && <Pill tone="red">{t('books.journal.status.reversed')}</Pill>}
              </div>
            </Card>
          </button>
        ))}
        {tab === 'drafts' && rows.map((d) => (
          <button key={d.id} type="button" onClick={() => setEditor({ draft: d })} className="block w-full text-left">
            <Card className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5 transition hover:shadow-card">
              <div className="min-w-[200px] flex-1">
                <p className="text-[13px] font-bold text-ink">{d.memo || t('books.journal.editorTitle')}</p>
                <p className="text-[11.5px] text-ink-4">{d.date} · {d.lines.length} {t('books.journal.status.draft').toLowerCase()}</p>
              </div>
              <p className="text-right text-[12.5px] font-semibold tabular-nums text-ink">{money(d.debit)}</p>
              <Pill tone={d.balanced ? 'green' : 'amber'}>{d.balanced ? t('books.journal.balanced') : t('books.journal.unbalanced', { diff: money(Math.abs(d.debit - d.credit)) })}</Pill>
            </Card>
          </button>
        ))}
      </Reveal>
      <EntryDrawer api={api} id={openId} onClose={() => setOpenId(null)} onChanged={reload} onNavigate={onNavigate} />
      <Editor api={api} state={editor} onClose={() => setEditor(null)} onSaved={() => (reload(), setEditor(null))} onPosted={(e) => (reload(), setEditor(null), setTab('posted'), setOpenId(e.id))} />
    </div>
  );
}

function EntryDrawer({ api, id, onClose, onChanged, onNavigate }) {
  const { t } = useI18n();
  const act = useAct();
  const money = useBookMoney();
  const d = useLoad(() => (id ? api.get(`/finance/journal/${id}`) : null), [api, id]);
  const e = id ? d.data : null;
  const [rev, setRev] = useState(false);
  const print = async () => {
    const org = await api.get('/finance/org').catch(() => null);
    const le = org?.legalEntities?.find((x) => x.is_default) || org?.legalEntities?.[0];
    const a = le?.address || {};
    printHtml(entryPrintHtml({
      number: e.number, date: e.date, memo: e.memo,
      seller: le ? { name: le.name, taxCode: le.tax_code, address: [a.line, a.district, a.province].filter(Boolean).join(', ') } : null,
      lines: e.lines.map((l) => ({ account: l.account_code, name: l.account_name, partner: l.partner_name, debit: money.fromMinor(l.debit), credit: money.fromMinor(l.credit) })),
    }, t, (n) => money(money.toMinor(n))));
  };
  const canReverse = e && (e.kind === 'manual' || e.kind === 'opening') && !e.reversed_by;
  return (
    <Drawer open={!!id} onClose={onClose} width={560} label={e?.number}>
      {e && (
        <div className="p-6">
          <p className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-4">{e.date}</p>
          <h2 className="mt-1 text-[20px] font-bold text-ink">{e.number}</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Pill tone={KIND_TONE[e.kind]}>{t(`books.journal.kind.${e.kind}`)}</Pill>
            {e.reversed_by && <Pill tone="red">{t('books.journal.reversedBy', { number: e.reversed_by })}</Pill>}
            {e.reversal_of_number && <Pill tone="amber">{t('books.journal.reversalOf', { number: e.reversal_of_number })}</Pill>}
          </div>
          {e.memo && <p className="mt-3 text-[13px] text-ink-2">{e.memo}</p>}
          <section className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[420px] text-[12.5px]">
              <thead>
                <tr className="border-b border-black/10 text-left text-ink-4">
                  <th className="py-1.5 font-medium">{t('books.account')}</th>
                  <th className="py-1.5 text-right font-medium">{t('books.debit')}</th>
                  <th className="py-1.5 text-right font-medium">{t('books.credit')}</th>
                </tr>
              </thead>
              <tbody>
                {e.lines.map((l) => (
                  <tr key={l.line_no} className="border-b border-black/[.05] align-top">
                    <td className="py-2 pr-2">
                      <button type="button" className="text-left font-semibold text-ink hover:underline" onClick={() => onNavigate?.('finance-ledger', { account: l.account_code })}>{l.account_code}</button>
                      <span className="text-ink-3"> · {l.account_name}</span>
                      {l.partner_name && <p className="text-[11.5px] text-ink-4">{l.partner_name}</p>}
                    </td>
                    <td className="py-2 text-right tabular-nums">{money(l.debit, { dash: true })}</td>
                    <td className="py-2 text-right tabular-nums">{money(l.credit, { dash: true })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          {e.kind === 'auto' && <p className="mt-4 text-[12px] text-ink-4">{t('books.journal.autoHint')}</p>}
          <div className="mt-5 flex flex-wrap gap-2">
            <Btn variant="soft" icon={Printer} onClick={print}>{t('books.print.button')}</Btn>
            {canReverse && <Btn variant="soft" onClick={() => setRev(true)}>{t('books.journal.reverse')}</Btn>}
          </div>
          <FormModal
            open={rev}
            onClose={() => setRev(false)}
            title={t('books.journal.reverse')}
            subtitle={e.number}
            fields={[{ key: 'reason', label: t('books.journal.reverseReason'), required: true }, { key: 'date', label: t('books.journal.reverseDate'), type: 'date' }]}
            onSubmit={(v) => act(async () => {
              const r = await api.post(`/finance/journal/${e.id}/reverse`, { reason: v.reason, ...(v.date ? { date: v.date } : {}) }, crypto.randomUUID());
              d.reload();
              onChanged();
              return r;
            }, t('books.journal.reversedOk', { number: '' }).replace(/\s+$/, ''))}
          />
        </div>
      )}
      {d.error && <div className="p-6"><LoadError error={d.error} onRetry={d.reload} /></div>}
    </Drawer>
  );
}

const blankLine = () => ({ key: Math.random().toString(36).slice(2), account: '', debit: '', credit: '', memo: '' });

/** Editor of a manual entry: lines as stacked cards on a phone, a table row from 640px up */
function Editor({ api, state, onClose, onSaved, onPosted }) {
  const { t } = useI18n();
  const act = useAct();
  const money = useBookMoney();
  const open = !!state;
  const draft = state?.draft;
  const accounts = useLoad(() => (open ? api.get('/finance/accounts?active=true') : null), [api, open]);
  const leaves = (accounts.data?.accounts || []).filter((a) => a.leaf && a.type !== 'summary');
  const [date, setDate] = useState(TODAY_ISO);
  const [memo, setMemo] = useState('');
  const [lines, setLines] = useState([blankLine(), blankLine()]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setDate(draft?.date || TODAY_ISO);
    setMemo(draft?.memo || '');
    setLines(draft?.lines?.length ? draft.lines.map((l) => ({ key: Math.random().toString(36).slice(2), account: l.account, debit: l.debit ? money.fromMinor(l.debit) : '', credit: l.credit ? money.fromMinor(l.credit) : '', memo: l.memo || '' })) : [blankLine(), blankLine()]);
  }, [open, draft?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (key, patch) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const payload = lines.filter((l) => l.account && (Number(l.debit) || Number(l.credit))).map((l) => ({ account: l.account, debit: money.toMinor(l.debit), credit: money.toMinor(l.credit), ...(l.memo ? { memo: l.memo } : {}) }));
  const dr = payload.reduce((s, l) => s + l.debit, 0);
  const cr = payload.reduce((s, l) => s + l.credit, 0);
  const balanced = payload.length >= 2 && dr === cr && dr > 0;
  const bothSides = lines.some((l) => Number(l.debit) && Number(l.credit));
  const save = async (andPost) => {
    if (busy) return;
    setBusy(true);
    try {
      const body = { date, memo, lines: payload };
      let d = draft ? await act(() => api.patch(`/finance/journal-drafts/${draft.id}`, { ...body, version: draft.version })) : await act(() => api.post('/finance/journal-drafts', body, crypto.randomUUID()));
      if (!d) return;
      if (andPost) {
        const e = await act(() => api.post(`/finance/journal-drafts/${d.id}/post`, { version: d.version }));
        if (e?.approvalPending) onSaved(d);
        else if (e) onPosted(e);
      } else onSaved(d);
    } finally {
      setBusy(false);
    }
  };
  const discard = () => act(async () => (await api.post(`/finance/journal-drafts/${draft.id}/discard`, { version: draft.version }), onSaved()), t('books.journal.discarded'));
  return (
    <Modal
      open={open}
      onClose={onClose}
      width={760}
      title={draft ? t('books.journal.editTitle') : t('books.journal.editorTitle')}
      subtitle={balanced ? t('books.journal.balanced') : dr || cr ? t('books.journal.unbalanced', { diff: money(Math.abs(dr - cr)) }) : t('books.journal.needLines')}
      footer={
        <>
          {draft && <Btn variant="ghost" onClick={discard}>{t('books.journal.discard')}</Btn>}
          <Btn variant="soft" onClick={() => save(false)} disabled={busy || !payload.length}>{t('books.journal.saveDraft')}</Btn>
          <Btn onClick={() => save(true)} disabled={busy || !balanced || bothSides}>{t('books.journal.post')}</Btn>
        </>
      }
    >
      <div className="space-y-3.5">
        <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
          <Field label={t('books.date')}><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} /></Field>
          <Field label={t('books.memo')}><input value={memo} onChange={(e) => setMemo(e.target.value)} className={inputCls} /></Field>
        </div>
        <datalist id="books-accounts">{leaves.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}</datalist>
        <div className="space-y-2">
          {lines.map((l, i) => (
            <div key={l.key} className="grid grid-cols-[1fr_1fr] gap-2 rounded-xl border border-black/[.07] p-2.5 sm:grid-cols-[minmax(0,1.6fr)_120px_120px_36px] sm:items-center sm:border-0 sm:p-0">
              <input list="books-accounts" value={l.account} onChange={(e) => set(l.key, { account: e.target.value.trim() })} placeholder={t('books.journal.pickAccount')} aria-label={`${t('books.account')} ${i + 1}`} className={`${inputCls} col-span-2 sm:col-span-1`} />
              <input type="number" inputMode="decimal" min="0" value={l.debit} onChange={(e) => set(l.key, { debit: e.target.value, ...(e.target.value ? { credit: '' } : {}) })} placeholder={t('books.journal.amountDr')} aria-label={`${t('books.debit')} ${i + 1}`} className={inputCls} />
              <input type="number" inputMode="decimal" min="0" value={l.credit} onChange={(e) => set(l.key, { credit: e.target.value, ...(e.target.value ? { debit: '' } : {}) })} placeholder={t('books.journal.amountCr')} aria-label={`${t('books.credit')} ${i + 1}`} className={inputCls} />
              <button type="button" onClick={() => setLines((ls) => (ls.length > 2 ? ls.filter((x) => x.key !== l.key) : ls))} aria-label={t('books.journal.removeLine')} className="hidden h-9 w-9 place-items-center rounded-full text-ink-3 hover:bg-black/5 sm:grid"><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Btn variant="soft" icon={Plus} onClick={() => setLines((ls) => [...ls, blankLine()])}>{t('books.journal.addLine')}</Btn>
          <p className="text-[12.5px] tabular-nums text-ink-3">{t('books.debit')} <b className="text-ink">{money(dr)}</b> · {t('books.credit')} <b className="text-ink">{money(cr)}</b></p>
        </div>
      </div>
    </Modal>
  );
}
