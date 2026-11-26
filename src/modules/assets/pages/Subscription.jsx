// One subscription: plan, cost per cycle / month / year, renewal (auto or by hand) and notice, seats given to people,
// paid renewals and how each is spread over the months (yearly plans, TK 242), history; renew, cancel at the end
// of the term, resume, edit, delete.
import { ArrowLeft, Ban, Pencil, Play, RefreshCw, Trash2, UserMinus, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { dayDiff, fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { Btn, Card, CardTitle, Empty, Modal, PageHeader, Pill, Reveal, cx } from '../../../ui/ui';
import { PeopleSelect, RenewModal, SubEditor } from '../components/Modals';
import { KindBadge, Person, Row, SubPill, emptyCls, tableWrap, td, th, useDirectory, useMoney } from '../components/parts';
import { CURRENT_PERIOD, addMonths, cycleCost, isLive, monthlyCost, periodOf, seatsFree, seatsUsed, subscriptionCostIn, yearlyCost } from '../logic';
import { useAssetActions, useAssetsStore, useSubs } from '../store';

export default function Subscription({ onNavigate, params, recordId }) {
  const { t } = useI18n();
  const access = useAccess();
  const money = useMoney();
  const dir = useDirectory();
  const act = useAssetActions();
  const subs = useSubs();
  const last = useAssetsStore((s) => s.last.sub);
  const setLast = useAssetsStore((s) => s.setLast);
  const categories = useAssetsStore((s) => s.categories);
  const id = params?.sub || recordId || last;
  const s = subs.find((x) => x.id === id);
  const [modal, setModal] = useState(null); // edit | renew | delete | cancel
  const [seat, setSeat] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    if (s && last !== s.id) setLast?.('sub', s.id);
    setModal(null);
    setErr('');
  }, [s?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s)
    return (
      <div className="px-4 pb-10 pt-[26px] sm:px-5">
        <Empty title={t('assets.sub.notFound')} />
        <div className="text-center"><Btn variant="soft" icon={ArrowLeft} onClick={() => onNavigate('assets-subscriptions')}>{t('assets.sub.back')}</Btn></div>
      </div>
    );
  const can = (x) => access.can('assets', 'subscriptions', x);
  const days = dayDiff(s.renewal);
  const assigned = s.assigned || [];
  const free = seatsFree(s);
  const months = s.cycle === 'yearly' ? Array.from({ length: 12 }, (_, i) => addMonths(periodOf(s.renewals?.[0]?.from || s.start), i)) : [];
  const addSeat = () => {
    const r = act.assignSeat(s.id, seat);
    if (r.error) return setErr(t(`assets.err.${r.error}`));
    setSeat('');
    setErr('');
  };
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <button type="button" onClick={() => onNavigate('assets-subscriptions')} className="mb-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-3 hover:text-ink"><ArrowLeft size={14} />{t('assets.sub.back')}</button>
      <PageHeader
        eyebrow={`${s.code} · ${categories.find((c) => c.id === s.category)?.name || ''}`}
        title={s.name}
        subtitle={[s.plan, s.vendorName].filter(Boolean).join(' · ')}
        actions={
          <div className="flex flex-wrap gap-2" data-card="actions">
            {can('edit') && s.status !== 'cancelled' && <Btn icon={RefreshCw} onClick={() => setModal('renew')}>{s.status === 'expired' ? t('assets.sub.renewAgain') : t('assets.sub.renewNow')}</Btn>}
            {can('edit') && s.status === 'active' && <Btn variant="soft" icon={Ban} onClick={() => setModal('cancel')}>{t('assets.sub.cancel')}</Btn>}
            {can('edit') && s.status === 'cancel_pending' && <Btn variant="soft" icon={Play} onClick={() => act.cancelSub(s.id, false)}>{t('assets.sub.resume')}</Btn>}
            {can('edit') && <Btn variant="soft" icon={Pencil} onClick={() => setModal('edit')}>{t('assets.edit')}</Btn>}
            {can('delete') && !(s.renewals || []).length && <Btn variant="soft" icon={Trash2} onClick={() => setModal('delete')}>{t('assets.delete')}</Btn>}
          </div>
        }
      />
      <Reveal i={1} className="mt-5 grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-4">
          <Card className="p-5">
            <div className="flex flex-wrap items-center gap-3">
              <KindBadge kind="subscription" size={44} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><SubPill status={s.status} /><Pill tone="grey">{t(`assets.cycle.${s.cycle}`)}</Pill>{isLive(s) && <Pill tone={s.autoRenew && s.status === 'active' ? 'green' : 'amber'}>{s.status === 'cancel_pending' ? t('assets.sub.ends') : s.autoRenew ? t('assets.sub.auto') : t('assets.sub.manual')}</Pill>}</div>
                <p className="mt-1.5 text-[12.5px] text-ink-3" data-card="renewal">
                  {isLive(s) ? (s.status === 'cancel_pending' ? t('assets.sub.endsOn', { date: fmtDay(s.renewal), count: days }) : t('assets.sub.renewsOn', { date: fmtDay(s.renewal), count: days })) : s.endedOn ? t('assets.sub.endedOn', { date: fmtDay(s.endedOn) }) : ''}
                </p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[['cycleCost', money.fmt(cycleCost(s))], ['month', money.fmt(monthlyCost(s, money.cur))], ['year', money.fmt(yearlyCost(s, money.cur))], ['seatsLabel', s.seats ? `${seatsUsed(s)} / ${s.seats}` : seatsUsed(s) || '—']].map(([k, v]) => (
                <div key={k} className="rounded-2xl bg-white p-3 shadow-chip"><span className="block text-[11.5px] text-ink-4">{t(`assets.sub.${k}`)}</span><b className="text-[15px] tabular-nums">{v}</b></div>
              ))}
            </div>
          </Card>
          <Card className="p-5">
            <CardTitle title={t('assets.sub.seatsTitle')} subtitle={s.seats ? t('assets.sub.seatsSub', { free: Math.max(0, s.seats - assigned.length) }) : t('assets.sub.noLimit')} />
            {can('assign') && isLive(s) && (
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <div className="min-w-[220px] flex-1"><PeopleSelect label={t('assets.sub.givePerson')} value={seat} onChange={setSeat} exclude={assigned.map((x) => x.user)} /></div>
                <Btn icon={UserPlus} onClick={addSeat} disabled={!seat || !free}>{t('assets.sub.giveSeat')}</Btn>
              </div>
            )}
            {err && <p className="mt-2 text-[12.5px] font-semibold text-[#c83e3e]" role="alert">{err}</p>}
            {assigned.length === 0 ? <p className={cx(emptyCls, 'mt-3')}>{t('assets.sub.noSeats')}</p> : (
              <ul className="mt-3 grid gap-2 sm:grid-cols-2" data-list="seats">
                {[...assigned].sort((a, b) => dir.name(a.user).localeCompare(dir.name(b.user))).map((x) => (
                  <li key={x.user} className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 shadow-chip" data-seat={x.user}>
                    <Person id={x.user} size={24} sub={dir.user(x.user)?.status === 'suspended' ? t('assets.people.left') : t('assets.sub.since', { date: x.from })} />
                    {can('assign') && <button type="button" onClick={() => act.revokeSeat(s.id, x.user)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-black/5" aria-label={t('assets.sub.revoke', { name: dir.name(x.user) })}><UserMinus size={15} /></button>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="p-0">
            <div className="px-5 pt-5"><CardTitle title={t('assets.sub.renewals')} subtitle={t('assets.sub.renewalsSub')} /></div>
            <div className={cx(tableWrap, 'mt-3 rounded-none ring-0')}>
              <table className="w-full min-w-[520px] text-left text-[12.5px]" data-table="renewals">
                <thead><tr>{['date', 'period', 'seats', 'by'].map((k) => <th key={k} className={th}>{t(`assets.sub.col.${k}`)}</th>)}<th className={cx(th, 'text-right')}>{t('assets.sub.col.amount')}</th></tr></thead>
                <tbody>
                  {(s.renewals || []).length === 0 && <tr><td colSpan={5} className={cx(td, 'text-ink-4')}>{t('assets.sub.noRenewals')}</td></tr>}
                  {(s.renewals || []).map((r) => (
                    <tr key={r.id} className="border-t border-black/[.05] bg-white/60">
                      <td className={td}>{fmtDay(r.date)}</td>
                      <td className={cx(td, 'text-ink-3')}>{r.from} → {r.to}</td>
                      <td className={td}>{r.seats || '—'}</td>
                      <td className={cx(td, 'text-ink-3')}>{r.auto ? t('assets.sub.autoRenewed') : dir.name(r.by)}</td>
                      <td className={cx(td, 'text-right font-semibold tabular-nums')}>{money.fmt(r.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          {s.cycle === 'yearly' && (s.renewals || []).length > 0 && (
            <Card className="p-5">
              <CardTitle title={t('assets.sub.spread')} subtitle={t('assets.sub.spreadSub')} />
              <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6" data-card="spread">
                {months.map((p) => (
                  <div key={p} className={cx('rounded-xl px-2.5 py-2 text-center text-[11.5px]', p === CURRENT_PERIOD ? 'bg-brand-50 ring-1 ring-brand-200' : 'bg-white shadow-chip')}>
                    <span className="block text-ink-4">{p}</span><b className="tabular-nums">{money.fmt(subscriptionCostIn(s, p, money.cur))}</b>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
        <div className="space-y-4">
          <Card className="p-5">
            <CardTitle title={t('assets.sub.details')} />
            <div className="mt-2">
              <Row label={t('assets.f.owner')}><Person id={s.owner} size={22} /></Row>
              <Row label={t('assets.f.dept')}>{dir.dept(s.dept)?.name || '—'}</Row>
              <Row label={t('assets.f.billing')}>{t(`assets.billing.${s.billing}`)}</Row>
              <Row label={s.billing === 'per_seat' ? t('assets.sub.pricePerSeat') : t('assets.sub.price')}>{money.fmt(s.price)}</Row>
              <Row label={t('assets.f.start')}>{fmtDay(s.start)}</Row>
              <Row label={t('assets.f.notice')}>{t('assets.sub.noticeDays', { count: s.notice })}</Row>
              <Row label={t('assets.f.po')}>{s.po || '—'}</Row>
              <Row label={t('assets.f.bill')}>{s.bill || '—'}</Row>
              <Row label={t('assets.sub.account')}>{s.cycle === 'yearly' ? t('assets.sub.prepaid') : t('assets.sub.expensed')}</Row>
              {s.url && <Row label={t('assets.f.url')}><a href={s.url} target="_blank" rel="noreferrer" className="underline">{s.url.replace(/^https?:\/\//, '')}</a></Row>}
              {s.notes && <Row label={t('assets.f.notes')}>{s.notes}</Row>}
            </div>
          </Card>
          <Card className="p-5">
            <CardTitle title={t('assets.asset.activity')} />
            <ul className="mt-2 space-y-2 text-[12.5px]" data-list="history">
              {(s.history || []).length === 0 && <li className="text-ink-4">—</li>}
              {(s.history || []).slice(0, 20).map((x, i) => (
                <li key={i} className="flex gap-2"><span className="w-[92px] shrink-0 text-ink-4">{x.at}</span><span><b>{x.by ? dir.name(x.by) : t('assets.system')}</b> {t(`assets.act.${x.action}`)}{x.meta ? ` · ${x.meta}` : ''}</span></li>
              ))}
            </ul>
          </Card>
        </div>
      </Reveal>
      <SubEditor open={modal === 'edit'} onClose={() => setModal(null)} sub={s} />
      <RenewModal open={modal === 'renew'} onClose={() => setModal(null)} sub={s} />
      <Modal open={modal === 'cancel'} onClose={() => setModal(null)} width={440} title={t('assets.sub.cancelTitle', { name: s.name })} footer={<><Btn variant="ghost" onClick={() => setModal(null)}>{t('assets.back')}</Btn><Btn onClick={() => (act.cancelSub(s.id, true), setModal(null))}>{t('assets.sub.cancel')}</Btn></>}>
        <p className="text-[13px] text-ink-3">{t('assets.sub.cancelText', { date: fmtDay(s.renewal), count: assigned.length })}</p>
      </Modal>
      <Modal open={modal === 'delete'} onClose={() => setModal(null)} width={420} title={t('assets.sub.deleteTitle', { code: s.code })} footer={<><Btn variant="ghost" onClick={() => setModal(null)}>{t('assets.cancel')}</Btn><Btn onClick={() => { if (!act.removeSub(s.id).error) onNavigate('assets-subscriptions'); }}>{t('assets.delete')}</Btn></>}>
        <p className="text-[13px] text-ink-3">{t('assets.sub.deleteText')}</p>
      </Modal>
    </div>
  );
}
