// Service tickets on the server: SLA by priority, assignment, a conversation (customer-facing and internal), resolve, reopen, close.
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../i18n';
import Drawer from '../../ui/Drawer';
import { Btn, Card, Empty, PageHeader, Pill, Reveal, Segmented, inputCls } from '../../ui/ui';
import { FormModal, LoadError, NeedsServer, Row, useAct, useLoad, useMasterApi } from './kit';
import './messages.tickets';

const SLA_TONE = { ok: 'green', at_risk: 'amber', breached: 'red', met: 'green', missed: 'red' };
const PRIO_TONE = { urgent: 'red', high: 'amber', normal: 'blue', low: 'grey' };
const stamp = (x) => new Date(x).toLocaleString('vi-VN', { hour12: false, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export default function Tickets() {
  const api = useMasterApi();
  return api ? <TicketsPage api={api} /> : <NeedsServer />;
}

function TicketsPage({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const [filter, setFilter] = useState('open');
  const [form, setForm] = useState(false);
  const [openId, setOpenId] = useState(null);
  const q = filter === 'open' ? '?open=true' : filter === 'all' ? '' : `?status=${filter}`;
  const list = useLoad(() => api.get(`/service/tickets${q}`), [api, filter]);
  const customers = useLoad(() => (form ? api.get('/partners?role=customer&limit=200') : Promise.resolve([])), [api, form]);
  const people = useLoad(() => (form ? api.get('/service/assignees') : Promise.resolve([])), [api, form]);
  const rows = list.data || [];
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5" data-screen="tickets">
      <PageHeader eyebrow={t('master.eyebrow')} title={t('tickets.title')} subtitle={t('tickets.subtitle')} actions={<Btn icon={Plus} onClick={() => setForm(true)}>{t('tickets.new')}</Btn>} />
      <Reveal className="mt-5"><Segmented value={filter} onChange={setFilter} options={['open', 'resolved', 'closed', 'all'].map((k) => ({ value: k, label: t(`tickets.filter.${k}`) }))} /></Reveal>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal i={1} className="mt-4 space-y-2">
        {!list.loading && !list.error && rows.length === 0 && <Empty title={t('tickets.empty')} text="" />}
        {rows.map((r) => (
          <button key={r.id} type="button" onClick={() => setOpenId(r.id)} className="block w-full text-left" data-ticket={r.number}>
            <Card className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5 transition hover:bg-white">
              <div className="min-w-[220px] flex-1">
                <p className="text-[13px] font-bold text-ink">{r.number} <span className="font-normal text-ink-4">· {r.partner_name}</span></p>
                <p className="text-[12.5px] text-ink-2">{r.title}</p>
                <p className="text-[11.5px] text-ink-4">{t('tickets.due')} {stamp(r.due_at)} · {r.assignee_name || t('tickets.unassigned')}{r.contract_number ? ` · ${r.contract_number}` : ''}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Pill tone={PRIO_TONE[r.priority]}>{t(`tickets.priorities.${r.priority}`).split(' (')[0]}</Pill>
                <Pill tone={SLA_TONE[r.sla]}>{t(`tickets.sla.${r.sla}`)}</Pill>
                <Pill tone="grey">{t(`tickets.status.${r.status}`)}</Pill>
              </div>
            </Card>
          </button>
        ))}
      </Reveal>
      <TicketDrawer api={api} id={openId} onClose={() => setOpenId(null)} onChanged={list.reload} />
      <FormModal
        open={form}
        onClose={() => setForm(false)}
        title={t('tickets.new')}
        fields={[
          { key: 'partnerId', label: t('tickets.customer'), type: 'select', required: true, options: [{ value: '', label: '—' }, ...(customers.data || []).map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))] },
          { key: 'title', label: t('tickets.titleLabel'), required: true },
          { key: 'description', label: t('tickets.description'), type: 'textarea' },
          { key: 'priority', label: t('tickets.priority'), type: 'select', options: ['urgent', 'high', 'normal', 'low'].map((k) => ({ value: k, label: t(`tickets.priorities.${k}`) })), default: 'normal' },
          { key: 'assigneeId', label: t('tickets.assignee'), type: 'select', optional: true, options: (people.data || []).map((p) => ({ value: p.id, label: p.name })) },
        ]}
        onSubmit={(v) => act(async () => (await api.post('/service/tickets', { partnerId: v.partnerId, title: v.title, description: v.description || '', priority: v.priority, ...(v.assigneeId ? { assigneeId: v.assigneeId } : {}) }, crypto.randomUUID()), list.reload(), true), t('tickets.created'))}
      />
    </div>
  );
}

function TicketDrawer({ api, id, onClose, onChanged }) {
  const { t } = useI18n();
  const act = useAct();
  const d = useLoad(() => (id ? api.get(`/service/tickets/${id}`) : null), [api, id]);
  const people = useLoad(() => (id ? api.get('/service/assignees') : Promise.resolve([])), [api, id]);
  const x = id ? d.data : null;
  const [text, setText] = useState('');
  const [internal, setInternal] = useState(false);
  const [resolving, setResolving] = useState(false);
  const post = (path, body, ok) => act(async () => (await api.post(`/service/tickets/${id}${path}`, body, crypto.randomUUID()), d.reload(), onChanged(), true), ok);
  const closed = x?.status === 'closed';
  return (
    <Drawer open={!!id} onClose={onClose} width={520} label={x?.number}>
      {x && (
        <div className="p-6">
          <p className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-4">{x.partner_name}</p>
          <h2 className="mt-1 text-[20px] font-bold text-ink">{x.number} · {x.title}</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Pill tone={PRIO_TONE[x.priority]}>{t(`tickets.priorities.${x.priority}`).split(' (')[0]}</Pill>
            <Pill tone={SLA_TONE[x.sla]}>{t(`tickets.sla.${x.sla}`)}</Pill>
            <Pill tone="grey">{t(`tickets.status.${x.status}`)}</Pill>
          </div>
          {x.description && <p className="mt-3 whitespace-pre-wrap text-[13px] text-ink-2">{x.description}</p>}
          <section className="mt-4">
            <Row label={t('tickets.opened')}>{stamp(x.opened_at)}</Row>
            <Row label={t('tickets.due')}>{stamp(x.due_at)}</Row>
            <Row label={t('tickets.firstResponse')}>{x.first_response_at ? stamp(x.first_response_at) : t('tickets.none')}</Row>
            {x.resolution && <Row label={t('tickets.resolution')}>{x.resolution}</Row>}
            <Row label={t('tickets.assignee')}>
              {closed ? (x.assignee_name || t('tickets.unassigned')) : (
                <select value={x.assignee_id || ''} onChange={(e) => post('/assign', { assigneeId: e.target.value || null, version: x.version }, t('tickets.assigned'))} className={`${inputCls} h-8`} aria-label={t('tickets.assignee')}>
                  <option value="">{t('tickets.unassigned')}</option>
                  {(people.data || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              )}
            </Row>
          </section>
          <div className="mt-4 flex flex-wrap gap-2">
            {x.status === 'open' && <Btn variant="soft" onClick={() => post('/start', { version: x.version }, t('tickets.started'))}>{t('tickets.start')}</Btn>}
            {['open', 'in_progress'].includes(x.status) && <Btn onClick={() => setResolving(true)}>{t('tickets.resolve')}</Btn>}
            {['resolved', 'in_progress'].includes(x.status) && <Btn variant="ghost" onClick={() => post('/reopen', { version: x.version }, t('tickets.reopened'))}>{t('tickets.reopen')}</Btn>}
            {x.status === 'resolved' && <Btn variant="soft" onClick={() => post('/close', { version: x.version }, t('tickets.closed'))}>{t('tickets.close')}</Btn>}
          </div>
          <h3 className="mt-6 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('tickets.comments')}</h3>
          <div className="mt-2 space-y-2">
            {x.comments.length === 0 && <p className="text-[12.5px] text-ink-3">{t('tickets.noComments')}</p>}
            {x.comments.map((c) => (
              <div key={c.id} className={`rounded-xl px-3 py-2 text-[12.5px] ${c.internal ? 'bg-amber-50 ring-1 ring-amber-200' : 'bg-soft'}`}>
                <p className="text-[11px] text-ink-4">{c.author_name || '—'} · {stamp(c.created_at)}{c.internal ? ` · ${t('tickets.internal').split(' (')[0]}` : ''}</p>
                <p className="mt-0.5 whitespace-pre-wrap text-ink">{c.body}</p>
              </div>
            ))}
          </div>
          {!closed && (
            <div className="mt-3 space-y-2">
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder={t('tickets.placeholder')} aria-label={t('tickets.placeholder')} className={`${inputCls} h-auto py-2`} />
              <label className="flex items-center gap-2 text-[12px] text-ink-3"><input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} /> {t('tickets.internal')}</label>
              <Btn disabled={!text.trim()} onClick={async () => { const ok = await post('/comments', { body: text.trim(), internal }, t('tickets.sent')); if (ok) setText(''); }}>{t('tickets.send')}</Btn>
            </div>
          )}
          <FormModal
            open={resolving}
            onClose={() => setResolving(false)}
            title={t('tickets.resolve')}
            fields={[{ key: 'resolution', label: t('tickets.resolution'), type: 'textarea', required: true }]}
            onSubmit={(v) => post('/resolve', { resolution: v.resolution, version: x.version }, t('tickets.resolved'))}
          />
        </div>
      )}
    </Drawer>
  );
}
