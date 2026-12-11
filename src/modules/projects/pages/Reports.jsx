// Projects analytics: portfolio health and money, schedule, team utilisation, estimate accuracy, throughput, milestones.
import { AlarmClock, FolderKanban, Gauge, Hourglass, ListChecks, PiggyBank, Timer } from 'lucide-react';
import { useMemo } from 'react';
import { TODAY_ISO, fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useMasterData } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { ColumnChart, ExportBtn, RankList } from '../../../ui/reportKit';
import { Card, CardTitle, PageHeader, Pill, Reveal } from '../../../ui/ui';
import { HealthPill } from '../components/parts';
import '../messages.more';
import { projectsReport } from '../report';
import { useProj, useProjectStats } from '../store';

const monthLabel = (k) => `${k.slice(5)}/${k.slice(2, 4)}`;
const nameOf = (id) => personById(id)?.name || id || '—';

export default function Reports({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const projects = useProjectStats();
  const tasks = useProj((s) => s.tasks);
  const milestones = useProj((s) => s.milestones);
  const time = useProj((s) => s.time);
  const r = useMemo(() => projectsReport({ projects, tasks, milestones, time, today: TODAY_ISO }), [projects, tasks, milestones, time]);
  const canExport = access.can('projects', 'reports', 'export');
  const seeBudget = access.can('projects', 'budget');
  const money = (v) => fmtMoney(v, md.business.currency);
  const pct = (v) => `${Math.round(v * 100)}%`;
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('projects.reports.eyebrow')} title={t('projects.reports.title')} subtitle={t('projects.reports.subtitle')} />
      <Reveal i={1} className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi icon={FolderKanban} label={t('projects.reports.kActive')} value={r.active} unit={t('projects.reports.ofTotal', { n: r.total })} />
        <Kpi icon={Hourglass} label={t('projects.reports.kBehind')} value={r.behind} down={r.behind > 0} />
        <Kpi icon={AlarmClock} label={t('projects.reports.kOverdue')} value={r.overdue} down={r.overdue > 0} />
        <Kpi icon={Timer} label={t('projects.reports.kHours')} value={Math.round(r.recentHours)} />
        <Kpi icon={Gauge} label={t('projects.reports.kUtil')} value={r.avgUtilization === null ? '—' : `${r.avgUtilization}%`} />
        {seeBudget ? <Kpi icon={PiggyBank} label={t('projects.reports.kBudget')} value={`${r.budgetUsed}%`} unit={t('projects.reports.usedOf', { cost: money(r.cost), budget: money(r.budget) })} down={r.budgetUsed > 100} /> : <Kpi icon={ListChecks} label={t('projects.nav.tasks')} value={r.tasksByStatus.done} unit={`/ ${Object.values(r.tasksByStatus).reduce((s, x) => s + x, 0)}`} />}
      </Reveal>
      <Reveal i={2} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('projects.reports.schedule')} subtitle={t('projects.reports.scheduleHint')} right={canExport && <ExportBtn filename="project-schedule.csv" rows={r.schedule} columns={[{ label: t('projects.reports.project'), get: (x) => `${x.number} ${x.name}` }, { label: t('projects.reports.progress'), get: (x) => Math.round(x.progress * 100) }, { label: t('projects.reports.plan'), get: (x) => Math.round(x.plan * 100) }]} />} />
          <div className="mt-3 space-y-3">
            {r.schedule.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('rk.noData')}</p>}
            {r.schedule.map((x) => (
              <button key={x.id} type="button" onClick={() => onNavigate('projects-project', { project: x.id })} className="block w-full text-left">
                <span className="flex items-center justify-between gap-3 text-[12.5px]">
                  <b className="min-w-0 truncate text-ink">{x.name}</b>
                  <Pill tone={x.variance < -0.15 ? 'red' : x.variance < -0.05 ? 'amber' : 'green'}>{x.variance < -0.05 ? t('projects.reports.behindBy', { n: Math.round(-x.variance * 100) }) : x.variance > 0.05 ? t('projects.reports.ahead', { n: Math.round(x.variance * 100) }) : t('projects.reports.onPlan')}</Pill>
                </span>
                <span className="relative mt-1.5 block h-2 rounded-full bg-black/[.05]" aria-hidden="true">
                  <span className="absolute inset-y-0 left-0 rounded-full bg-brand-500" style={{ width: `${Math.max(1, x.progress * 100)}%` }} />
                  <span className="absolute -top-0.5 h-3 w-0.5 rounded bg-ink" style={{ left: `${x.plan * 100}%` }} />
                </span>
                <span className="mt-1 block text-[11.5px] text-ink-4">{t('projects.reports.progress')} {pct(x.progress)} · {t('projects.reports.plan')} {pct(x.plan)}</span>
              </button>
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('projects.reports.health')} subtitle={t('projects.reports.healthHint')} />
          <div className="mt-3 flex flex-wrap gap-2">
            {['ok', 'risk', 'off', 'closed'].map((k) => <span key={k} className="inline-flex items-center gap-1.5"><HealthPill health={k} /><b className="text-[12.5px] tabular-nums text-ink">{r.health[k]}</b></span>)}
          </div>
          <p className="mb-1 mt-5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('projects.reports.milestones')} · {t('projects.reports.milestonesHint')}</p>
          <div className="space-y-1">
            {r.lateMilestones.length + r.nextMilestones.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('projects.reports.noMilestones')}</p>}
            {[...r.lateMilestones.map((m) => ({ m, late: true })), ...r.nextMilestones.map((m) => ({ m, late: false }))].map(({ m, late }) => (
              <div key={m.id} className="flex items-center gap-3 rounded-xl px-2 py-1.5">
                <span className="min-w-0 flex-1 text-[12.5px]"><b className="block truncate text-ink">{m.name}</b><span className="block truncate text-ink-4">{m.project} · {fmtDay(m.due)}</span></span>
                <Pill tone={late ? 'red' : 'grey'}>{late ? t('projects.reports.lateBy', { n: m.daysLate }) : t('projects.reports.inDays', { n: m.inDays })}</Pill>
              </div>
            ))}
          </div>
        </Card>
      </Reveal>
      <Reveal i={3} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('projects.reports.utilization')} subtitle={t('projects.reports.utilizationHint')} right={canExport && <ExportBtn filename="utilisation.csv" rows={r.utilization} columns={[{ label: t('projects.reports.person'), get: (u) => nameOf(u.user) }, { label: t('projects.reports.hours'), get: (u) => u.hours }, { label: t('projects.reports.rate'), get: (u) => u.rate }]} />} />
          <div className="mt-3"><RankList items={r.utilization.map((u) => ({ key: u.user, label: nameOf(u.user), value: u.rate, right: `${t('projects.reports.hoursN', { n: u.hours })} · ${u.rate}%` }))} empty={t('rk.noData')} /></div>
          <p className="mb-1 mt-5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('projects.reports.hoursByProject')}</p>
          <RankList items={r.hoursByProject.map((g) => ({ key: String(g.key), label: g.key, value: g.value, right: t('projects.reports.hoursN', { n: g.value }) }))} empty={t('rk.noData')} />
        </Card>
        <Card className="p-5">
          <CardTitle title={t('projects.reports.hoursByMonth')} />
          <div className="mt-3"><ColumnChart labels={r.months.map(monthLabel)} values={r.hoursByMonth} fmt={(v) => t('projects.reports.hoursN', { n: v })} /></div>
          <p className="mb-1 mt-5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('projects.reports.throughput')} · {t('projects.reports.throughputHint')}</p>
          <ColumnChart labels={r.weekStarts.map((w) => w.slice(5))} values={r.doneByWeek} fmt={(v) => String(v)} height={150} color="#6b8fd6" />
        </Card>
      </Reveal>
      <Reveal i={4} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('projects.reports.estimate')} subtitle={t('projects.reports.estimateHint')} />
          {r.estimate.ratio === null ? (
            <p className="mt-3 rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('projects.reports.noEstimate')}</p>
          ) : (
            <div className="mt-3 flex items-center gap-3">
              <b className="text-[26px] tabular-nums text-ink">{r.estimate.ratio}%</b>
              <span className="text-[12.5px] text-ink-3">{t('projects.reports.estimateText', { actual: Math.round(r.estimate.actual), estimated: Math.round(r.estimate.estimated), n: r.estimate.tasks })}</span>
              <Pill tone={r.estimate.ratio > 110 ? 'red' : r.estimate.ratio < 90 ? 'amber' : 'green'}>{r.estimate.ratio > 100 ? t('projects.reports.over') : t('projects.reports.under')}</Pill>
            </div>
          )}
          <p className="mb-1 mt-5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('projects.reports.overdueBy')}</p>
          <RankList items={r.overdueByUser.map((g) => ({ key: String(g.key), label: nameOf(g.key), value: g.value, right: String(g.value) }))} empty={t('rk.noData')} />
        </Card>
        {seeBudget && (
          <Card className="p-5">
            <CardTitle title={t('projects.reports.kBudget')} right={canExport && <ExportBtn filename="project-budgets.csv" rows={projects} columns={[{ label: t('projects.reports.project'), get: (p) => `${p.number} ${p.name}` }, { label: t('projects.reports.budget'), get: (p) => p.budget || 0 }, { label: t('projects.reports.cost'), get: (p) => p.stats.cost }, { label: t('projects.reports.revenue'), get: (p) => p.stats.revenue }]} />} />
            <div className="mt-3"><RankList items={projects.filter((p) => p.budget > 0 && p.status !== 'cancelled').map((p) => ({ key: p.id, label: p.name, value: p.stats.cost, right: `${money(p.stats.cost)} / ${money(p.budget)}` }))} empty={t('rk.noData')} /></div>
            {r.margin !== 0 && <p className="mt-3 text-[12.5px] text-ink-3">{t('projects.reports.kMargin')}: <b className="text-ink">{money(r.margin)}</b> · {t('projects.reports.marginHint')}</p>}
          </Card>
        )}
      </Reveal>
    </div>
  );
}
