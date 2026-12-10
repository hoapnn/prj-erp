// Asset maintenance on the server: schedule, start, complete with the cost posted to the ledger, plan the next visit, reminders by due date.
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { fmtMoney } from '../format';
import { useI18n } from '../i18n';
import { useMasterData } from '../store';
import { Btn, Card, Empty, Pill, Reveal, Segmented } from '../../ui/ui';
import { FormModal, LoadError, useAct, useLoad } from './kit';
import './messages.maint';

const TONE = { scheduled: 'blue', in_progress: 'amber', done: 'green', cancelled: 'grey' };
const day = (x) => String(x).slice(0, 10);
const n = (x) => Number(x) || 0;

export default function AssetMaintenance({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const md = useMasterData();
  const money = (x) => fmtMoney(n(x), md.business.currency);
  const [filter, setFilter] = useState('open');
  const [form, setForm] = useState(false);
  const [completing, setCompleting] = useState(null);
  const q = filter === 'due' ? '?dueDays=7' : filter === 'done' ? '?status=done' : '';
  const list = useLoad(() => api.get(`/assets/maintenance${q}`), [api, filter]);
  const assets = useLoad(() => (form ? api.get('/assets/items?status=active') : Promise.resolve([])), [api, form]);
  const suppliers = useLoad(() => (form || completing ? api.get('/partners?role=supplier&limit=200') : Promise.resolve([])), [api, form, completing]);
  const rows = (list.data || []).filter((r) => (filter === 'open' ? ['scheduled', 'in_progress'].includes(r.status) : true));
  const run = (fn, ok) => act(async () => (await fn(), list.reload(), true), ok);
  const partnerOptions = (suppliers.data || []).map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }));
  return (
    <div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Segmented value={filter} onChange={setFilter} options={['open', 'due', 'done', 'all'].map((k) => ({ value: k, label: t(`maint.filter.${k}`) }))} />
        <Btn className="ml-auto" icon={Plus} onClick={() => setForm(true)}>{t('maint.schedule')}</Btn>
      </div>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal className="mt-4 space-y-2">
        {!list.loading && !list.error && rows.length === 0 && <Empty title={t('maint.empty')} text="" />}
        {rows.map((r) => (
          <Card key={r.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5" data-maint={r.number}>
            <div className="min-w-[220px] flex-1">
              <p className="text-[13px] font-bold text-ink">{r.number} <span className="font-normal text-ink-4">· {r.asset_code} {r.asset_name}</span></p>
              <p className="text-[11.5px] text-ink-4">{t(`maint.types.${r.type}`)} · {day(r.date)}{r.partner_name ? ` · ${r.partner_name}` : ''}{n(r.cost) > 0 ? ` · ${t('maint.costLine')} ${money(r.cost)}` : ''}{r.note ? ` · ${r.note}` : ''}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {r.overdue && <Pill tone="red">{t('maint.overdue')}</Pill>}
              <Pill tone={TONE[r.status]}>{t(`maint.status.${r.status}`)}</Pill>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {r.status === 'scheduled' && <Btn variant="soft" onClick={() => run(() => api.post(`/assets/maintenance/${r.id}/start`, { version: r.version }, crypto.randomUUID()), t('maint.started_ok'))}>{t('maint.start')}</Btn>}
              {['scheduled', 'in_progress'].includes(r.status) && <Btn variant="soft" onClick={() => setCompleting(r)}>{t('maint.complete')}</Btn>}
              {['scheduled', 'in_progress'].includes(r.status) && <Btn variant="ghost" onClick={() => run(() => api.post(`/assets/maintenance/${r.id}/cancel`, { version: r.version }, crypto.randomUUID()), t('maint.cancelled_ok'))}>{t('maint.cancel')}</Btn>}
            </div>
          </Card>
        ))}
      </Reveal>
      <FormModal
        open={form}
        onClose={() => setForm(false)}
        title={t('maint.schedule')}
        fields={[
          { key: 'assetId', label: t('maint.asset'), type: 'select', required: true, options: [{ value: '', label: '—' }, ...(assets.data || []).map((a) => ({ value: a.id, label: `${a.code} · ${a.name}` }))] },
          { key: 'type', label: t('maint.type'), type: 'select', options: ['preventive', 'repair', 'warranty', 'inspection'].map((k) => ({ value: k, label: t(`maint.types.${k}`) })), default: 'preventive' },
          { key: 'date', label: t('maint.date'), type: 'date', required: true },
          { key: 'partnerId', label: t('maint.vendor'), type: 'select', optional: true, options: partnerOptions },
          { key: 'note', label: t('maint.note'), type: 'text' },
        ]}
        onSubmit={(v) => act(async () => (await api.post('/assets/maintenance', { assetId: v.assetId, type: v.type, date: v.date, ...(v.partnerId ? { partnerId: v.partnerId } : {}), note: v.note || '' }, crypto.randomUUID()), list.reload(), true), t('maint.scheduled_ok'))}
      />
      <FormModal
        open={!!completing}
        onClose={() => setCompleting(null)}
        title={t('maint.complete')}
        subtitle={completing ? `${completing.number} · ${t('maint.completeHint')}` : ''}
        initial={{ source: 'bank', partnerId: completing?.partner_id || '' }}
        fields={[
          { key: 'cost', label: t('maint.cost'), type: 'number' },
          { key: 'vat', label: t('maint.vat'), type: 'number' },
          { key: 'source', label: t('maint.source'), type: 'select', options: ['payable', 'bank', 'cash'].map((k) => ({ value: k, label: t(`assetsrv.sources.${k}`) })) },
          { key: 'partnerId', label: t('maint.vendor'), type: 'select', optional: true, options: partnerOptions },
          { key: 'date', label: t('maint.date'), type: 'date' },
          { key: 'next', label: t('maint.next'), type: 'date' },
          { key: 'note', label: t('maint.note'), type: 'text' },
        ]}
        onSubmit={(v) => act(async () => (await api.post(`/assets/maintenance/${completing.id}/complete`, {
          version: completing.version, cost: n(v.cost), vat: n(v.vat), ...(n(v.cost) > 0 ? { source: v.source } : {}),
          ...(v.partnerId ? { partnerId: v.partnerId } : {}), ...(v.date ? { date: v.date } : {}), ...(v.next ? { next: v.next } : {}), note: v.note || '',
        }, crypto.randomUUID()), list.reload(), true), t('maint.done_ok'))}
      />
    </div>
  );
}
