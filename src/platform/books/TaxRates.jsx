// Tax rates effective by date: the shared legal list (read-only) plus the organization's own rows; close, never edit.
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { TODAY_ISO } from '../clock';
import { useI18n } from '../i18n';
import { Btn, Card, Empty, PageHeader, Pill, Reveal, Segmented } from '../../ui/ui';
import { FormModal, LoadError, NeedsServer, useAct, useLoad, useMasterApi } from '../master/kit';
import './kit';

const KINDS = ['vat', 'sct', 'env', 'fct', 'pit', 'other'];

export default function TaxRates() {
  const api = useMasterApi();
  return api ? <TaxRatesPage api={api} /> : <NeedsServer />;
}

function TaxRatesPage({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const [view, setView] = useState('active');
  const [form, setForm] = useState(false);
  const [closing, setClosing] = useState(null);
  const list = useLoad(() => api.get(`/finance/tax-rates${view === 'active' ? `?at=${TODAY_ISO}` : ''}`), [api, view]);
  const rows = list.data || [];
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('books.eyebrow')} title={t('books.tax.title')} subtitle={t('books.tax.subtitle')} actions={<Btn icon={Plus} onClick={() => setForm(true)}>{t('books.tax.new')}</Btn>} />
      <Reveal className="mt-5">
        <Segmented value={view} onChange={setView} options={[{ value: 'active', label: t('books.tax.onlyActive') }, { value: 'all', label: t('books.tax.all') }]} />
      </Reveal>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal i={1} className="mt-4 space-y-2">
        {!list.loading && !list.error && rows.length === 0 && <Empty title={t('books.tax.empty')} text="" />}
        {rows.map((r) => {
          const ended = r.valid_to && r.valid_to < TODAY_ISO;
          return (
            <Card key={r.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5">
              <div className="min-w-[200px] flex-1">
                <p className="text-[13px] font-bold text-ink">{r.code} <span className="font-normal text-ink-4">· {r.name}</span></p>
                <p className="text-[11.5px] text-ink-4">{t(`books.tax.kinds.${r.kind}`)} · {r.valid_from} → {r.valid_to || '…'}{r.legal_ref ? ` · ${r.legal_ref}` : ''}</p>
              </div>
              <p className="text-[14px] font-bold tabular-nums text-ink">{r.rate}%</p>
              <div className="flex flex-wrap gap-1.5">
                <Pill tone={r.shared ? 'blue' : 'violet'}>{r.shared ? t('books.tax.shared') : t('books.tax.own')}</Pill>
                <Pill tone={ended ? 'grey' : 'green'}>{ended ? t('books.tax.ended') : t('books.tax.active')}</Pill>
              </div>
              {!r.shared && !r.valid_to && <Btn variant="ghost" onClick={() => setClosing(r)}>{t('books.tax.close')}</Btn>}
            </Card>
          );
        })}
      </Reveal>
      <FormModal
        open={form}
        onClose={() => setForm(false)}
        title={t('books.tax.new')}
        fields={[
          { key: 'code', label: t('books.tax.code'), required: true },
          { key: 'kind', label: t('books.tax.kind'), type: 'select', options: KINDS.map((k) => ({ value: k, label: t(`books.tax.kinds.${k}`) })), default: 'vat' },
          { key: 'name', label: t('books.tax.name'), required: true },
          { key: 'rate', label: t('books.tax.rate'), type: 'number', required: true },
          { key: 'validFrom', label: t('books.tax.validFrom'), type: 'date', required: true, default: TODAY_ISO },
          { key: 'validTo', label: t('books.tax.validTo'), type: 'date' },
          { key: 'legalRef', label: t('books.tax.legalRef') },
        ]}
        onSubmit={(v) => act(async () => {
          const body = { code: String(v.code).toUpperCase(), kind: v.kind, name: v.name, rate: Number(v.rate), validFrom: v.validFrom, ...(v.validTo ? { validTo: v.validTo } : {}), ...(v.legalRef ? { legalRef: v.legalRef } : {}) };
          await api.post('/finance/tax-rates', body, crypto.randomUUID());
          list.reload();
          return true;
        }, t('books.tax.created'))}
      />
      <FormModal
        open={!!closing}
        onClose={() => setClosing(null)}
        title={t('books.tax.close')}
        subtitle={closing ? `${closing.code} · ${closing.rate}%` : ''}
        fields={[{ key: 'validTo', label: t('books.tax.closeAt'), type: 'date', required: true, default: TODAY_ISO }]}
        onSubmit={(v) => act(async () => (await api.post(`/finance/tax-rates/${closing.id}/close`, { validTo: v.validTo }), list.reload(), true), t('books.tax.closed'))}
      />
    </div>
  );
}
