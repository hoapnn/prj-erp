// Import Center: pick a type, upload a CSV, check it row by row, dry-run, then commit. Re-importing never duplicates (server keeps the map).
import { Download, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { Btn, Card, Empty, Field, PageHeader, Pill, Reveal, Segmented, inputCls } from '../../ui/ui';
import { LoadError, NeedsServer, useAct, useLoad, useMasterApi } from '../master/kit';
import { API_KIND, KINDS, buildRows, parseCsv, sha256Hex, templateCsv, toRecords } from './importFile';
import './kit';

const STEPS = ['type', 'file', 'check', 'confirm', 'done'];
const SOURCES = ['excel', 'misa', 'fast', 'kiotviet', 'other'];

export default function ImportCenter() {
  const api = useMasterApi();
  return api ? <ImportPage api={api} /> : <NeedsServer />;
}

function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([`﻿${text}`], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function ImportPage({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const hist = useLoad(() => api.get('/imports'), [api]);
  const fileRef = useRef(null);
  const [step, setStep] = useState(0);
  const [kind, setKind] = useState('partner');
  const [source, setSource] = useState('excel');
  const [file, setFile] = useState(null); // { name, sha, rows, errors }
  const [batch, setBatch] = useState(null);
  const [dry, setDry] = useState(null);
  const [result, setResult] = useState(null);
  const reset = () => (setStep(0), setFile(null), setBatch(null), setDry(null), setResult(null), hist.reload());

  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const text = await f.text();
    const { rows, errors } = buildRows(kind, toRecords(parseCsv(text)));
    setFile({ name: f.name, sha: sha256Hex(text), rows, errors });
  };
  const validate = () => act(async () => {
    let b = await api.post('/imports', { source, kind: API_KIND[kind], fileName: file.name, fileSha256: file.sha, rows: file.rows }, crypto.randomUUID());
    b = await api.post(`/imports/${b.id}/validate`, { version: b.version });
    setBatch(await api.get(`/imports/${b.id}`));
    setStep(2);
    return true;
  });
  const counts = batch?.counts || {};
  const runDry = () => act(async () => setDry(await api.post(`/imports/${batch.id}/commit`, { version: batch.version, dryRun: true })));
  const commit = () => act(async () => {
    setResult(await api.post(`/imports/${batch.id}/commit`, { version: batch.version }));
    setStep(4);
    return true;
  });
  const failedRows = batch ? batch.rows.filter((r) => r.status === 'error') : [];

  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('books.eyebrow')} title={t('books.import.title')} subtitle={t('books.import.subtitle')} />
      <Reveal className="mt-5 flex flex-wrap gap-1.5">
        {STEPS.map((s, i) => <Pill key={s} tone={i === step ? 'blue' : i < step ? 'green' : 'grey'}>{i + 1}. {t(`books.import.step.${s}`)}</Pill>)}
      </Reveal>

      <Reveal i={1} className="mt-4">
        <Card className="space-y-4 p-4">
          {step === 0 && (
            <>
              <Segmented value={kind} onChange={setKind} options={Object.keys(KINDS).map((k) => ({ value: k, label: t(`books.import.kind.${k}`) }))} />
              <Field label={t('books.import.source')}>
                <select value={source} onChange={(e) => setSource(e.target.value)} className={inputCls}>
                  {SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <div className="flex flex-wrap gap-2">
                <Btn variant="soft" icon={Download} onClick={() => download(`${kind}-template.csv`, templateCsv(kind))}>{t('books.import.template')}</Btn>
                <Btn onClick={() => setStep(1)}>{t('books.import.step.file')}</Btn>
              </div>
            </>
          )}
          {step === 1 && (
            <>
              <input ref={fileRef} type="file" accept=".csv,text/csv" onChange={pick} className="hidden" aria-label={t('books.import.pickFile')} />
              <div className="flex flex-wrap gap-2">
                <Btn variant="soft" icon={Upload} onClick={() => fileRef.current?.click()}>{t('books.import.pickFile')}</Btn>
                <Btn variant="ghost" onClick={() => setStep(0)}>{t('books.import.back')}</Btn>
              </div>
              {file && (
                <div className="space-y-2">
                  <p className="text-[13px] text-ink-2">{file.name} · {t('books.import.rowsRead', { n: file.rows.length })}</p>
                  {file.errors.length > 0 && (
                    <div className="rounded-xl bg-red-50 p-3 text-[12.5px] text-red-700">
                      <p className="font-semibold">{t('books.import.readErrors', { n: file.errors.length })}</p>
                      {file.errors.slice(0, 20).map((er, i) => <p key={i}>{t('books.import.line', { n: er.line })}: {er.field} — {er.message}</p>)}
                    </div>
                  )}
                  {file.rows.length === 0 && file.errors.length === 0 && <p className="text-[12.5px] text-ink-3">{t('books.import.empty')}</p>}
                  {file.rows.length > 0 && file.errors.length === 0 && <Btn onClick={validate}>{t('books.import.validate')}</Btn>}
                </div>
              )}
            </>
          )}
          {step === 2 && batch && (
            <>
              <div className="flex flex-wrap gap-2">
                <Pill tone="green">{t('books.import.ok')}: {counts.ok ?? 0}</Pill>
                <Pill tone={counts.error ? 'red' : 'grey'}>{t('books.import.error')}: {counts.error ?? 0}</Pill>
                <Pill tone="grey">{t('books.import.skipped')}: {counts.skipped ?? 0}</Pill>
              </div>
              {failedRows.length > 0 && (
                <div className="rounded-xl bg-red-50 p-3 text-[12.5px] text-red-700">
                  <p className="font-semibold">{t('books.import.needFix')}</p>
                  {failedRows.slice(0, 30).map((r) => <p key={r.row_no}>{r.source_key}: {(r.errors || []).map((e) => `${e.field} — ${e.message}`).join('; ')}</p>)}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Btn variant="ghost" onClick={reset}>{t('books.import.back')}</Btn>
                {(counts.ok || 0) > 0 && <Btn onClick={() => (setDry(null), setStep(3))}>{t('books.import.step.confirm')}</Btn>}
              </div>
            </>
          )}
          {step === 3 && batch && (
            <>
              <p className="text-[13px] text-ink-2">{t('books.import.batch')} {batch.file_name} · {t(`books.import.kind.${kind}`)} · {counts.ok} {t('books.import.ok').toLowerCase()}</p>
              {dry && <p className={`text-[12.5px] ${dry.deferredError || dry.counts.failed ? 'text-red-700' : 'text-green-700'}`}>
                {dry.deferredError || dry.counts.failed ? t('books.import.dryFail', { msg: dry.deferredError || dry.results.find((r) => r.error)?.error.message }) : t('books.import.dryDone', { n: dry.counts.imported })}</p>}
              <div className="flex flex-wrap gap-2">
                <Btn variant="ghost" onClick={() => setStep(2)}>{t('books.import.back')}</Btn>
                <Btn variant="soft" onClick={runDry}>{t('books.import.dry')}</Btn>
                <Btn onClick={commit}>{t('books.import.commit')}</Btn>
              </div>
            </>
          )}
          {step === 4 && result && (
            <>
              <p className="text-[14px] font-bold text-ink">{t('books.import.committed', { n: result.counts?.imported ?? 0 })}</p>
              {(result.counts?.failed || 0) > 0 && <p className="text-[12.5px] text-red-700">{t('books.import.failed', { n: result.counts.failed })}</p>}
              <Btn onClick={reset}>{t('books.import.again')}</Btn>
            </>
          )}
        </Card>
      </Reveal>

      <Reveal i={2} className="mt-6">
        <h2 className="mb-2 text-[14px] font-bold text-ink">{t('books.import.history')}</h2>
        <LoadError error={hist.error} onRetry={hist.reload} />
        {!hist.loading && !hist.error && (hist.data || []).length === 0 && <Empty title={t('books.import.noHistory')} text="" />}
        <div className="space-y-1.5">
          {(hist.data || []).map((b) => (
            <Card key={b.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-3">
              <p className="min-w-[180px] flex-1 text-[13px] text-ink"><b>{b.file_name}</b> <span className="text-ink-4">· {b.kind} · {b.source}</span></p>
              <span className="text-[11.5px] text-ink-4">{String(b.created_at).slice(0, 10)}</span>
              <Pill tone={b.status === 'committed' ? 'green' : 'grey'}>{t(`books.import.status.${b.status}`)}</Pill>
            </Card>
          ))}
        </div>
      </Reveal>
    </div>
  );
}
