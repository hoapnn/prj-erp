// Subscriptions: monthly and yearly plans with their cost per month and per year, seats used, the next renewal
// (auto or by hand) and status; filters, search, CSV and registering a new one.
import { CalendarClock, Cloud, Download, Plus, Search, Users, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { stripAccents } from '../../../platform/clock';
import { dayDiff, fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { Btn, Empty, PageHeader, Reveal, Segmented, cx } from '../../../ui/ui';
import { SubEditor } from '../components/Modals';
import { Person, SubPill, downloadCsv, searchCls, selectCls, tableWrap, td, th, trCls, useMoney } from '../components/parts';
import { isLive, monthlyCost, renewsSoon, seatsUsed, yearlyCost } from '../logic';
import { useAssetsStore, useSubs } from '../store';

export default function Subscriptions({ onNavigate, params }) {
  const { t } = useI18n();
  const access = useAccess();
  const money = useMoney();
  const subs = useSubs();
  const categories = useAssetsStore((s) => s.categories);
  const [status, setStatus] = useState('live');
  const [cycle, setCycle] = useState('');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(false);
  useEffect(() => {
    if (params?.create && access.can('assets', 'subscriptions', 'create')) setEdit(true);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const s = stripAccents(q.trim().toLowerCase());
  const shown = useMemo(
    () =>
      subs
        .filter((x) => (status === 'all' || (status === 'live' ? isLive(x) : status === 'ended' ? !isLive(x) : renewsSoon(x))) && (!cycle || x.cycle === cycle))
        .filter((x) => !s || stripAccents(`${x.code} ${x.name} ${x.plan} ${x.vendorName}`.toLowerCase()).includes(s))
        .sort((a, b) => (isLive(b) - isLive(a)) || a.renewal.localeCompare(b.renewal)),
    [subs, status, cycle, s],
  );
  const live = subs.filter(isLive);
  const k = {
    month: live.reduce((n, x) => n + monthlyCost(x, money.cur), 0),
    year: live.reduce((n, x) => n + yearlyCost(x, money.cur), 0),
    seats: live.reduce((n, x) => n + seatsUsed(x), 0),
    total: live.reduce((n, x) => n + (x.seats || 0), 0),
    soon: live.filter((x) => dayDiff(x.renewal) <= 30).length,
  };
  const csv = () =>
    downloadCsv('subscriptions.csv', [
      ['Code', 'Service', 'Plan', 'Vendor', 'Category', 'Cycle', 'Billing', 'Price', 'Seats', 'Seats used', 'Cost per cycle', 'Per month', 'Per year', 'Renewal', 'Auto-renew', 'Status', 'Owner'],
      ...shown.map((x) => [x.code, x.name, x.plan, x.vendorName, categories.find((c) => c.id === x.category)?.name, x.cycle, x.billing, x.price, x.seats || '', seatsUsed(x), x.billing === 'per_seat' ? x.price * x.seats : x.price, monthlyCost(x, money.cur), yearlyCost(x, money.cur), x.renewal, x.autoRenew ? 'yes' : 'no', x.status, x.owner]),
    ]);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('assets.name')}
        title={t('assets.subs.title')}
        subtitle={t('assets.subs.subtitle', { count: live.length })}
        actions={
          <>
            {access.can('assets', 'assets', 'export') && <Btn variant="soft" icon={Download} onClick={csv}>{t('assets.export')}</Btn>}
            {access.can('assets', 'subscriptions', 'create') && <Btn icon={Plus} onClick={() => setEdit(true)}>{t('assets.subs.new')}</Btn>}
          </>
        }
      />
      <Reveal className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Wallet} label={t('assets.subs.perMonth')} value={money.fmt(k.month)} />
        <Kpi icon={Cloud} label={t('assets.subs.perYear')} value={money.fmt(k.year)} />
        <Kpi icon={Users} label={t('assets.subs.seats')} value={k.seats} unit={t('assets.subs.ofSeats', { total: k.total })} />
        <Kpi icon={CalendarClock} label={t('assets.subs.soon')} value={k.soon} down={k.soon > 0} />
      </Reveal>
      <Reveal i={1} className="mt-5 flex flex-wrap items-center gap-2">
        <div className="max-w-full overflow-x-auto"><Segmented size="sm" value={status} onChange={setStatus} className="w-max bg-[#f1f3f2]" options={[{ value: 'live', label: t('assets.subs.live') }, { value: 'soon', label: t('assets.subs.dueSoon') }, { value: 'ended', label: t('assets.subs.ended') }, { value: 'all', label: t('assets.all') }]} /></div>
        <select value={cycle} onChange={(e) => setCycle(e.target.value)} className={selectCls} aria-label={t('assets.f.cycle')}>
          <option value="">{t('assets.subs.anyCycle')}</option>
          <option value="monthly">{t('assets.cycle.monthly')}</option>
          <option value="yearly">{t('assets.cycle.yearly')}</option>
        </select>
        <div className="relative ml-auto w-full sm:w-[260px]">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('assets.subs.search')} aria-label={t('assets.subs.search')} className={searchCls} />
        </div>
      </Reveal>
      <Reveal i={2} className="mt-4">
        {shown.length === 0 ? (
          <Empty icon={Cloud} title={t('assets.subs.empty')} />
        ) : (
          <>
            <div className={cx(tableWrap, 'hidden md:block')}>
              <table className="w-full min-w-[880px] text-left text-[12.5px]">
                <thead>
                  <tr>
                    {['service', 'cycle', 'seats', 'renewal', 'status', 'owner'].map((x) => <th key={x} className={th}>{t(`assets.subs.col.${x}`)}</th>)}
                    <th className={cx(th, 'text-right')}>{t('assets.subs.col.month')}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((x) => (
                    <tr key={x.id} onClick={() => onNavigate('assets-subscription', { sub: x.id })} className={trCls} data-sub={x.code}>
                      <td className={td}><b className="text-ink">{x.name}</b><span className="block text-[11px] text-ink-4">{x.code} · {x.plan || x.vendorName}</span></td>
                      <td className={cx(td, 'text-ink-3')}>{t(`assets.cycle.${x.cycle}`)}</td>
                      <td className={cx(td, 'tabular-nums')}>{x.seats ? `${seatsUsed(x)} / ${x.seats}` : seatsUsed(x) || '—'}</td>
                      <td className={cx(td, renewsSoon(x) ? 'font-semibold text-[#b97c0c]' : 'text-ink-3')}>{isLive(x) ? `${fmtDay(x.renewal)} · ${x.status === 'cancel_pending' ? t('assets.sub.ends') : x.autoRenew ? t('assets.sub.auto') : t('assets.sub.manual')}` : x.endedOn ? t('assets.sub.endedOn', { date: fmtDay(x.endedOn) }) : '—'}</td>
                      <td className={td}><SubPill status={x.status} /></td>
                      <td className={td}><Person id={x.owner} size={22} /></td>
                      <td className={cx(td, 'text-right font-bold tabular-nums')}>{isLive(x) ? money.fmt(monthlyCost(x, money.cur)) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="space-y-2 md:hidden">
              {shown.map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => onNavigate('assets-subscription', { sub: x.id })} className="w-full rounded-2xl bg-white p-3 text-left shadow-chip" data-sub={x.code}>
                    <span className="flex items-start justify-between gap-2"><b className="min-w-0 truncate text-[13px] text-ink">{x.name}</b><SubPill status={x.status} /></span>
                    <span className="mt-0.5 block truncate text-[11.5px] text-ink-4">{x.code} · {t(`assets.cycle.${x.cycle}`)} · {x.seats ? t('assets.subs.seatsOf', { used: seatsUsed(x), total: x.seats }) : x.plan}</span>
                    <span className="mt-1 flex justify-between text-[12px]"><span className={renewsSoon(x) ? 'font-semibold text-[#b97c0c]' : 'text-ink-3'}>{isLive(x) ? fmtDay(x.renewal) : '—'}</span><b className="tabular-nums">{isLive(x) ? `${money.fmt(monthlyCost(x, money.cur))}${t('assets.perMonth')}` : ''}</b></span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Reveal>
      <SubEditor open={edit} onClose={() => setEdit(false)} onSaved={(x) => x && onNavigate('assets-subscription', { sub: x.id })} />
    </div>
  );
}
