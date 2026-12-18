// Documents overview: KPIs, reviews waiting for me, what ends soon, my documents in progress, recent and by category.
import { CalendarClock, Check, FileCheck2, FileText, HardDrive, UploadCloud, X } from 'lucide-react';
import { useMemo } from 'react';
import { dayDiff, fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useApprovals, useStore as usePlatform } from '../../../platform/store';
import { MeterRow } from '../../../ui/charts';
import Kpi from '../../../ui/Kpi';
import { Avatar, Btn, Card, CardTitle, PageHeader, Reveal, cx } from '../../../ui/ui';
import { FileBadge, StatusPill } from '../components/parts';
import { QUOTA } from '../data/seed';
import { CATEGORIES, current, fmtSize, isExpiring, useDocs } from '../store';

const emptyCls = 'rounded-xl bg-white/70 p-4 text-center text-[12.5px] text-ink-4';

export default function Dashboard({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const { state } = usePlatform();
  const approvals = useApprovals();
  const docs = useDocs();
  const me = access.me.id;
  const waiting = approvals.waiting.filter((a) => a.module === 'docs');
  const m = useMemo(() => {
    const live = docs.filter((d) => d.status !== 'archived');
    const used = docs.reduce((s, d) => s + d.versions.reduce((n, v) => n + (Number(v.size) || 0), 0), 0);
    return {
      live,
      expiring: live.filter(isExpiring).sort((a, b) => a.expires.localeCompare(b.expires)),
      mine: live.filter((d) => d.owner === me && d.status !== 'approved').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6),
      recent: [...live].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.number.localeCompare(a.number)).slice(0, 6),
      cats: CATEGORIES.map((c) => [c, live.filter((d) => d.category === c).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]),
      used,
    };
  }, [docs, me]);
  const quota = QUOTA[state.tenant.id] || 5 * 1024 ** 3;
  const maxCat = Math.max(1, ...m.cats.map(([, n]) => n));
  const docOf = (a) => docs.find((d) => d.id === a.payload?.docId);
  const ends = (d) => {
    const n = dayDiff(d.expires);
    return n < 0 ? t('docs.dash.ago', { count: -n }) : t('docs.dash.inDays', { count: n });
  };
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('docs.name')}
        title={t('docs.dash.title')}
        subtitle={t('docs.dash.subtitle', { count: m.live.length, waiting: waiting.length })}
        actions={
          <>
            <Btn variant="soft" icon={FileText} onClick={() => onNavigate('docs-library')}>{t('docs.dash.library')}</Btn>
            {access.can('docs', 'documents', 'create') && <Btn icon={UploadCloud} onClick={() => onNavigate('docs-library', { upload: Date.now() })}>{t('docs.newDoc')}</Btn>}
          </>
        }
      />
      <Reveal className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={FileText} label={t('docs.dash.total')} value={m.live.length} />
        <Kpi icon={FileCheck2} label={t('docs.dash.waiting')} value={waiting.length} down={waiting.length > 0} />
        <Kpi icon={CalendarClock} label={t('docs.dash.expiring')} value={m.expiring.length} down={m.expiring.length > 0} />
        <Kpi icon={HardDrive} label={t('docs.dash.storage')} value={fmtSize(m.used)} unit={t('docs.dash.storageOf', { total: fmtSize(quota) })} />
      </Reveal>
      <Reveal i={1} className="mt-5 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('docs.dash.reviews')} subtitle={t('docs.dash.reviewsSub')} right={<Btn variant="soft" onClick={() => onNavigate('docs-reviews')}>{t('docs.nav.reviews')}</Btn>} />
          {waiting.length === 0 ? (
            <p className={emptyCls}>{t('docs.dash.nothing')}</p>
          ) : (
            <ul className="divide-y divide-black/[.05]" data-card="waiting">
              {waiting.map((a) => {
                const d = docOf(a);
                return (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5" data-approval={a.id}>
                    <button type="button" onClick={() => d && onNavigate('docs-doc', { doc: d.id })} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                      <Avatar name={personById(a.requester)?.name || a.requester} size={28} />
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-semibold text-ink">{a.title}</span>
                        <span className="block truncate text-[11.5px] text-ink-4">{a.detail}</span>
                      </span>
                    </button>
                    <span className="flex gap-1.5">
                      <Btn variant="soft" icon={X} onClick={() => approvals.decide(a.id, 'rejected', '')}>{t('docs.reject')}</Btn>
                      <Btn variant="dark" icon={Check} onClick={() => approvals.decide(a.id, 'approved', '')}>{t('docs.approve')}</Btn>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card className="p-5">
          <CardTitle title={t('docs.dash.expiringTitle')} subtitle={t('docs.dash.expiringSub')} />
          {m.expiring.length === 0 ? (
            <p className={emptyCls}>{t('docs.dash.noExpiring')}</p>
          ) : (
            <ul className="divide-y divide-black/[.05]" data-card="expiring">
              {m.expiring.map((d) => (
                <li key={d.id}>
                  <button type="button" onClick={() => onNavigate('docs-doc', { doc: d.id })} className="flex w-full items-center gap-3 py-2.5 text-left">
                    <FileBadge file={current(d).file} size={30} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-ink">{d.name}</span>
                      <span className="block truncate text-[11.5px] text-ink-4">{d.number} · {personById(d.owner)?.name} · {fmtDay(d.expires)}</span>
                    </span>
                    <span className={cx('shrink-0 text-[12px] font-semibold', dayDiff(d.expires) < 0 ? 'text-[#d64545]' : 'text-[#b97c0c]')}>{ends(d)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </Reveal>
      <Reveal i={2} className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_1fr_0.9fr]">
        <Card className="p-5">
          <CardTitle title={t('docs.dash.recent')} subtitle={t('docs.dash.recentSub')} />
          <ul className="divide-y divide-black/[.05]" data-card="recent">
            {m.recent.map((d) => (
              <li key={d.id}>
                <button type="button" onClick={() => onNavigate('docs-doc', { doc: d.id })} className="flex w-full items-center gap-3 py-2.5 text-left">
                  <FileBadge file={current(d).file} size={30} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-ink">{d.name}</span>
                    <span className="block truncate text-[11.5px] text-ink-4">{d.number} · v{d.version} · {fmtDay(d.updatedAt)}</span>
                  </span>
                  <StatusPill status={d.status} />
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('docs.dash.mine')} subtitle={t('docs.dash.mineSub')} />
          {m.mine.length === 0 ? (
            <p className={emptyCls}>{t('docs.dash.noMine')}</p>
          ) : (
            <ul className="divide-y divide-black/[.05]" data-card="mine">
              {m.mine.map((d) => (
                <li key={d.id}>
                  <button type="button" onClick={() => onNavigate('docs-doc', { doc: d.id })} className="flex w-full items-center justify-between gap-3 py-2.5 text-left">
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-ink">{d.name}</span>
                      <span className="block truncate text-[11.5px] text-ink-4">{d.number} · v{d.version}</span>
                    </span>
                    <StatusPill status={d.status} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-5">
          <CardTitle title={t('docs.dash.byCategory')} subtitle={t('docs.dash.byCategorySub')} />
          <div className="mt-2 space-y-3" data-card="categories">
            {m.cats.map(([c, n]) => <MeterRow key={c} label={t(`docs.category.${c}`)} value={n} max={maxCat} right={n} />)}
          </div>
        </Card>
      </Reveal>
    </div>
  );
}
