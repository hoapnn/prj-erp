// Assets overview. Asset managers and accountants see the company: book value, what is out with people, monthly
// subscription cost, renewals, people leaving, warranty and maintenance due, value by category and the next
// period close. Everyone sees what they hold, handovers to confirm and their requests.
import { CalendarClock, Check, Cloud, HandCoins, Inbox, Laptop, PackageCheck, Plus, ShieldAlert, Users, Wrench, X } from 'lucide-react';
import { useMemo } from 'react';
import { dayDiff, fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useApprovals } from '../../../platform/store';
import { MeterRow } from '../../../ui/charts';
import Kpi from '../../../ui/Kpi';
import { Avatar, Btn, Card, CardTitle, PageHeader, Reveal, cx } from '../../../ui/ui';
import { KindBadge, ReqPill, StatusPill, emptyCls, useMoney } from '../components/parts';
import { CURRENT_PERIOD, addMonths, isLive, monthlyCost, nbvAt, periodLines, renewsSoon, warrantyLeft } from '../logic';
import { HELD, sellingWith, useAssetActions, useAssets, useAssetsAccess, useAssetsStore, useLeavers, useRequests, useSubs } from '../store';
import { useStore as usePlatform } from '../../../platform/store';

export function MyHoldings({ onNavigate }) {
  const { t } = useI18n();
  const ctx = useAssetsAccess();
  const money = useMoney();
  const act = useAssetActions();
  const assets = useAssetsStore((s) => s.assets).filter((a) => a.holder === ctx.me.id && HELD(a));
  const subs = useAssetsStore((s) => s.subs).filter((s) => isLive(s) && (s.assigned || []).some((x) => x.user === ctx.me.id));
  const handovers = useAssetsStore((s) => s.handovers).filter((h) => h.user === ctx.me.id && !h.confirmed && h.type !== 'return');
  return (
    <Card className="p-5" data-card="mine">
      <CardTitle title={t('assets.dash.mine')} subtitle={t('assets.dash.mineSub', { assets: assets.length, seats: subs.length })} />
      {handovers.map((h) => (
        <div key={h.id} className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-3 shadow-chip" data-handover={h.number}>
          <span className="text-[12.5px]"><b>{h.number}</b> · {t('assets.dash.toConfirm', { count: h.assets.length, by: personById(h.by)?.name || h.by })}</span>
          <Btn variant="dark" icon={Check} onClick={() => act.confirm(h.id)}>{t('assets.dash.confirm')}</Btn>
        </div>
      ))}
      {assets.length + subs.length === 0 ? (
        <p className={cx(emptyCls, 'mt-3')}>{t('assets.dash.noneMine')}</p>
      ) : (
        <ul className="mt-2 divide-y divide-black/[.05]">
          {assets.map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => onNavigate('assets-asset', { asset: a.id })} className="flex w-full items-center gap-3 py-2.5 text-left">
                <KindBadge kind={a.kind} size={30} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold text-ink">{a.name}</span>
                  <span className="block truncate text-[11.5px] text-ink-4">{a.code}{a.serial ? ` · ${a.serial}` : ''} · {t('assets.dash.since', { date: fmtDay(a.since || a.inServiceDate) })}</span>
                </span>
                <StatusPill status={a.status} />
              </button>
            </li>
          ))}
          {subs.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => onNavigate('assets-subscription', { sub: s.id })} className="flex w-full items-center gap-3 py-2.5 text-left">
                <KindBadge kind="subscription" size={30} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold text-ink">{s.name}</span>
                  <span className="block truncate text-[11.5px] text-ink-4">{s.plan || s.code} · {t('assets.dash.seat')}</span>
                </span>
                {s.billing === 'per_seat' && <span className="shrink-0 text-[11.5px] text-ink-4">{money.fmt(monthlyCost({ ...s, seats: 1 }, money.cur))}{t('assets.perMonth')}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function MyRequests({ onNavigate }) {
  const { t } = useI18n();
  const ctx = useAssetsAccess();
  const mine = useRequests().filter((r) => r.requester === ctx.me.id).slice(0, 5);
  return (
    <Card className="p-5" data-card="my-requests">
      <CardTitle title={t('assets.dash.myRequests')} subtitle={t('assets.dash.myRequestsSub')} right={ctx.can('assets', 'requests', 'create') && <Btn variant="soft" icon={Plus} onClick={() => onNavigate('assets-requests', { create: Date.now() })}>{t('assets.newRequest')}</Btn>} />
      {mine.length === 0 ? (
        <p className={cx(emptyCls, 'mt-3')}>{t('assets.dash.noRequests')}</p>
      ) : (
        <ul className="mt-2 divide-y divide-black/[.05]">
          {mine.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => onNavigate('assets-requests', { request: r.id })} className="flex w-full items-center justify-between gap-3 py-2.5 text-left">
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-semibold text-ink">{r.item}</span>
                  <span className="block truncate text-[11.5px] text-ink-4">{r.number}</span>
                </span>
                <ReqPill status={r.status} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function Dashboard({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const { state } = usePlatform();
  const ctx = useAssetsAccess();
  const money = useMoney();
  const approvals = useApprovals();
  const assets = useAssets();
  const subs = useSubs();
  const leavers = useLeavers();
  const requests = useRequests();
  const store = useAssetsStore((s) => s);
  const wide = ctx.scope !== 'own';
  const waiting = approvals.waiting.filter((a) => a.module === 'assets');
  const m = useMemo(() => {
    const posted = store.settings.postedThrough || addMonths(CURRENT_PERIOD, -1);
    const live = assets.filter((a) => a.status !== 'disposed');
    const fixed = live.filter((a) => a.kind === 'fixed');
    const nbv = fixed.reduce((n, a) => n + nbvAt(a, posted, money.cur), 0);
    const liveSubs = subs.filter(isLive);
    const next = store.settings.postedThrough ? addMonths(store.settings.postedThrough, 1) : CURRENT_PERIOD;
    const close = periodLines({ assets: store.assets, subs: store.subs, categories: store.categories, period: next, cur: money.cur, selling: sellingWith(store.settings, state.erp.departments) });
    const byCat = store.categories.filter((c) => c.kind !== 'subscription').map((c) => [c, live.filter((a) => a.category === c.id)]).filter(([, l]) => l.length).map(([c, l]) => [c, l.length, l.reduce((n, a) => n + (a.kind === 'fixed' ? nbvAt(a, posted, money.cur) : a.cost), 0)]).sort((a, b) => b[2] - a[2]);
    const due = [
      ...live.filter((a) => a.warranty?.until && warrantyLeft(a) >= 0 && warrantyLeft(a) <= (store.settings.warrantyDays || 30)).map((a) => ({ id: `w-${a.id}`, kind: 'warranty', date: a.warranty.until, a })),
      ...store.maintenance.filter((x) => x.status === 'scheduled' && dayDiff(x.date) <= 30).map((x) => ({ id: `m-${x.id}`, kind: 'maint', date: x.date, a: store.assets.find((a) => a.id === x.asset), x })).filter((x) => x.a && ctx.seesAsset(x.a)),
      ...store.maintenance.filter((x) => x.status === 'in_progress').map((x) => ({ id: `r-${x.id}`, kind: 'repair', date: x.date, a: store.assets.find((a) => a.id === x.asset), x })).filter((x) => x.a && ctx.seesAsset(x.a)),
    ].sort((a, b) => a.date.localeCompare(b.date));
    return {
      live, fixed, nbv, out: live.filter(HELD).length, stock: live.filter((a) => a.status === 'in_stock').length,
      monthly: liveSubs.reduce((n, s) => n + monthlyCost(s, money.cur), 0), renewing: liveSubs.filter((s) => dayDiff(s.renewal) <= 30).sort((a, b) => a.renewal.localeCompare(b.renewal)),
      next, close, byCat, due, posted,
    };
  }, [assets, subs, store, money.cur, state.erp.departments, ctx]);
  const maxCat = Math.max(1, ...m.byCat.map((x) => x[2]));
  const toFulfil = requests.filter((r) => r.status === 'approved');
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('assets.name')}
        title={wide ? t('assets.dash.title') : t('assets.dash.titleMine')}
        subtitle={wide ? t('assets.dash.subtitle', { count: m.live.length, out: m.out, subs: subs.filter(isLive).length }) : t('assets.dash.subtitleMine')}
        actions={
          <>
            {access.can('assets', 'requests', 'create') && <Btn variant="soft" icon={Inbox} onClick={() => onNavigate('assets-requests', { create: Date.now() })}>{t('assets.newRequest')}</Btn>}
            {access.can('assets', 'assets', 'create') && <Btn icon={Plus} onClick={() => onNavigate('assets-register', { create: Date.now() })}>{t('assets.newAsset')}</Btn>}
          </>
        }
      />
      {wide && (
        <Reveal className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi icon={HandCoins} label={t('assets.dash.nbv')} value={money.fmt(m.nbv)} unit={t('assets.dash.nbvUnit', { count: m.fixed.length })} />
          <Kpi icon={Laptop} label={t('assets.dash.out')} value={m.out} unit={t('assets.dash.outUnit', { stock: m.stock })} />
          <Kpi icon={Cloud} label={t('assets.dash.subsMonth')} value={money.fmt(m.monthly)} unit={t('assets.perMonth')} />
          <Kpi icon={CalendarClock} label={t('assets.dash.renewing')} value={m.renewing.length} down={m.renewing.length > 0} />
        </Reveal>
      )}
      <Reveal i={1} className="mt-5 grid gap-4 lg:grid-cols-2">
        <MyHoldings onNavigate={onNavigate} />
        {waiting.length > 0 || wide ? (
          <Card className="p-5">
            <CardTitle title={t('assets.dash.decide')} subtitle={t('assets.dash.decideSub')} />
            {toFulfil.length > 0 && ctx.manage && <Btn variant="soft" className="mt-2 max-w-full" onClick={() => onNavigate('assets-requests', { tab: 'fulfil' })}>{t('assets.dash.toFulfil', { count: toFulfil.length })}</Btn>}
            {waiting.length === 0 ? (
              <p className={cx(emptyCls, 'mt-3')}>{t('assets.dash.nothing')}</p>
            ) : (
              <ul className="mt-1 divide-y divide-black/[.05]" data-card="waiting">
                {waiting.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5" data-approval={a.id}>
                    <button type="button" onClick={() => onNavigate(a.ref.page, a.ref.params)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                      <Avatar name={personById(a.requester)?.name || a.requester} size={28} />
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-semibold text-ink">{a.title}</span>
                        <span className="block truncate text-[11.5px] text-ink-4">{a.detail}</span>
                      </span>
                    </button>
                    <span className="flex gap-1.5">
                      <Btn variant="soft" icon={X} onClick={() => approvals.decide(a.id, 'rejected', '')}>{t('assets.decline')}</Btn>
                      <Btn variant="dark" icon={Check} onClick={() => approvals.decide(a.id, 'approved', '')}>{t('assets.approve')}</Btn>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ) : (
          <MyRequests onNavigate={onNavigate} />
        )}
      </Reveal>
      {wide && (
        <>
          <Reveal i={2} className="mt-4 grid gap-4 lg:grid-cols-3">
            <Card className="p-5">
              <CardTitle title={t('assets.dash.renewals')} subtitle={t('assets.dash.renewalsSub')} right={<Btn variant="soft" onClick={() => onNavigate('assets-subscriptions')}>{t('assets.nav.subscriptions')}</Btn>} />
              {m.renewing.length === 0 ? (
                <p className={cx(emptyCls, 'mt-3')}>{t('assets.dash.noRenewals')}</p>
              ) : (
                <ul className="mt-1 divide-y divide-black/[.05]" data-card="renewals">
                  {m.renewing.map((s) => (
                    <li key={s.id}>
                      <button type="button" onClick={() => onNavigate('assets-subscription', { sub: s.id })} className="flex w-full items-center justify-between gap-3 py-2.5 text-left" data-sub={s.code}>
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-semibold text-ink">{s.name}</span>
                          <span className="block truncate text-[11.5px] text-ink-4">{fmtDay(s.renewal)} · {s.status === 'cancel_pending' ? t('assets.sub.ends') : s.autoRenew ? t('assets.sub.auto') : t('assets.sub.manual')}</span>
                        </span>
                        <span className={cx('shrink-0 text-[12px] font-semibold', renewsSoon(s) ? 'text-[#b97c0c]' : 'text-ink-3')}>{t('assets.inDays', { count: dayDiff(s.renewal) })}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card className="p-5">
              <CardTitle title={t('assets.dash.leaving')} subtitle={t('assets.dash.leavingSub')} right={<Btn variant="soft" icon={Users} onClick={() => onNavigate('assets-people', { leaving: 1 })}>{t('assets.nav.people')}</Btn>} />
              {leavers.length === 0 ? (
                <p className={cx(emptyCls, 'mt-3')}>{t('assets.dash.noLeaving')}</p>
              ) : (
                <ul className="mt-1 divide-y divide-black/[.05]" data-card="leaving">
                  {leavers.map((l) => (
                    <li key={l.user}>
                      <button type="button" onClick={() => onNavigate('assets-people', { person: l.user })} className="flex w-full items-center gap-2.5 py-2.5 text-left" data-leaver={l.user}>
                        <Avatar name={personById(l.user)?.name || l.user} size={28} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-semibold text-ink">{personById(l.user)?.name || l.user}</span>
                          <span className="block truncate text-[11.5px] text-ink-4">{l.reason === 'suspended' ? t('assets.people.left') : t('assets.people.contractEnds', { date: fmtDay(l.date) })}</span>
                        </span>
                        <span className="shrink-0 text-[12px] font-semibold text-[#d24545]">{t('assets.dash.toTakeBack', { assets: l.assets.length, seats: l.seats.length })}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card className="p-5">
              <CardTitle title={t('assets.dash.due')} subtitle={t('assets.dash.dueSub')} right={<Btn variant="soft" icon={Wrench} onClick={() => onNavigate('assets-maintenance')}>{t('assets.nav.maintenance')}</Btn>} />
              {m.due.length === 0 ? (
                <p className={cx(emptyCls, 'mt-3')}>{t('assets.dash.noDue')}</p>
              ) : (
                <ul className="mt-1 divide-y divide-black/[.05]" data-card="due">
                  {m.due.slice(0, 6).map((x) => (
                    <li key={x.id}>
                      <button type="button" onClick={() => onNavigate('assets-asset', { asset: x.a.id })} className="flex w-full items-center gap-2.5 py-2.5 text-left">
                        <span className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-lg', x.kind === 'warranty' ? 'bg-[#fdf3dc] text-[#b97c0c]' : x.kind === 'repair' ? 'bg-[#fdecec] text-[#d24545]' : 'bg-brand-50 text-brand-700')}>{x.kind === 'warranty' ? <ShieldAlert size={14} /> : <Wrench size={14} />}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-semibold text-ink">{x.a.name}</span>
                          <span className="block truncate text-[11.5px] text-ink-4">{x.a.code} · {x.kind === 'warranty' ? t('assets.dash.warrantyEnds', { date: fmtDay(x.date) }) : x.kind === 'repair' ? t('assets.dash.inRepair', { number: x.x.number }) : t(`assets.mtype.${x.x.type}`)}</span>
                        </span>
                        <span className="shrink-0 text-[12px] font-semibold text-ink-3">{fmtDay(x.date)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </Reveal>
          <Reveal i={3} className="mt-4 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
            <Card className="p-5">
              <CardTitle title={t('assets.dash.byCategory')} subtitle={t('assets.dash.byCategorySub')} />
              <div className="mt-3 space-y-3" data-card="categories">
                {m.byCat.map(([c, n, v]) => <MeterRow key={c.id} label={`${c.name} · ${n}`} value={v} max={maxCat} right={money.fmt(v)} />)}
              </div>
            </Card>
            <Card className="p-5">
              <CardTitle title={t('assets.dash.close', { period: m.next })} subtitle={t('assets.dash.closeSub', { period: m.posted })} right={access.can('assets', 'depreciation') && <Btn variant="soft" icon={PackageCheck} onClick={() => onNavigate('assets-depreciation')}>{t('assets.nav.depreciation')}</Btn>} />
              <ul className="mt-2 space-y-2 text-[12.5px]" data-card="close">
                {['fixed', 'tool', 'subscription'].map((k) => (
                  <li key={k} className="flex justify-between"><span className="text-ink-3">{t(`assets.close.${k}`)}</span><b className="tabular-nums">{money.fmt(m.close.lines.filter((l) => l.kind === k).reduce((n, l) => n + l.amount, 0))}</b></li>
                ))}
                <li className="flex justify-between border-t border-black/[.06] pt-2"><span className="font-semibold">{t('assets.close.total')}</span><b className="tabular-nums">{money.fmt(m.close.total)}</b></li>
              </ul>
            </Card>
          </Reveal>
        </>
      )}
      {!wide && (
        <Reveal i={2} className="mt-4 grid gap-4 lg:grid-cols-2">
          <MyRequests onNavigate={onNavigate} />
          <Card className="p-5">
            <CardTitle title={t('assets.dash.rules')} subtitle={t('assets.dash.rulesSub')} />
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[12.5px] text-ink-3">
              <li>{t('assets.dash.rule1')}</li>
              <li>{t('assets.dash.rule2')}</li>
              <li>{t('assets.dash.rule3')}</li>
            </ul>
          </Card>
        </Reveal>
      )}
    </div>
  );
}
