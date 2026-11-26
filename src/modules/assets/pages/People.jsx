// People and what they hold: assets, tools and seats per person with their value, people leaving (suspended, or a
// contract that ends soon) flagged; one person's holdings with take back / transfer, seats to revoke, handover
// records to print or confirm, and "take everything back" for someone who leaves.
import { ArrowRightLeft, CornerDownLeft, PackageX, Printer, Search, UserMinus, UserPlus, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { stripAccents } from '../../../platform/clock';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useStore as usePlatform } from '../../../platform/store';
import { Avatar, Btn, Card, CardTitle, Empty, Modal, PageHeader, Pill, Reveal, Segmented, cx } from '../../../ui/ui';
import { HandoverModal, ReturnModal } from '../components/Modals';
import { KindBadge, StatusPill, emptyCls, searchCls, useDirectory, useMoney } from '../components/parts';
import { printHandover } from '../components/print';
import { isLive } from '../logic';
import { HELD, useAssetActions, useAssets, useAssetsAccess, useAssetsStore, useLeavers, useSubs } from '../store';

export default function People({ onNavigate, params }) {
  const { t } = useI18n();
  const access = useAccess();
  const { state } = usePlatform();
  const ctx = useAssetsAccess();
  const money = useMoney();
  const dir = useDirectory();
  const act = useAssetActions();
  const assets = useAssets();
  const subs = useSubs();
  const leavers = useLeavers();
  const handovers = useAssetsStore((s) => s.handovers);
  const all = useAssetsStore((s) => s.assets);
  const [filter, setFilter] = useState(params?.leaving ? 'leaving' : 'holding');
  const [q, setQ] = useState('');
  const [person, setPerson] = useState(params?.person || null);
  const [sel, setSel] = useState([]);
  const [modal, setModal] = useState(null); // handover | transfer | return | all
  useEffect(() => {
    if (params?.person) setPerson(params.person);
    if (params?.leaving) setFilter('leaving');
  }, [params]);
  useEffect(() => setSel([]), [person]);
  const manage = ctx.manage;
  const leaving = Object.fromEntries(leavers.map((l) => [l.user, l]));
  const rows = useMemo(() => {
    const ids = new Set([...assets.filter(HELD).map((a) => a.holder), ...subs.filter(isLive).flatMap((s) => (s.assigned || []).map((x) => x.user))]);
    if (filter === 'everyone') dir.people.forEach((u) => (!ctx.owners || ctx.owners.has(u.id)) && ids.add(u.id));
    const s = stripAccents(q.trim().toLowerCase());
    return [...ids]
      .map((id) => {
        const held = assets.filter((a) => a.holder === id && HELD(a));
        const seats = subs.filter((x) => isLive(x) && (x.assigned || []).some((y) => y.user === id));
        return { id, u: dir.user(id), held, seats, value: held.reduce((n, a) => n + a.cost, 0) };
      })
      .filter((r) => r.u && (filter !== 'leaving' || leaving[r.id]) && (!s || stripAccents(`${r.u.name} ${r.u.title}`.toLowerCase()).includes(s)))
      .sort((a, b) => Number(!!leaving[b.id]) - Number(!!leaving[a.id]) || a.u.name.localeCompare(b.u.name));
  }, [assets, subs, filter, q, dir, leavers, ctx.owners]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = person && rows.find((r) => r.id === person) ? rows.find((r) => r.id === person) : person ? { id: person, u: dir.user(person), held: assets.filter((a) => a.holder === person && HELD(a)), seats: subs.filter((x) => isLive(x) && (x.assigned || []).some((y) => y.user === person)), value: 0 } : null;
  const records = cur ? handovers.filter((h) => h.user === cur.id || h.from === cur.id).sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number)) : [];
  const print = (h) => printHandover(h, { org: state.tenant.name || 'Vạn Vật Số', assets: all, name: dir.name, title: (u) => dir.user(u)?.title, fmt: money.fmt });
  const toggle = (id) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  const takeAll = () => {
    if (cur.held.length) act.takeBack(cur.held.map((a) => a.id), { note: t('assets.people.offboardNote') });
    cur.seats.forEach((s) => act.revokeSeat(s.id, cur.id));
    setModal(null);
  };
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('assets.name')} title={t('assets.people.title')} subtitle={t('assets.people.subtitle', { count: rows.length, leaving: leavers.length })} />
      <Reveal i={1} className="mt-5 flex flex-wrap items-center gap-2">
        <Segmented size="sm" value={filter} onChange={setFilter} className="bg-[#f1f3f2]" options={[{ value: 'holding', label: t('assets.people.holding') }, { value: 'leaving', label: t('assets.people.leavingN', { count: leavers.length }) }, { value: 'everyone', label: t('assets.people.everyone') }]} />
        <div className="relative ml-auto w-full sm:w-[260px]">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('assets.people.search')} aria-label={t('assets.people.search')} className={searchCls} />
        </div>
      </Reveal>
      <Reveal i={2} className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <Card className="p-2">
          {rows.length === 0 ? (
            <Empty icon={Users} title={t('assets.people.empty')} />
          ) : (
            <ul className="divide-y divide-black/[.05]" data-list="people">
              {rows.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setPerson(r.id)} className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition', person === r.id ? 'bg-white shadow-chip' : 'hover:bg-white/60')} data-person={r.id}>
                    <Avatar name={r.u.name} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2"><span className="truncate text-[13px] font-semibold text-ink">{r.u.name}</span>{leaving[r.id] && <Pill tone="red">{leaving[r.id].reason === 'suspended' ? t('assets.people.leftTag') : t('assets.people.leavingTag')}</Pill>}</span>
                      <span className="block truncate text-[11.5px] text-ink-4">{r.u.title} · {dir.dept(r.u.dept)?.name}</span>
                    </span>
                    <span className="shrink-0 text-right text-[11.5px] text-ink-3"><b className="block text-[12.5px] text-ink">{t('assets.people.counts', { assets: r.held.length, seats: r.seats.length })}</b>{money.fmt(r.value)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {cur?.u ? (
          <div className="min-w-0 space-y-4" data-card="person">
            <Card className="p-5">
              <div className="flex flex-wrap items-center gap-3">
                <Avatar name={cur.u.name} size={44} />
                <div className="min-w-0 flex-1">
                  <h3 className="text-[16px] font-bold text-ink">{cur.u.name}</h3>
                  <p className="text-[12px] text-ink-4">{cur.u.title} · {dir.dept(cur.u.dept)?.name}</p>
                </div>
                {manage && <Btn variant="soft" icon={UserPlus} onClick={() => setModal('handover')}>{t('assets.people.give')}</Btn>}
              </div>
              {leaving[cur.id] && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#fdecec] p-3 text-[12.5px] text-[#a83434]" data-card="leaver">
                  <span>{leaving[cur.id].reason === 'suspended' ? t('assets.people.leftLong') : t('assets.people.leavingLong', { date: fmtDay(leaving[cur.id].date) })}</span>
                  {manage && (cur.held.length > 0 || cur.seats.length > 0) && <Btn variant="dark" icon={PackageX} onClick={() => setModal('all')}>{t('assets.people.takeAll')}</Btn>}
                </div>
              )}
            </Card>
            <Card className="p-5">
              <CardTitle title={t('assets.people.assets', { count: cur.held.length })} right={manage && sel.length > 0 && (
                <span className="flex gap-1.5">
                  <Btn variant="soft" icon={ArrowRightLeft} onClick={() => setModal('transfer')}>{t('assets.asset.transfer')}</Btn>
                  <Btn variant="dark" icon={CornerDownLeft} onClick={() => setModal('return')}>{t('assets.people.takeBackN', { count: sel.length })}</Btn>
                </span>
              )} />
              {cur.held.length === 0 ? <p className={cx(emptyCls, 'mt-3')}>{t('assets.people.noAssets')}</p> : (
                <ul className="mt-2 divide-y divide-black/[.05]" data-list="held">
                  {cur.held.map((a) => (
                    <li key={a.id} className="flex items-center gap-3 py-2.5">
                      {manage && <input type="checkbox" checked={sel.includes(a.id)} onChange={() => toggle(a.id)} aria-label={t('assets.people.select', { code: a.code })} className="h-4 w-4 accent-[rgb(var(--b-600))]" />}
                      <button type="button" onClick={() => onNavigate('assets-asset', { asset: a.id })} className="flex min-w-0 flex-1 items-center gap-3 text-left" data-held={a.code}>
                        <KindBadge kind={a.kind} size={30} />
                        <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold text-ink">{a.name}</span><span className="block truncate text-[11.5px] text-ink-4">{a.code}{a.serial ? ` · ${a.serial}` : ''} · {t('assets.dash.since', { date: fmtDay(a.since || a.inServiceDate) })}</span></span>
                        <StatusPill status={a.status} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card className="p-5">
              <CardTitle title={t('assets.people.seats', { count: cur.seats.length })} />
              {cur.seats.length === 0 ? <p className={cx(emptyCls, 'mt-3')}>{t('assets.people.noSeats')}</p> : (
                <ul className="mt-2 divide-y divide-black/[.05]" data-list="person-seats">
                  {cur.seats.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-2 py-2.5">
                      <button type="button" className="min-w-0 text-left" onClick={() => onNavigate('assets-subscription', { sub: s.id })}><b className="block truncate text-[13px] text-ink">{s.name}</b><span className="block truncate text-[11.5px] text-ink-4">{s.code} · {s.plan}</span></button>
                      {access.can('assets', 'subscriptions', 'assign') && <Btn variant="soft" icon={UserMinus} onClick={() => act.revokeSeat(s.id, cur.id)}>{t('assets.people.revoke')}</Btn>}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card className="p-5">
              <CardTitle title={t('assets.people.records')} subtitle={t('assets.people.recordsSub')} />
              {records.length === 0 ? <p className={cx(emptyCls, 'mt-3')}>{t('assets.asset.noHandovers')}</p> : (
                <ul className="mt-2 divide-y divide-black/[.05]" data-list="records">
                  {records.map((h) => (
                    <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[12.5px]" data-handover={h.number}>
                      <span className="min-w-0"><b>{h.number}</b> · {t(`assets.hotype.${h.type}`)} · {fmtDay(h.date)}<span className="block truncate text-ink-4">{h.assets.map((x) => all.find((a) => a.id === x)?.code || x).join(', ')}</span></span>
                      <span className="flex items-center gap-1.5">
                        {h.type !== 'return' && (h.confirmed ? <Pill tone="green">{t('assets.asset.confirmed')}</Pill> : h.user === ctx.me.id ? <Btn variant="dark" onClick={() => act.confirm(h.id)}>{t('assets.dash.confirm')}</Btn> : <Pill tone="amber">{t('assets.asset.unconfirmed')}</Pill>)}
                        <button type="button" className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-black/5" onClick={() => print(h)} aria-label={t('assets.asset.printNo', { number: h.number })}><Printer size={15} /></button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        ) : (
          <Card className="hidden p-5 lg:block"><Empty icon={Users} title={t('assets.people.pick')} text={t('assets.people.pickText')} /></Card>
        )}
      </Reveal>
      <HandoverModal open={modal === 'handover'} onClose={() => setModal(null)} user={cur?.id} />
      <HandoverModal open={modal === 'transfer'} onClose={() => (setModal(null), setSel([]))} assets={sel} />
      <ReturnModal open={modal === 'return'} onClose={() => (setModal(null), setSel([]))} assets={sel} />
      <Modal open={modal === 'all'} onClose={() => setModal(null)} width={460} title={t('assets.people.takeAllTitle', { name: cur?.u?.name || '' })} footer={<><Btn variant="ghost" onClick={() => setModal(null)}>{t('assets.cancel')}</Btn><Btn onClick={takeAll}>{t('assets.people.takeAll')}</Btn></>}>
        <p className="text-[13px] text-ink-3">{t('assets.people.takeAllText', { assets: cur?.held.length || 0, seats: cur?.seats.length || 0 })}</p>
      </Modal>
    </div>
  );
}
