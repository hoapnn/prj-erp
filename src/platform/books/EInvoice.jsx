// E-invoice inbox: every submission to the tax authority through a provider (queued, issued, failed, replaced), retry,
// provider settings (several providers, Q11 = C), error notices 04/SS-HĐĐT, and replacement/adjustment invoices (NĐ123).
import { FilePenLine, Plus, RotateCw } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../i18n';
import { Btn, Card, Empty, PageHeader, Pill, Reveal, Segmented } from '../../ui/ui';
import { FormModal, LoadError, NeedsServer, useAct, useLoad, useMasterApi } from '../master/kit';
import { useBookMoney } from './kit';
import './messages';

const TONE = { queued: 'amber', sent: 'blue', issued: 'green', rejected: 'red', failed: 'red', cancelled: 'grey' };
const TABS = ['all', 'queued', 'issued', 'failed', 'replaced', 'drafts', 'notices', 'settings'];

export default function EInvoice({ onNavigate }) {
  const api = useMasterApi();
  return api ? <EInvoicePage api={api} onNavigate={onNavigate} /> : <NeedsServer />;
}

function EInvoicePage({ api, onNavigate }) {
  const { t } = useI18n();
  const [tab, setTab] = useState('all');
  const counts = useLoad(() => api.get('/finance/einvoice/counts'), [api, tab]);
  const c = counts.data || {};
  const label = (k) => {
    const n = k === 'failed' ? (c.failed || 0) + (c.rejected || 0) : c[k];
    return `${t(`books.einv.tab.${k}`)}${n ? ` (${n})` : ''}`;
  };
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('books.eyebrow')} title={t('books.einv.title')} subtitle={t('books.einv.subtitle')} />
      <Reveal className="mt-5 overflow-x-auto pb-1">
        <Segmented value={tab} onChange={setTab} options={TABS.map((k) => ({ value: k, label: label(k) }))} />
      </Reveal>
      {['all', 'queued', 'issued', 'failed', 'replaced'].includes(tab) && <Submissions api={api} tab={tab} onChanged={counts.reload} onNavigate={onNavigate} />}
      {tab === 'drafts' && <Drafts api={api} />}
      {tab === 'notices' && <Notices api={api} />}
      {tab === 'settings' && <Settings api={api} />}
    </div>
  );
}

function Submissions({ api, tab, onChanged, onNavigate }) {
  const { t } = useI18n();
  const act = useAct();
  const money = useBookMoney();
  const status = tab === 'all' ? '' : tab === 'failed' ? 'failed' : tab;
  const list = useLoad(async () => {
    const rows = await api.get(`/finance/einvoice${status ? `?status=${status}` : ''}`);
    return tab === 'failed' ? [...rows, ...(await api.get('/finance/einvoice?status=rejected'))] : rows;
  }, [api, tab]);
  const rows = list.data || [];
  const reload = () => (list.reload(), onChanged());
  const retry = (s) => act(async () => (await api.post(`/finance/einvoice/${s.id}/retry`, { version: s.version }), reload()), t('books.einv.retried'));
  const run = (s) => act(async () => (await api.post(`/finance/einvoice/${s.id}/process`, {}), reload()), t('books.einv.processed'));
  return (
    <>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal i={1} className="mt-4 space-y-2">
        {!list.loading && !list.error && rows.length === 0 && <Empty icon={FilePenLine} title={t('books.einv.empty')} text={t('books.einv.emptyText')} />}
        {rows.map((s) => (
          <Card key={s.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5">
            <div className="min-w-[200px] flex-1">
              <p className="text-[13px] font-bold text-ink">{s.invoice_number} <span className="font-normal text-ink-4">· {s.partner_name}</span></p>
              <p className="text-[11.5px] text-ink-4">
                {s.series ? `${s.template_code}/${s.series}` : ''}{s.number ? ` · ${t('books.einv.legalNo')} ${s.number}` : ''}{s.original_number ? ` · ${t('books.einv.of', { number: s.original_number })}` : ''} · {s.provider_id}{s.environment === 'sandbox' ? ' (sandbox)' : ''}
              </p>
              {s.last_error && <p className="mt-1 text-[12px] text-red-700">{s.last_error.message || s.last_error.code}{s.last_error.details?.length ? `: ${s.last_error.details.map((d) => d.field).join(', ')}` : ''}</p>}
            </div>
            <p className="text-right text-[12.5px] font-semibold tabular-nums text-ink">{money(Math.round(Number(s.total) * 10 ** (money.currency === 'VND' ? 0 : 2)))}</p>
            <div className="flex flex-wrap gap-1.5">
              <Pill tone={TONE[s.status]}>{t(`books.einv.status.${s.status}`)}</Pill>
              {s.kind !== 'original' && <Pill tone="blue">{t(`books.einv.kind.${s.kind}`)}</Pill>}
              {s.invoice_status === 'replaced' && <Pill tone="grey">{t('books.einv.tab.replaced')}</Pill>}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {s.status === 'queued' && s.provider_id === 'mock' && <Btn variant="soft" onClick={() => run(s)}>{t('books.einv.runNow')}</Btn>}
              {['failed', 'rejected'].includes(s.status) && <Btn variant="soft" icon={RotateCw} onClick={() => retry(s)}>{t('books.einv.retry')}</Btn>}
              {s.status === 'issued' && s.invoice_status !== 'replaced' && <Btn variant="ghost" onClick={() => onNavigate?.('finance-einvoice-successor', { invoiceId: s.invoice_id })}>{t('books.einv.successor')}</Btn>}
            </div>
          </Card>
        ))}
      </Reveal>
    </>
  );
}

function Drafts({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const money = useBookMoney();
  const list = useLoad(() => api.get('/finance/invoices?status=draft'), [api]);
  const rows = (list.data || []).filter((i) => i.kind && i.kind !== 'original');
  return (
    <>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal i={1} className="mt-4 space-y-2">
        {!list.loading && !list.error && rows.length === 0 && <Empty icon={FilePenLine} title={t('books.einv.noDrafts')} text={t('books.einv.noDraftsText')} />}
        {rows.map((i) => (
          <Card key={i.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5">
            <div className="min-w-[200px] flex-1">
              <p className="text-[13px] font-bold text-ink">{t(`books.einv.kind.${i.kind}`)} <span className="font-normal text-ink-4">· {i.partner_name}</span></p>
              <p className="text-[11.5px] text-ink-4">{i.reason}</p>
            </div>
            <p className="text-right text-[12.5px] font-semibold tabular-nums text-ink">{money(Math.round(Number(i.total) * 10 ** (money.currency === 'VND' ? 0 : 2)))}</p>
            <Btn variant="soft" onClick={() => act(async () => (await api.post(`/finance/invoices/${i.id}/issue`, { version: i.version }), list.reload()), t('books.succ.issued'))}>{t('books.succ.issue')}</Btn>
          </Card>
        ))}
      </Reveal>
    </>
  );
}

function Notices({ api }) {
  const { t } = useI18n();
  const list = useLoad(() => api.get('/finance/einvoice-notices'), [api]);
  const rows = list.data || [];
  return (
    <>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal i={1} className="mt-4 space-y-2">
        <p className="text-[12.5px] text-ink-3">{t('books.einv.noticeHint')}</p>
        {!list.loading && !list.error && rows.length === 0 && <Empty icon={FilePenLine} title={t('books.einv.noNotices')} text="" />}
        {rows.map((n) => (
          <Card key={n.id} className="p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] font-bold text-ink">{n.number || t('books.einv.draftNotice')} <span className="font-normal text-ink-4">· {n.notice_date}</span></p>
              <Pill tone={n.status === 'sent' ? 'green' : 'amber'}>{n.status}</Pill>
            </div>
            {n.lines.map((l) => <p key={l.line_no} className="mt-1 text-[12.5px] text-ink-3">{l.invoice_number} · {t(`books.einv.action.${l.action}`)} · {l.reason}</p>)}
          </Card>
        ))}
      </Reveal>
    </>
  );
}

function Settings({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const cfg = useLoad(() => api.get('/finance/einvoice-configs'), [api]);
  const [form, setForm] = useState(false);
  const providers = cfg.data?.providers || [];
  const name = (id) => providers.find((p) => p.id === id)?.name || id;
  return (
    <>
      <LoadError error={cfg.error} onRetry={cfg.reload} />
      <Reveal i={1} className="mt-4 flex items-center justify-between gap-3">
        <p className="text-[12.5px] text-ink-3">{t('books.einv.settingsHint')}</p>
        <Btn icon={Plus} onClick={() => setForm(true)}>{t('books.einv.addConfig')}</Btn>
      </Reveal>
      <Reveal i={2} className="mt-3 space-y-2">
        {(cfg.data?.configs || []).map((c) => (
          <Card key={c.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5">
            <div className="min-w-[200px] flex-1">
              <p className="text-[13px] font-bold text-ink">{name(c.provider_id)}</p>
              <p className="text-[11.5px] text-ink-4">{c.template_code}/{c.series} · {t(`books.einv.purpose.${c.purpose}`)}</p>
            </div>
            <div className="flex gap-1.5">
              <Pill tone={c.environment === 'production' ? 'green' : 'amber'}>{c.environment}</Pill>
              {c.is_default && <Pill tone="blue">{t('books.einv.default')}</Pill>}
              {!c.active && <Pill tone="red">{t('books.accounts.stopped')}</Pill>}
            </div>
          </Card>
        ))}
        {!cfg.loading && !cfg.error && !(cfg.data?.configs || []).length && <Empty title={t('books.einv.noConfig')} text={t('books.einv.noConfigText')} />}
      </Reveal>
      <FormModal
        open={form}
        onClose={() => setForm(false)}
        title={t('books.einv.addConfig')}
        fields={[
          { key: 'providerId', label: t('books.einv.provider'), type: 'select', options: providers.map((p) => ({ value: p.id, label: p.name })), default: 'mock', required: true },
          { key: 'templateCode', label: t('books.einv.template'), default: '1', required: true, hint: t('books.einv.templateHint') },
          { key: 'series', label: t('books.einv.series'), required: true, hint: t('books.einv.seriesHint') },
          { key: 'purpose', label: t('books.einv.purposeLabel'), type: 'select', options: ['sale', 'pos', 'other'].map((v) => ({ value: v, label: t(`books.einv.purpose.${v}`) })), default: 'sale' },
          { key: 'isDefault', label: t('books.einv.default'), type: 'bool', default: true },
        ]}
        onSubmit={(v) => act(async () => (await api.post('/finance/einvoice-configs', { ...v, series: String(v.series).toUpperCase() }, crypto.randomUUID()), cfg.reload(), true), t('books.saved'))}
      />
    </>
  );
}
