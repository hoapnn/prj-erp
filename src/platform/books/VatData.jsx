// VAT declaration data for a month: output (sales invoices, adjustments applied) and input (supplier bills less returns), as CSV.
import { Download } from 'lucide-react';
import { useState } from 'react';
import { TODAY_ISO } from '../clock';
import { toCsv, vatRows } from './declare';
import { fmtMoney } from '../format';
import { useI18n } from '../i18n';
import { useMasterData } from '../store';
import { Btn, Card, Empty, Field, PageHeader, Reveal, inputCls } from '../../ui/ui';
import { LoadError, NeedsServer, useLoad, useMasterApi } from '../master/kit';
import './messages.vat';

export default function VatData() {
  const api = useMasterApi();
  return api ? <VatPage api={api} /> : <NeedsServer />;
}

function VatPage({ api }) {
  const { t } = useI18n();
  const md = useMasterData();
  const money = (x) => fmtMoney(Number(x) || 0, md.business.currency);
  const [period, setPeriod] = useState(TODAY_ISO.slice(0, 7));
  const d = useLoad(() => api.get(`/finance/vat-data?period=${period}`), [api, period]);
  const data = d.data;
  const download = () => Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([toCsv(vatRows(data))], { type: 'text/csv' })), download: `vat-${period}.csv` }).click();
  const table = (rows, head, numberKey) => (
    <div className="overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]">
      <table className="w-full min-w-[560px] text-left text-[12.5px]">
        <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4"><tr><th className="px-4 py-3">{head}</th><th className="px-4 py-3">{t('vat.period')}</th><th className="px-4 py-3 text-right">{t('vat.net')}</th><th className="px-4 py-3 text-right">{t('vat.vat')}</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-black/[.05] bg-white/60">
              <td className="px-4 py-2.5"><b className="block text-ink">{r[numberKey]}</b><span className="text-[11px] text-ink-4">{r.partner_name}{r.tax_code ? ` · ${r.tax_code}` : ''}</span></td>
              <td className="px-4 py-2.5 text-ink-3">{String(r.date).slice(0, 10)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{money(r.net)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{money(r.vat)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('books.eyebrow')} title={t('vat.title')} subtitle={t('vat.subtitle')} actions={<Btn icon={Download} onClick={download} disabled={!data}>{t('vat.export')}</Btn>} />
      <Reveal className="mt-5 max-w-[200px]"><Field label={t('vat.period')}><input type="month" value={period} onChange={(e) => e.target.value && setPeriod(e.target.value)} className={inputCls} /></Field></Reveal>
      <LoadError error={d.error} onRetry={d.reload} />
      {data && (
        <>
          <Reveal i={1} className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card className="p-3.5"><p className="text-[11px] font-semibold text-ink-4">{t('vat.output')}</p><p className="mt-0.5 text-[15px] font-bold tabular-nums">{money(data.summary.outputVat)}</p></Card>
            <Card className="p-3.5"><p className="text-[11px] font-semibold text-ink-4">{t('vat.input')}</p><p className="mt-0.5 text-[15px] font-bold tabular-nums">{money(data.summary.inputVat)}</p></Card>
            <Card className="col-span-2 p-3.5"><p className="text-[11px] font-semibold text-ink-4">{data.summary.payable >= 0 ? t('vat.payable') : t('vat.refund')}</p><p className="mt-0.5 text-[15px] font-bold tabular-nums" data-vat-payable>{money(Math.abs(data.summary.payable))}</p></Card>
          </Reveal>
          {data.output.length === 0 && data.input.length === 0 && <Reveal i={2} className="mt-4"><Empty title={t('vat.empty')} text="" /></Reveal>}
          {data.output.length > 0 && <Reveal i={2} className="mt-4">{table(data.output, t('vat.output'), 'number')}</Reveal>}
          {data.input.length > 0 && <Reveal i={3} className="mt-4">{table(data.input, t('vat.input'), 'invoice_no')}</Reveal>}
        </>
      )}
    </div>
  );
}
