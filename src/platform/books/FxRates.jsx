// Exchange rates: bank rates (fetched daily), manual rates with a reason, and the fetch log.
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { TODAY_ISO } from '../clock';
import { useI18n } from '../i18n';
import { Btn, Card, Empty, PageHeader, Pill, Reveal, Segmented } from '../../ui/ui';
import { FormModal, LoadError, NeedsServer, useAct, useLoad, useMasterApi } from '../master/kit';
import './kit';

const KINDS = ['buy_cash', 'buy_transfer', 'sell'];

export default function FxRates() {
  const api = useMasterApi();
  return api ? <FxPage api={api} /> : <NeedsServer />;
}

function FxPage({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const [tab, setTab] = useState('rates');
  const [cur, setCur] = useState('');
  const [form, setForm] = useState(false);
  const rates = useLoad(() => api.get(`/finance/fx-rates${cur ? `?currency=${cur}` : ''}`), [api, cur]);
  const log = useLoad(() => api.get('/finance/fx-fetches'), [api]);
  const rows = rates.data || [];
  const currencies = [...new Set(rows.map((r) => r.currency))];
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('books.eyebrow')} title={t('books.fx.title')} subtitle={t('books.fx.subtitle')} actions={<Btn icon={Plus} onClick={() => setForm(true)}>{t('books.fx.add')}</Btn>} />
      <Reveal className="mt-5 flex flex-wrap items-center gap-3">
        <Segmented value={tab} onChange={setTab} options={[{ value: 'rates', label: t('books.fx.tabRates') }, { value: 'log', label: t('books.fx.tabLog') }]} />
        {tab === 'rates' && (
          <select aria-label={t('books.fx.currency')} value={cur} onChange={(e) => setCur(e.target.value)} className="h-10 rounded-lg border border-black/10 bg-white px-3 text-[13px] text-ink">
            <option value="">{t('books.fx.all')}</option>
            {[...new Set([...currencies, cur].filter(Boolean))].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
      </Reveal>
      {tab === 'rates' && (
        <>
          <LoadError error={rates.error} onRetry={rates.reload} />
          <Reveal i={1} className="mt-4 space-y-1.5">
            {!rates.loading && !rates.error && rows.length === 0 && <Empty title={t('books.fx.empty')} text="" />}
            {rows.slice(0, 120).map((r) => (
              <Card key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-3">
                <span className="w-[56px] text-[13px] font-bold text-ink">{r.currency}</span>
                <span className="w-[92px] text-[12.5px] text-ink-3">{r.date}</span>
                <span className="min-w-[130px] flex-1 text-[12.5px] text-ink-3">{t(`books.fx.kinds.${r.kind}`)}{r.reason ? ` · ${r.reason}` : ''}</span>
                <span className="w-[110px] text-right text-[13px] font-semibold tabular-nums text-ink">{Number(r.rate).toLocaleString('en-US', { maximumFractionDigits: 6 })}</span>
                <Pill tone={r.source === 'manual' ? 'violet' : 'blue'}>{r.source === 'manual' ? t('books.fx.manual') : t('books.fx.bank')}</Pill>
              </Card>
            ))}
          </Reveal>
        </>
      )}
      {tab === 'log' && (
        <>
          <LoadError error={log.error} onRetry={log.reload} />
          <Reveal i={1} className="mt-4 space-y-1.5">
            {!log.loading && !log.error && (log.data || []).length === 0 && <Empty title={t('books.fx.noLog')} text="" />}
            {(log.data || []).map((f) => (
              <Card key={f.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-3">
                <span className="min-w-[160px] flex-1 text-[12.5px] text-ink-3">{String(f.fetched_at).slice(0, 16).replace('T', ' ')} · {f.source}{f.rate_date ? ` · ${f.rate_date}` : ''}{f.error ? ` · ${f.error}` : ''}</span>
                <span className="text-[12px] text-ink-4">{t('books.fx.rows', { n: f.row_count })}</span>
                <Pill tone={f.status === 'ok' ? 'green' : 'red'}>{f.status === 'ok' ? t('books.fx.ok') : t('books.fx.error')}</Pill>
              </Card>
            ))}
          </Reveal>
        </>
      )}
      <FormModal
        open={form}
        onClose={() => setForm(false)}
        title={t('books.fx.add')}
        fields={[
          { key: 'currency', label: t('books.fx.currency'), required: true, default: cur || 'USD' },
          { key: 'date', label: t('books.fx.date'), type: 'date', required: true, default: TODAY_ISO },
          { key: 'kind', label: t('books.fx.kind'), type: 'select', options: KINDS.map((k) => ({ value: k, label: t(`books.fx.kinds.${k}`) })), default: 'sell' },
          { key: 'rate', label: t('books.fx.rate'), type: 'number', required: true },
          { key: 'reason', label: t('books.fx.reason'), required: true },
        ]}
        onSubmit={(v) => act(async () => (await api.post('/finance/fx-rates', { currency: String(v.currency).toUpperCase(), date: v.date, kind: v.kind, rate: Number(v.rate), reason: v.reason }, crypto.randomUUID()), rates.reload(), true), t('books.fx.created'))}
      />
    </div>
  );
}
