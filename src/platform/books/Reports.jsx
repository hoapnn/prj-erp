// Trial balance (by account level) and the three financial statements, built from /finance/trial-balance with the
// pure functions in platform/accounting/statements.js (unit tested). Everything is computed on the client from one read.
import { Download, Printer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { TODAY_ISO } from '../clock';
import { balanceSheet, cashFlow, incomeStatement, trialBalance } from '../accounting/statements';
import { useI18n } from '../i18n';
import { Btn, Card, Empty, PageHeader, Pill, Reveal, Segmented } from '../../ui/ui';
import { LoadError, NeedsServer, useLoad, useMasterApi } from '../master/kit';
import { PeriodPicker, defaultRange, downloadCsv, useBookMoney } from './kit';
import './messages';

function useReport(api) {
  const periods = useLoad(() => api.get('/finance/periods'), [api]);
  const [range, setRange] = useState(null);
  useEffect(() => {
    if (!range && periods.data) setRange(defaultRange(periods.data, TODAY_ISO));
  }, [periods.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const data = useLoad(() => (range ? api.get(`/finance/trial-balance?from=${range.from}&to=${range.to}`) : null), [api, range?.from, range?.to]);
  return { periods: periods.data || [], range, setRange, data, error: data.error || periods.error, reload: data.reload };
}

export function TrialBalance({ onNavigate }) {
  const api = useMasterApi();
  return api ? <TrialBalancePage api={api} onNavigate={onNavigate} /> : <NeedsServer />;
}

function TrialBalancePage({ api, onNavigate }) {
  const { t } = useI18n();
  const money = useBookMoney();
  const r = useReport(api);
  const [level, setLevel] = useState('1');
  const tb = useMemo(() => (r.data.data ? trialBalance(r.data.data.accounts, r.data.data.rows, Number(level)) : null), [r.data.data, level]);
  const exportCsv = () =>
    downloadCsv(`can-doi-phat-sinh-${r.range.from}_${r.range.to}.csv`, [
      [t('books.account'), t('books.memo'), t('books.openDr'), t('books.openCr'), t('books.debit'), t('books.credit'), t('books.closeDr'), t('books.closeCr')],
      ...tb.lines.map((l) => [l.code, l.name, l.openDr, l.openCr, l.debit, l.credit, l.closeDr, l.closeCr]),
      ['', t('books.total'), tb.total.openDr, tb.total.openCr, tb.total.debit, tb.total.credit, tb.total.closeDr, tb.total.closeCr],
    ]);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('books.eyebrow')} title={t('books.tb.title')} subtitle={t('books.tb.subtitle')} actions={tb && <Btn variant="soft" icon={Download} onClick={exportCsv}>{t('books.exportCsv')}</Btn>} />
      <Reveal className="mt-5 flex flex-wrap items-center gap-3">
        {r.range && <PeriodPicker periods={r.periods} value={r.range} onChange={r.setRange} />}
        <Segmented value={level} onChange={setLevel} options={['1', '2', '3', '4'].map((k) => ({ value: k, label: t(`books.tb.level${k}`) }))} />
        {tb && <Pill tone={tb.balanced ? 'green' : 'red'}>{tb.balanced ? t('books.tb.ok') : t('books.tb.bad')}</Pill>}
      </Reveal>
      <LoadError error={r.error} onRetry={r.reload} />
      {tb && (
        <Reveal i={1} className="mt-4">
          <Card className="overflow-x-auto p-0">
            <table className="w-full min-w-[760px] text-[12.5px]">
              <thead>
                <tr className="border-b border-black/10 text-right text-ink-4">
                  <th className="px-3.5 py-2.5 text-left font-medium">{t('books.account')}</th>
                  <th className="py-2.5 font-medium">{t('books.openDr')}</th><th className="py-2.5 font-medium">{t('books.openCr')}</th>
                  <th className="py-2.5 font-medium">{t('books.debit')}</th><th className="py-2.5 font-medium">{t('books.credit')}</th>
                  <th className="py-2.5 font-medium">{t('books.closeDr')}</th><th className="px-3.5 py-2.5 font-medium">{t('books.closeCr')}</th>
                </tr>
              </thead>
              <tbody>
                {tb.lines.map((l) => (
                  <tr key={l.code} onClick={() => onNavigate?.('finance-ledger', { account: l.code, from: r.range.from, to: r.range.to })} className="cursor-pointer border-b border-black/[.05] text-right hover:bg-soft/60">
                    <td className="px-3.5 py-2 text-left" style={{ paddingLeft: 14 + (l.level - 1) * 12 }}><b className="text-ink">{l.code}</b> <span className="text-ink-3">{l.name}</span></td>
                    {[l.openDr, l.openCr, l.debit, l.credit, l.closeDr, l.closeCr].map((v, i) => <td key={i} className={`py-2 tabular-nums ${i === 5 ? 'px-3.5' : ''}`}>{money(v, { dash: true })}</td>)}
                  </tr>
                ))}
                <tr className="text-right font-semibold">
                  <td className="px-3.5 py-2.5 text-left">{t('books.total')}</td>
                  {[tb.total.openDr, tb.total.openCr, tb.total.debit, tb.total.credit, tb.total.closeDr, tb.total.closeCr].map((v, i) => <td key={i} className={`py-2.5 tabular-nums ${i === 5 ? 'px-3.5' : ''}`}>{money(v)}</td>)}
                </tr>
              </tbody>
            </table>
            {tb.lines.length === 0 && <Empty title={t('books.tb.empty')} text="" />}
          </Card>
          <p className="mt-2 text-[12px] text-ink-4">{t('books.tb.drill')}</p>
        </Reveal>
      )}
    </div>
  );
}

function StatementRows({ rows, money }) {
  return (
    <table className="w-full text-[13px]">
      <tbody>
        {rows.map((l) => (
          <tr key={l.code} className={`border-b border-black/[.05] ${l.total ? 'font-bold text-ink' : 'text-ink-2'}`}>
            <td className="w-[56px] py-2 pl-3.5 text-ink-4">{l.code}</td>
            <td className="py-2">{l.name}</td>
            <td className="py-2 pr-3.5 text-right tabular-nums">{money(l.amount)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Statements({ params }) {
  const api = useMasterApi();
  return api ? <StatementsPage api={api} params={params} /> : <NeedsServer />;
}

function StatementsPage({ api, params }) {
  const { t } = useI18n();
  const money = useBookMoney();
  const r = useReport(api);
  const [type, setType] = useState(['bs', 'pl', 'cf'].includes(params?.type) ? params.type : 'bs');
  const rows = r.data.data?.rows;
  const bs = useMemo(() => (rows ? balanceSheet(rows) : null), [rows]);
  const pl = useMemo(() => (rows ? incomeStatement(rows) : null), [rows]);
  const cf = useMemo(() => (rows ? cashFlow(rows) : null), [rows]);
  const lines = type === 'bs' ? bs && [...bs.assets.map((x) => ({ ...x })), { code: 'TS', name: t('books.statements.totalAssets'), amount: bs.totalAssets, total: true }, ...bs.liabilities, ...bs.equity, { code: 'NV', name: t('books.statements.totalSources'), amount: bs.totalSources, total: true }] : type === 'pl' ? pl?.lines : cf?.lines;
  const exportCsv = () => downloadCsv(`bctc-${type}-${r.range.from}_${r.range.to}.csv`, [['Mã số', 'Chỉ tiêu', 'Số tiền'], ...lines.map((l) => [l.code, l.name, l.amount])]);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('books.eyebrow')}
        title={t('books.statements.title')}
        subtitle={t('books.statements.subtitle')}
        actions={lines && (<><Btn variant="soft" icon={Download} onClick={exportCsv}>{t('books.exportCsv')}</Btn><Btn variant="soft" icon={Printer} onClick={() => window.print()}>{t('books.print')}</Btn></>)}
      />
      <Reveal className="mt-5 flex flex-wrap items-center gap-3">
        <Segmented value={type} onChange={setType} options={['bs', 'pl', 'cf'].map((k) => ({ value: k, label: t(`books.statements.tab.${k}`) }))} />
        {r.range && <PeriodPicker periods={r.periods} value={r.range} onChange={r.setRange} />}
      </Reveal>
      <LoadError error={r.error} onRetry={r.reload} />
      {lines && (
        <Reveal i={1} className="mt-4">
          <Card className="overflow-x-auto p-0 pb-1 pt-2">
            <p className="px-3.5 pb-2 text-[12px] text-ink-4">{type === 'bs' ? t('books.statements.asOf', { date: r.range.to }) : t('books.statements.forPeriod', { from: r.range.from, to: r.range.to })}</p>
            {type === 'bs' && <p className="px-3.5 pb-1 text-[11.5px] font-semibold uppercase tracking-wide text-ink-4">{t('books.statements.assets')}</p>}
            <StatementRows rows={lines} money={money} />
          </Card>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-ink-4">
            {type === 'bs' && <Pill tone={bs.balanced ? 'green' : 'red'}>{bs.balanced ? t('books.statements.balancedOk') : t('books.statements.balancedBad')}</Pill>}
            {type === 'cf' && <><Pill tone={cf.reconciled ? 'green' : 'red'}>{cf.reconciled ? t('books.statements.cfOk') : t('books.statements.cfBad')}</Pill><span>{t('books.statements.cfNote')}</span></>}
          </div>
        </Reveal>
      )}
    </div>
  );
}
