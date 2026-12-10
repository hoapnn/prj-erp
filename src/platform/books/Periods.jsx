// Fiscal years and accounting periods: create a year (any start date, 1-15 months), close periods in order, reopen with a reason.
import { Lock, LockOpen, Plus } from 'lucide-react';
import { useState } from 'react';
import { TODAY_ISO } from '../clock';
import { useI18n } from '../i18n';
import { Btn, Card, Empty, PageHeader, Pill, Reveal } from '../../ui/ui';
import { FormModal, LoadError, NeedsServer, useAct, useLoad, useMasterApi } from '../master/kit';
import './messages';

export default function Periods() {
  const api = useMasterApi();
  return api ? <PeriodsPage api={api} /> : <NeedsServer />;
}

function PeriodsPage({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const years = useLoad(() => api.get('/finance/fiscal-years'), [api]);
  const [yearForm, setYearForm] = useState(false);
  const [reopen, setReopen] = useState(null);
  const list = years.data || [];
  const close = (p) => act(async () => (await api.post(`/finance/periods/${p.id}/close`, { version: p.version }), years.reload()), t('books.periods.closedOk'));
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('books.eyebrow')} title={t('books.periods.title')} subtitle={t('books.periods.subtitle')} actions={<Btn icon={Plus} onClick={() => setYearForm(true)}>{t('books.periods.newYear')}</Btn>} />
      <LoadError error={years.error} onRetry={years.reload} />
      {!years.loading && !years.error && list.length === 0 && <Reveal className="mt-5"><Empty title={t('books.periods.noYears')} text={t('books.periods.noYearsText')} /></Reveal>}
      {list.map((y, yi) => (
        <Reveal key={y.id} i={yi + 1} className="mt-5">
          <h2 className="mb-2 text-[14px] font-bold text-ink">{y.code} <span className="font-normal text-ink-4">· {y.start_date} → {y.end_date}</span></h2>
          <div className="space-y-1.5">
            {y.periods.map((p) => (
              <Card key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 p-3">
                <span className="w-[58px] text-[13px] font-bold text-ink">{t('books.periodNo', { n: p.period_no })}</span>
                <p className="min-w-[170px] flex-1 text-[12.5px] text-ink-3">{p.start_date} → {p.end_date}{p.reopen_reason ? ` · ${t('books.periods.reopenedWhy', { reason: p.reopen_reason })}` : ''}</p>
                <Pill tone={p.status === 'open' ? 'green' : 'grey'}>{t(`books.periods.status.${p.status}`)}</Pill>
                {p.status === 'open' ? <Btn variant="soft" icon={Lock} onClick={() => close(p)}>{t('books.periods.close')}</Btn> : <Btn variant="ghost" icon={LockOpen} onClick={() => setReopen(p)}>{t('books.periods.reopen')}</Btn>}
              </Card>
            ))}
          </div>
        </Reveal>
      ))}
      <FormModal
        open={yearForm}
        onClose={() => setYearForm(false)}
        title={t('books.periods.newYear')}
        fields={[
          { key: 'code', label: t('books.periods.code'), required: true, default: `FY${TODAY_ISO.slice(0, 4)}` },
          { key: 'startDate', label: t('books.periods.start'), type: 'date', required: true, default: `${TODAY_ISO.slice(0, 4)}-01-01` },
          { key: 'months', label: t('books.periods.months'), type: 'number', required: true, default: 12 },
        ]}
        onSubmit={(v) => act(async () => (await api.post('/finance/fiscal-years', { code: v.code, startDate: v.startDate, months: Number(v.months) }, crypto.randomUUID()), years.reload(), true), t('books.periods.yearCreated'))}
      />
      <FormModal
        open={!!reopen}
        onClose={() => setReopen(null)}
        title={t('books.periods.reopen')}
        subtitle={reopen ? `${reopen.start_date} → ${reopen.end_date} · ${t('books.periods.reopenHint')}` : ''}
        fields={[{ key: 'reason', label: t('books.periods.reason'), type: 'textarea', required: true }]}
        onSubmit={(v) => act(async () => (await api.post(`/finance/periods/${reopen.id}/reopen`, { reason: v.reason, version: reopen.version }), years.reload(), true), t('books.periods.reopenedOk'))}
      />
    </div>
  );
}
