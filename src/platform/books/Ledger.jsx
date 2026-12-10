// General ledger / account ledger: opening balance, every line with a running balance, closing balance.
import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { TODAY_ISO } from '../clock';
import { useI18n } from '../i18n';
import { Btn, Card, Empty, PageHeader, Reveal, inputCls } from '../../ui/ui';
import { LoadError, NeedsServer, useLoad, useMasterApi } from '../master/kit';
import { PeriodPicker, defaultRange, downloadCsv, useBookMoney } from './kit';
import './messages';

export default function Ledger({ onNavigate, params }) {
  const api = useMasterApi();
  return api ? <LedgerPage api={api} onNavigate={onNavigate} params={params} /> : <NeedsServer />;
}

function LedgerPage({ api, onNavigate, params }) {
  const { t } = useI18n();
  const money = useBookMoney();
  const periods = useLoad(() => api.get('/finance/periods'), [api]);
  const accounts = useLoad(() => api.get('/finance/accounts'), [api]);
  const [account, setAccount] = useState(params?.account || '');
  const [range, setRange] = useState(null);
  useEffect(() => {
    if (!range && periods.data) setRange(params?.from ? { from: params.from, to: params.to } : defaultRange(periods.data, TODAY_ISO));
  }, [periods.data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (params?.account) setAccount(params.account);
  }, [params?.account]);
  const data = useLoad(() => (account && range ? api.get(`/finance/ledger?account=${account}&from=${range.from}&to=${range.to}`) : null), [api, account, range?.from, range?.to]);
  const d = account ? data.data : null;
  const list = (accounts.data?.accounts || []).filter((a) => a.type !== 'summary');
  const exportCsv = () => downloadCsv(`so-cai-${account}.csv`, [[t('books.date'), t('books.number'), t('books.memo'), t('books.debit'), t('books.credit'), t('books.balance')], ...d.lines.map((l) => [l.date, l.number, l.entry_memo, l.debit, l.credit, l.balance])]);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('books.eyebrow')} title={t('books.ledger.title')} subtitle={t('books.ledger.subtitle')} actions={d && <Btn variant="soft" icon={Download} onClick={exportCsv}>{t('books.exportCsv')}</Btn>} />
      <Reveal className="mt-5 flex flex-wrap items-center gap-3">
        <select value={account} onChange={(e) => setAccount(e.target.value)} aria-label={t('books.ledger.account')} className={`${inputCls} max-w-[360px]`}>
          <option value="">{t('books.ledger.pick')}</option>
          {list.map((a) => <option key={a.code} value={a.code}>{`${a.code} · ${a.name}`}</option>)}
        </select>
        {periods.data && range && <PeriodPicker periods={periods.data} value={range} onChange={setRange} />}
      </Reveal>
      <LoadError error={data.error} onRetry={data.reload} />
      {d && (
        <Reveal i={1} className="mt-4">
          <Card className="overflow-x-auto p-0">
            <table className="w-full min-w-[640px] text-[12.5px]">
              <thead>
                <tr className="border-b border-black/10 text-left text-ink-4">
                  <th className="px-3.5 py-2.5 font-medium">{t('books.date')}</th>
                  <th className="py-2.5 font-medium">{t('books.ledger.entry')}</th>
                  <th className="py-2.5 font-medium">{t('books.memo')}</th>
                  <th className="py-2.5 text-right font-medium">{t('books.debit')}</th>
                  <th className="py-2.5 text-right font-medium">{t('books.credit')}</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">{t('books.balance')}</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-soft/60 font-semibold"><td className="px-3.5 py-2" colSpan={5}>{t('books.ledger.open')}</td><td className="px-3.5 py-2 text-right tabular-nums">{money(d.open)}</td></tr>
                {d.lines.map((l) => (
                  <tr key={`${l.entry_id}-${l.line_no}`} className="border-b border-black/[.05]">
                    <td className="whitespace-nowrap px-3.5 py-2">{l.date}</td>
                    <td className="py-2"><button type="button" onClick={() => onNavigate?.('finance-journal', { entry: l.entry_id })} className="font-semibold text-ink hover:underline">{l.number}</button></td>
                    <td className="py-2 pr-2 text-ink-3">{l.entry_memo}{l.account_code !== account ? ` · ${l.account_code}` : ''}{l.partner_name ? ` · ${l.partner_name}` : ''}</td>
                    <td className="py-2 text-right tabular-nums">{money(l.debit, { dash: true })}</td>
                    <td className="py-2 text-right tabular-nums">{money(l.credit, { dash: true })}</td>
                    <td className="px-3.5 py-2 text-right tabular-nums">{money(l.balance)}</td>
                  </tr>
                ))}
                <tr className="font-semibold"><td className="px-3.5 py-2" colSpan={3}>{t('books.total')}</td><td className="py-2 text-right tabular-nums">{money(d.debit)}</td><td className="py-2 text-right tabular-nums">{money(d.credit)}</td><td /></tr>
                <tr className="bg-soft/60 font-semibold"><td className="px-3.5 py-2" colSpan={5}>{t('books.ledger.close')}</td><td className="px-3.5 py-2 text-right tabular-nums">{money(d.close)}</td></tr>
              </tbody>
            </table>
            {d.lines.length === 0 && <Empty title={t('books.ledger.empty')} text="" />}
          </Card>
          {d.truncated && <p className="mt-2 text-[12px] text-ink-4">{t('books.ledger.truncated')}</p>}
        </Reveal>
      )}
    </div>
  );
}
