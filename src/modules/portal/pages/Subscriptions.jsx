// Subscriptions: one per organization (plan, period, status, seats, monthly amount, next renewal), requests from
// tenants waiting for a decision, and the history of seat and module changes with their prorated amounts.
import { Check, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { quote } from '../logic';
import { addDays, fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useUi, useVvs } from '../../../platform/store';
import { Btn, Card, PageHeader, Reveal, cx } from '../../../ui/ui';
import { SubStatus, Tabs, Tag, emptyCls, requestLabel, tdCls, thCls, useNames, vnd, vndShort } from '../components/parts';

export default function Subscriptions({ onNavigate, params }) {
  const { t } = useI18n();
  const { vvs, data, dispatch, access } = useVvs();
  const { toast } = useUi();
  const names = useNames();
  const [tab, setTab] = useState(params?.tab || 'subs');
  const [notes, setNotes] = useState({});
  const edit = access.can('portal', 'subscriptions', 'edit');
  const rows = useMemo(() => vvs.subscriptions.map((s) => ({ s, q: data[s.tenantId] ? quote(vvs, s, data[s.tenantId].modules) : null, seats: (data[s.tenantId]?.modules || []).filter((m) => m.licensed && m.id !== 'admin').reduce((a, m) => a + (m.seats || 0), 0) })), [vvs, data]);
  const pending = vvs.requests.filter((r) => r.status === 'pending');
  const decide = (r, status) => {
    dispatch({ type: 'vvs/request.decide', id: r.id, status, by: access.real.id, note: (notes[r.id] || '').trim() });
    toast(t(status === 'approved' ? 'portal.subs.approved' : 'portal.subs.declined', { name: names.tenantName(r.tenantId) }));
  };
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('portal.eyebrow')} title={t('portal.subs.title')} subtitle={t('portal.subs.subtitle', { count: pending.length })} />
      <Reveal i={1} className="mt-5">
        <Tabs value={tab} onChange={setTab} options={[{ value: 'subs', label: t('portal.subs.tabSubs'), count: rows.length }, { value: 'requests', label: t('portal.subs.tabRequests'), count: pending.length }, { value: 'changes', label: t('portal.subs.tabChanges'), count: vvs.changes.length }]} />
      </Reveal>
      <Reveal i={2} className="mt-4">
        {tab === 'subs' && (
          <Card className="p-2 sm:p-3">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[12.5px]" data-table="subs">
                <thead><tr>{['org', 'plan', 'status', 'seats', 'amount', 'mrr', 'renewal'].map((k) => <th key={k} className={thCls}>{t(`portal.subs.col.${k}`)}</th>)}</tr></thead>
                <tbody>
                  {rows.map(({ s, q, seats }) => (
                    <tr key={s.id} onClick={() => onNavigate('portal-tenant', { tenant: s.tenantId })} className="cursor-pointer border-t border-black/[.05] hover:bg-soft/70" data-sub={s.tenantId}>
                      <td className={cx(tdCls, 'font-semibold text-ink')}>{names.tenantName(s.tenantId)}</td>
                      <td className={tdCls}>{vvs.plans.find((p) => p.id === s.plan)?.name}<span className="block text-[11.5px] text-ink-4">{t(`portal.period.${s.period}`)}{s.coupon ? ` · ${s.coupon}` : ''}</span></td>
                      <td className={tdCls}><SubStatus status={s.status} /></td>
                      <td className={cx(tdCls, 'tabular-nums')}>{seats}</td>
                      <td className={cx(tdCls, 'tabular-nums')}>{q ? vnd(q.total) : '—'}</td>
                      <td className={cx(tdCls, 'font-semibold tabular-nums')}>{q && s.status !== 'trial' ? vndShort(q.mrr) : '—'}</td>
                      <td className={tdCls}>{s.status === 'trial' ? t('portal.subs.trialUntil', { date: fmtDay(s.trialEnds) }) : s.periodEnd ? fmtDay(addDays(s.periodEnd, 1)) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
        {tab === 'requests' && (
          <Card className="p-5">
            {vvs.requests.length === 0 ? <p className={emptyCls}>{t('portal.subs.noRequests')}</p> : (
              <ul className="divide-y divide-black/[.05]" data-list="requests">
                {vvs.requests.map((r) => (
                  <li key={r.id} className="py-3" data-request={r.id}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <span className="min-w-0">
                        <span className="block text-[13px] font-semibold text-ink">{names.tenantName(r.tenantId)}: {requestLabel(r, t)}</span>
                        <span className="block text-[11.5px] text-ink-4">{names.person(r.by, r.tenantId)} · {fmtDay(r.at)}{r.note ? ` · “${r.note}”` : ''}</span>
                        {r.status !== 'pending' && <span className="mt-0.5 block text-[11.5px] text-ink-4">{t('portal.subs.decidedBy', { who: names.person(r.decidedBy), date: fmtDay(r.decidedAt || r.at) })}{r.reply ? ` · “${r.reply}”` : ''}</span>}
                      </span>
                      <Tag tone={r.status === 'approved' ? 'green' : r.status === 'declined' ? 'red' : 'amber'}>{t(`portal.reqStatus.${r.status}`)}</Tag>
                    </div>
                    {r.status === 'pending' && edit && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <input value={notes[r.id] || ''} onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))} placeholder={t('portal.subs.replyPh')} aria-label={t('portal.subs.replyPh')} className="h-9 min-w-0 flex-1 basis-[200px] rounded-full bg-white px-3.5 text-[12.5px] shadow-chip outline-none ring-1 ring-black/[.03] focus:ring-2 focus:ring-brand-300" />
                        <Btn variant="soft" icon={X} onClick={() => decide(r, 'declined')}>{t('portal.subs.decline')}</Btn>
                        <Btn variant="dark" icon={Check} onClick={() => decide(r, 'approved')}>{t('portal.subs.approve')}</Btn>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
        {tab === 'changes' && (
          <Card className="p-5">
            {vvs.changes.length === 0 ? <p className={emptyCls}>{t('portal.subs.noChanges')}</p> : (
              <ul className="divide-y divide-black/[.05] text-[12.5px]" data-list="changes">
                {vvs.changes.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="min-w-0">
                      <span className="block font-semibold text-ink">{names.tenantName(c.tenantId)}: {t('portal.tenant.change', { module: t(`portal.moduleName.${c.module}`), from: c.from, to: c.to })}</span>
                      <span className="block text-[11.5px] text-ink-4">{fmtDay(c.at)} · {names.person(c.by)}{c.note ? ` · ${c.note}` : ''}</span>
                    </span>
                    <span className="text-right">
                      <span className="block font-semibold tabular-nums">{c.amount ? vnd(c.amount) : '—'}</span>
                      {c.amount > 0 && <Tag tone={c.billed ? 'green' : 'amber'}>{t(c.billed ? 'portal.tenant.billed' : 'portal.tenant.unbilled')}</Tag>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </Reveal>
    </div>
  );
}
