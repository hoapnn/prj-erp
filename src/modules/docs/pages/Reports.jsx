// Documents analytics: library mix, expiring documents, reviews waiting, storage and stale documents.
import { CalendarX2, FileClock, FileText, HardDrive, Hourglass, ShieldCheck } from 'lucide-react';
import { useMemo } from 'react';
import { TODAY_ISO, fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { ColumnChart, ExportBtn, RankList } from '../../../ui/reportKit';
import { Card, CardTitle, PageHeader, Pill, Reveal } from '../../../ui/ui';
import '../messages.more';
import { docsReport } from '../report';
import { fmtSize, useDocs, useFolders } from '../store';

const monthLabel = (k) => `${k.slice(5)}/${k.slice(2, 4)}`;
const nameOf = (id) => personById(id)?.name || id || '—';

export default function Reports({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const docs = useDocs();
  const folders = useFolders();
  const r = useMemo(() => docsReport({ docs, folders, today: TODAY_ISO }), [docs, folders]);
  const canExport = access.can('docs', 'reports', 'export');
  const list = (groups, label = (g) => g.key, right = (g) => String(g.value)) => groups.map((g) => ({ key: String(g.key), label: label(g), value: g.value, right: right(g) }));
  const open = (id) => onNavigate('docs-doc', { doc: id });
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('docs.reports.eyebrow')} title={t('docs.reports.title')} subtitle={t('docs.reports.subtitle')} />
      <Reveal i={1} className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi icon={FileText} label={t('docs.reports.kLive')} value={r.live} unit={t('docs.reports.archivedN', { n: r.status.archived })} />
        <Kpi icon={CalendarX2} label={t('docs.reports.kExpiring')} value={r.expiring.length} unit={r.expired ? t('docs.reports.expiredN', { n: r.expired }) : t('docs.reports.within')} down={r.expired > 0} />
        <Kpi icon={Hourglass} label={t('docs.reports.kReviews')} value={r.waiting.length} unit={r.waiting.length ? t('docs.reports.oldest', { n: r.oldestWaiting }) : undefined} />
        <Kpi icon={ShieldCheck} label={t('docs.reports.kRate')} value={r.approvalRate === null ? '—' : `${r.approvalRate}%`} unit={t('docs.reports.decisions', { a: r.reviewOutcome.approved, r: r.reviewOutcome.rejected })} />
        <Kpi icon={HardDrive} label={t('docs.reports.kStorage')} value={fmtSize(r.bytes)} unit={r.versionsPerDoc === null ? undefined : t('docs.reports.versionsPer', { n: r.versionsPerDoc })} />
        <Kpi icon={FileClock} label={t('docs.reports.kStale')} value={r.stale.length} unit={t('docs.reports.staleHint')} />
      </Reveal>
      <Reveal i={2} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('docs.reports.byStatus')} />
          <div className="mt-3"><RankList items={['approved', 'in_review', 'draft', 'rejected', 'archived'].map((k) => ({ key: k, label: t(`docs.status.${k}`), value: r.status[k], right: String(r.status[k]) }))} empty={t('rk.noData')} /></div>
          <p className="mb-1 mt-5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('docs.reports.byCategory')}</p>
          <RankList items={list(r.byCategory, (g) => t(`docs.category.${g.key}`))} empty={t('rk.noData')} />
        </Card>
        <Card className="p-5">
          <CardTitle title={t('docs.reports.byFolder')} />
          <div className="mt-3"><RankList items={list(r.byFolder)} empty={t('rk.noData')} /></div>
          <p className="mb-1 mt-5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('docs.reports.byOwner')}</p>
          <RankList items={list(r.byOwner.slice(0, 5), (g) => nameOf(g.key))} empty={t('rk.noData')} />
          {r.unshared > 0 && <p className="mt-3 text-[12px] text-ink-3">{t('docs.reports.unshared', { n: r.unshared })}</p>}
        </Card>
      </Reveal>
      <Reveal i={3} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('docs.reports.expiring')} subtitle={t('docs.reports.expiringHint')} right={canExport && <ExportBtn filename="expiring-documents.csv" rows={r.expiring} columns={[{ label: t('docs.reports.number'), get: (x) => x.number }, { label: t('docs.reports.document'), get: (x) => x.name }, { label: t('docs.reports.owner'), get: (x) => nameOf(x.owner) }, { label: t('docs.reports.expires'), get: (x) => x.expires }]} />} />
          <div className="mt-2 space-y-1">
            {r.expiring.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('docs.reports.noExpiring')}</p>}
            {r.expiring.map((x) => (
              <button key={x.id} type="button" onClick={() => open(x.id)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white">
                <span className="min-w-0 flex-1 text-[12.5px]"><b className="block truncate text-ink">{x.name}</b><span className="block truncate text-ink-4">{x.number} · {nameOf(x.owner)} · {fmtDay(x.expires)}</span></span>
                <Pill tone={x.daysLeft < 0 ? 'red' : x.daysLeft <= 14 ? 'amber' : 'grey'}>{x.daysLeft < 0 ? t('docs.reports.expiredBy', { n: -x.daysLeft }) : t('docs.reports.inDays', { n: x.daysLeft })}</Pill>
              </button>
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('docs.reports.waiting')} subtitle={t('docs.reports.waitingHint')} />
          <div className="mt-2 space-y-1">
            {r.waiting.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('docs.reports.noWaiting')}</p>}
            {r.waiting.map((x) => (
              <button key={x.id} type="button" onClick={() => open(x.id)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white">
                <span className="min-w-0 flex-1 text-[12.5px]"><b className="block truncate text-ink">{x.name}</b><span className="block truncate text-ink-4">{t('docs.reports.requester')}: {nameOf(x.requester)} · {fmtDay(x.at)}</span></span>
                <Pill tone={x.age > 7 ? 'red' : 'amber'}>{t('docs.reports.waitDays', { n: x.age })}</Pill>
              </button>
            ))}
          </div>
        </Card>
      </Reveal>
      <Reveal i={4} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('docs.reports.storage')} subtitle={t('docs.reports.storageHint')} />
          <div className="mt-3"><RankList items={list(r.storageByCategory, (g) => t(`docs.category.${g.key}`), (g) => fmtSize(g.value))} empty={t('rk.noData')} /></div>
          <p className="mb-1 mt-5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('docs.reports.uploads')}</p>
          <ColumnChart labels={r.months.map(monthLabel)} values={r.uploadsByMonth} fmt={(v) => String(v)} height={150} />
        </Card>
        <Card className="p-5">
          <CardTitle title={t('docs.reports.stale')} subtitle={t('docs.reports.staleHint')} />
          <div className="mt-2 space-y-1">
            {r.stale.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('docs.reports.noStale')}</p>}
            {r.stale.slice(0, 8).map((x) => (
              <button key={x.id} type="button" onClick={() => open(x.id)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white">
                <span className="min-w-0 flex-1 text-[12.5px]"><b className="block truncate text-ink">{x.name}</b><span className="block truncate text-ink-4">{nameOf(x.owner)} · {t('docs.reports.updated')} {fmtDay(x.updatedAt)}</span></span>
                <Pill tone="grey">{t('docs.reports.daysAgo', { n: x.age })}</Pill>
              </button>
            ))}
          </div>
        </Card>
      </Reveal>
    </div>
  );
}
