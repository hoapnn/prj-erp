// Asset subscriptions on the server: each paid term posts Dr 242 and is amortised monthly; renew, auto-renew expired ones, stop renewing.
import { Plus, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { fmtMoney } from '../format';
import { useI18n } from '../i18n';
import { useMasterData } from '../store';
import { Btn, Card, Empty, Pill, Reveal, Segmented } from '../../ui/ui';
import { FormModal, LoadError, useAct, useLoad } from './kit';
import './messages.subs';

const day = (x) => String(x).slice(0, 10);
const n = (x) => Number(x) || 0;

export default function AssetSubscriptions({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const md = useMasterData();
  const money = (x) => fmtMoney(n(x), md.business.currency);
  const [filter, setFilter] = useState('active');
  const [form, setForm] = useState(false);
  const [open, setOpen] = useState(null);
  const q = filter === 'due' ? '?dueDays=30' : filter === 'all' ? '' : `?status=${filter}`;
  const list = useLoad(() => api.get(`/assets/subscriptions${q}`), [api, filter]);
  const suppliers = useLoad(() => (form ? api.get('/partners?role=supplier&limit=200') : Promise.resolve([])), [api, form]);
  const detail = useLoad(() => (open ? api.get(`/assets/subscriptions/${open}`) : Promise.resolve(null)), [api, open, list.data]);
  const rows = list.data || [];
  const run = (fn, ok) => act(async () => (await fn(), list.reload(), true), ok);
  return (
    <div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Segmented value={filter} onChange={setFilter} options={['active', 'due', 'cancelled', 'all'].map((k) => ({ value: k, label: t(`subs.filter.${k}`) }))} />
        <Btn className="ml-auto" variant="soft" icon={RefreshCw} onClick={() => act(async () => { const r = await api.post('/assets/subscriptions/renew-due', {}, crypto.randomUUID()); list.reload(); return r; }, t('subs.renewed_ok'))}>{t('subs.renewDue')}</Btn>
        <Btn icon={Plus} onClick={() => setForm(true)}>{t('subs.new')}</Btn>
      </div>
      <p className="mt-2 text-[11.5px] text-ink-4">{t('subs.hint')}</p>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal className="mt-4 space-y-2">
        {!list.loading && !list.error && rows.length === 0 && <Empty title={t('subs.empty')} text="" />}
        {rows.map((r) => (
          <Card key={r.id} className="p-3.5" data-sub={r.number}>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <button type="button" className="min-w-[220px] flex-1 text-left" onClick={() => setOpen(open === r.id ? null : r.id)}>
                <p className="text-[13px] font-bold text-ink">{r.number} <span className="font-normal text-ink-4">· {r.name}</span></p>
                <p className="text-[11.5px] text-ink-4">{t('subs.term', { n: r.term_count })} {t('subs.until', { date: day(r.term_end) })} · {money(r.price)} / {r.term_months}m{r.partner_name ? ` · ${r.partner_name}` : ''}{r.auto_renew ? ` · ${t('subs.auto')}` : ''}</p>
              </button>
              <Pill tone={r.status === 'active' ? 'green' : 'grey'}>{t(`subs.status.${r.status}`)}</Pill>
              {r.status === 'active' && (
                <div className="flex flex-wrap gap-1.5">
                  <Btn variant="soft" onClick={() => run(() => api.post(`/assets/subscriptions/${r.id}/renew`, { version: r.version }, crypto.randomUUID()), t('subs.renewed_ok'))}>{t('subs.renew')}</Btn>
                  <Btn variant="ghost" onClick={() => run(() => api.post(`/assets/subscriptions/${r.id}/cancel`, { version: r.version }, crypto.randomUUID()), t('subs.cancelled_ok'))}>{t('subs.cancel')}</Btn>
                </div>
              )}
            </div>
            {open === r.id && detail.data && (
              <ul className="mt-3 space-y-1 border-t border-line pt-2 text-[12px] text-ink-3">
                {detail.data.terms.map((x) => (
                  <li key={x.term_no}>{t('subs.term', { n: x.term_no })} · {day(x.start_date)} {t('subs.until', { date: day(x.end_date) })} · {money(x.price)} · {t('subs.amortised')} {money(x.amortised)}</li>
                ))}
              </ul>
            )}
          </Card>
        ))}
      </Reveal>
      <FormModal
        open={form}
        onClose={() => setForm(false)}
        title={t('subs.new')}
        initial={{ source: 'bank', months: 12 }}
        fields={[
          { key: 'name', label: t('subs.name'), type: 'text', required: true },
          { key: 'partnerId', label: t('subs.vendor'), type: 'select', optional: true, options: (suppliers.data || []).map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` })) },
          { key: 'months', label: t('subs.months'), type: 'number', required: true },
          { key: 'price', label: t('subs.price'), type: 'number', required: true },
          { key: 'vat', label: t('subs.vat'), type: 'number' },
          { key: 'source', label: t('subs.source'), type: 'select', options: ['payable', 'bank', 'cash'].map((k) => ({ value: k, label: t(`assetsrv.sources.${k}`) })) },
          { key: 'startDate', label: t('subs.start'), type: 'date' },
        ]}
        onSubmit={(v) => act(async () => (await api.post('/assets/subscriptions', { name: v.name, ...(v.partnerId ? { partnerId: v.partnerId } : {}), termMonths: n(v.months), price: n(v.price), vat: n(v.vat), source: v.source, ...(v.startDate ? { startDate: v.startDate } : {}) }, crypto.randomUUID()), list.reload(), true), t('subs.created_ok'))}
      />
    </div>
  );
}
