// Bank reconciliation: accounts, CSV statement import, match every line with a receipt or invoice, undo with a reason.
import { Landmark, Plus, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { detectMapping, sumLines } from '../bank/csvMap.js';
import { fmtMoney } from '../format';
import { useI18n } from '../i18n';
import { Btn, Card, Empty, Field, PageHeader, Pill, Reveal, inputCls } from '../../ui/ui';
import { FormModal, LoadError, NeedsServer, useAct, useLoad, useMasterApi } from '../master/kit';
import { parseCsv, parseDate, sha256Hex, toRecords } from './importFile';
import './kit';

export default function BankRecon() {
  const api = useMasterApi();
  return api ? <BankPage api={api} /> : <NeedsServer />;
}

function BankPage({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const accounts = useLoad(() => api.get('/finance/bank-accounts'), [api]);
  const [accId, setAccId] = useState(null);
  const [stmtId, setStmtId] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const list = accounts.data || [];
  const acc = list.find((a) => a.id === accId) || list.find((a) => a.active) || list[0];
  const statements = useLoad(() => (acc ? api.get(`/finance/bank-statements?bankAccountId=${acc.id}`) : Promise.resolve([])), [api, acc?.id]);
  const toggle = (a) => act(async () => (await api.patch(`/finance/bank-accounts/${a.id}`, { version: a.version, active: !a.active }), accounts.reload()), t('books.bank.saved'));
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('books.eyebrow')}
        title={t('books.bank.title')}
        subtitle={t('books.bank.subtitle')}
        actions={<div className="flex gap-2"><Btn variant="soft" icon={Plus} onClick={() => setAddOpen(true)}>{t('books.bank.addAccount')}</Btn>{acc && <Btn icon={Upload} onClick={() => (setImporting(true), setStmtId(null))}>{t('books.bank.importStatement')}</Btn>}</div>}
      />
      <LoadError error={accounts.error} onRetry={accounts.reload} />
      {!accounts.loading && !accounts.error && list.length === 0 && <Reveal className="mt-5"><Empty icon={Landmark} title={t('books.bank.noAccounts')} text={t('books.bank.noAccountsText')} /></Reveal>}
      <Reveal i={1} className="mt-5 flex gap-2 overflow-x-auto pb-1">
        {list.map((a) => (
          <button key={a.id} type="button" onClick={() => (setAccId(a.id), setStmtId(null), setImporting(false))} aria-pressed={acc?.id === a.id}
            className={`min-w-[220px] rounded-2xl p-3 text-left shadow-chip ${acc?.id === a.id ? 'bg-white ring-2 ring-brand-400' : 'bg-white/70'} ${a.active ? '' : 'opacity-60'}`}>
            <p className="text-[13px] font-bold text-ink">{a.bank_code} · {a.account_no}</p>
            <p className="truncate text-[11.5px] text-ink-4">{a.account_name} · {a.currency} · {a.gl_account_code}</p>
            <p className="mt-1.5"><Pill tone={a.open_lines ? 'amber' : 'green'}>{a.open_lines ? t('books.bank.openLines', { n: a.open_lines }) : t('books.bank.allMatched')}</Pill></p>
          </button>
        ))}
      </Reveal>
      {acc && (
        <div className="mt-2 flex gap-2">
          <Btn variant="ghost" onClick={() => toggle(acc)}>{acc.active ? t('books.bank.stop') : t('books.bank.resume')}</Btn>
        </div>
      )}
      {acc && importing && <ImportStatement api={api} acc={acc} onDone={(id) => (setImporting(false), accounts.reload(), statements.reload(), setStmtId(id))} onCancel={() => setImporting(false)} />}
      {acc && !importing && !stmtId && (
        <Reveal i={2} className="mt-5">
          <h2 className="mb-2 text-[14px] font-bold text-ink">{t('books.bank.statements')}</h2>
          <LoadError error={statements.error} onRetry={statements.reload} />
          {!statements.loading && !statements.error && (statements.data || []).length === 0 && <Empty title={t('books.bank.noStatements')} text="" />}
          <div className="space-y-1.5">
            {(statements.data || []).map((s) => (
              <Card key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 p-3">
                <p className="min-w-[200px] flex-1 text-[13px] font-semibold text-ink">{s.period_from} → {s.period_to}</p>
                <Pill tone={s.matched === s.lines ? 'green' : 'amber'}>{t('books.bank.linesMatched', { m: s.matched, n: s.lines })}</Pill>
                <Btn variant="soft" onClick={() => setStmtId(s.id)}>{t('books.bank.open')}</Btn>
              </Card>
            ))}
          </div>
        </Reveal>
      )}
      {acc && stmtId && <Statement api={api} acc={acc} id={stmtId} onBack={() => (setStmtId(null), accounts.reload(), statements.reload())} />}
      <FormModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={t('books.bank.addAccount')}
        fields={[
          { key: 'bankCode', label: t('books.bank.bankCode'), required: true },
          { key: 'bankName', label: t('books.bank.bankName'), required: true },
          { key: 'accountNo', label: t('books.bank.accountNo'), required: true },
          { key: 'accountName', label: t('books.bank.accountName'), required: true },
          { key: 'glAccountCode', label: t('books.bank.gl'), default: '112', required: true },
          { key: 'currency', label: t('books.bank.currency'), default: 'VND', required: true },
          { key: 'isDefault', label: t('books.bank.isDefault'), type: 'bool' },
        ]}
        onSubmit={(v) => act(async () => (await api.post('/finance/bank-accounts', { ...v, bankCode: v.bankCode.toUpperCase(), currency: v.currency.toUpperCase() }, crypto.randomUUID()), accounts.reload(), true), t('books.bank.saved'))}
      />
    </div>
  );
}

function ImportStatement({ api, acc, onDone, onCancel }) {
  const { t } = useI18n();
  const act = useAct();
  const ref = useRef(null);
  const [f, setF] = useState(null); // { name, sha, records, mapping, missing }
  const [opening, setOpening] = useState('');
  const [closing, setClosing] = useState('');
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const records = toRecords(parseCsv(text));
    const { mapping, missing } = detectMapping(Object.keys(records[0] || {}));
    setF({ name: file.name, sha: sha256Hex(text), records, mapping, missing });
    setClosing('');
  };
  const dates = f && !f.missing.length ? f.records.map((r) => parseDate(r[f.mapping.date])).filter(Boolean).sort() : [];
  const sum = f && !f.missing.length ? sumLines(f.records, f.mapping) : 0;
  const suggested = Number(opening || 0) + sum;
  const ok = f && !f.missing.length && opening !== '' && closing !== '' && dates.length;
  const save = () => act(async () => {
    const rows = f.records.map(({ line, ...r }) => r); // eslint-disable-line no-unused-vars
    const s = await api.post('/finance/bank-statements', { bankAccountId: acc.id, periodFrom: dates[0], periodTo: dates[dates.length - 1], openingBalance: Number(opening), closingBalance: Number(closing), fileSha256: f.sha, mapping: f.mapping, rows }, crypto.randomUUID());
    onDone(s.id);
    return true;
  }, t('books.bank.imported'));
  return (
    <Reveal i={2} className="mt-5">
      <Card className="space-y-3 p-4">
        <input ref={ref} type="file" accept=".csv,text/csv" onChange={pick} className="hidden" aria-label={t('books.bank.file')} />
        <div className="flex flex-wrap gap-2">
          <Btn variant="soft" icon={Upload} onClick={() => ref.current?.click()}>{t('books.bank.pick')}</Btn>
          <Btn variant="ghost" onClick={onCancel}>{t('books.bank.back')}</Btn>
        </div>
        {f && <p className="text-[12.5px] text-ink-3">{f.name} · {t('books.bank.rowsRead', { n: f.records.length })}</p>}
        {f?.missing.length > 0 && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{t('books.bank.cantMap', { cols: f.missing.map((m) => t(`books.bank.cols.${m}`)).join(', ') })}</p>}
        {f && !f.missing.length && (
          <div className="grid max-w-[640px] gap-3 sm:grid-cols-2">
            <Field label={t('books.bank.from')}><input readOnly value={dates[0] || ''} className={inputCls} /></Field>
            <Field label={t('books.bank.to')}><input readOnly value={dates[dates.length - 1] || ''} className={inputCls} /></Field>
            <Field label={t('books.bank.opening')}><input type="number" inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} className={inputCls} /></Field>
            <Field label={t('books.bank.closing')} hint={opening !== '' ? t('books.bank.suggested', { v: fmtMoney(suggested, acc.currency) }) : undefined}>
              <input type="number" inputMode="decimal" value={closing} onChange={(e) => setClosing(e.target.value)} onFocus={() => closing === '' && opening !== '' && setClosing(String(suggested))} className={inputCls} />
            </Field>
          </div>
        )}
        <Btn disabled={!ok} onClick={save}>{t('books.bank.importStatement')}</Btn>
      </Card>
    </Reveal>
  );
}

function Statement({ api, acc, id, onBack }) {
  const { t } = useI18n();
  const st = useLoad(() => api.get(`/finance/bank-statements/${id}`), [api, id]);
  const [openLine, setOpenLine] = useState(null);
  const lines = st.data?.lines || [];
  const state = (l) => (Number(l.open) <= 0 ? 'matched' : Number(l.matched) > 0 ? 'partial' : 'unmatched');
  return (
    <Reveal i={2} className="mt-5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[14px] font-bold text-ink">{st.data ? `${st.data.period_from} → ${st.data.period_to}` : ''}</h2>
        <Btn variant="ghost" onClick={onBack}>{t('books.bank.back')}</Btn>
      </div>
      <LoadError error={st.error} onRetry={st.reload} />
      <div className="space-y-1.5">
        {lines.map((l) => (
          <Card key={l.id} className="p-3" data-line={l.line_no}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span className="w-[86px] text-[12px] text-ink-4">{l.txn_date}</span>
              <p className="min-w-[180px] flex-1 truncate text-[13px] text-ink">{l.description}{l.bank_ref ? <span className="text-ink-4"> · {l.bank_ref}</span> : null}</p>
              <span className={`w-[120px] text-right text-[13px] font-semibold tabular-nums ${Number(l.amount) < 0 ? 'text-red-700' : 'text-ink'}`}>{fmtMoney(Number(l.amount), acc.currency)}</span>
              <Pill tone={{ matched: 'green', partial: 'amber', unmatched: 'grey' }[state(l)]}>{t(`books.bank.${state(l)}`)}</Pill>
              <Btn variant="soft" onClick={() => setOpenLine(openLine === l.id ? null : l.id)}>{t('books.bank.match')}</Btn>
            </div>
            {openLine === l.id && <LineMatch api={api} line={l} currency={acc.currency} onChanged={st.reload} />}
          </Card>
        ))}
      </div>
    </Reveal>
  );
}

function LineMatch({ api, line, currency, onChanged }) {
  const { t } = useI18n();
  const act = useAct();
  const incoming = Number(line.amount) > 0;
  const sug = useLoad(() => (incoming ? api.get(`/finance/bank-lines/${line.id}/suggestions`) : Promise.resolve([])), [api, line.id, line.matched]);
  const recs = useLoad(() => api.get(`/finance/bank-lines/${line.id}/reconciliations`), [api, line.id, line.matched]);
  const [undo, setUndo] = useState(null);
  const refresh = () => (onChanged(), sug.reload(), recs.reload());
  const done = (fn) => act(async () => (await fn(), refresh()), t('books.bank.done'));
  return (
    <div className="mt-3 space-y-2 border-t border-black/[.05] pt-3">
      {(recs.data || []).map((r) => (
        <div key={r.id} className="flex flex-wrap items-center gap-3 text-[12.5px] text-ink-3">
          <span>{t('books.bank.current')} <b>{r.receipt_number || r.entry_number}</b> · {fmtMoney(Number(r.amount), currency)}</span>
          <Btn variant="ghost" onClick={() => setUndo(r)}>{t('books.bank.undo')}</Btn>
        </div>
      ))}
      {!incoming && <p className="text-[12.5px] text-ink-3">{t('books.bank.outgoing')}</p>}
      {incoming && Number(line.open) > 0 && (
        <>
          <p className="text-[12px] font-semibold text-ink-2">{t('books.bank.suggestions')}</p>
          <LoadError error={sug.error} onRetry={sug.reload} />
          {!sug.loading && !sug.error && (sug.data || []).length === 0 && <p className="text-[12.5px] text-ink-3">{t('books.bank.noSuggestions')}</p>}
          {(sug.data || []).map((s) => (
            <div key={`${s.kind}${s.id}`} className="flex flex-wrap items-center gap-3 rounded-xl bg-black/[0.03] p-2 text-[12.5px]">
              <span className="min-w-[160px] flex-1 text-ink">{t(`books.bank.${s.kind}`)} <b>{s.number}</b> <span className="text-ink-4">· {t('books.bank.score', { n: s.score })}</span></span>
              {s.kind === 'receipt'
                ? <Btn variant="soft" onClick={() => done(() => api.post(`/finance/bank-lines/${line.id}/reconcile`, { receiptId: s.id }, crypto.randomUUID()))}>{t('books.bank.matchReceipt')}</Btn>
                : <Btn variant="soft" onClick={() => done(() => api.post(`/finance/bank-lines/${line.id}/receipt`, { invoiceId: s.id }, crypto.randomUUID()))}>{t('books.bank.makeReceipt')}</Btn>}
            </div>
          ))}
        </>
      )}
      <FormModal
        open={!!undo}
        onClose={() => setUndo(null)}
        title={t('books.bank.undo')}
        fields={[{ key: 'reason', label: t('books.bank.undoReason'), type: 'textarea', required: true }]}
        onSubmit={(v) => act(async () => (await api.post(`/finance/reconciliations/${undo.id}/undo`, { reason: v.reason }, crypto.randomUUID()), refresh(), true), t('books.bank.undone'))}
      />
    </div>
  );
}
