// Projects overview: my tasks, project health, upcoming milestones, timesheets to approve, won deals to start.
import { CalendarClock, Check, Clock3, Flag, FolderKanban, ListChecks, Rocket, Wallet, X } from 'lucide-react';
import { useMemo } from 'react';
import { TODAY_ISO, addDays, dayDiff, fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useApprovals, useMasterData } from '../../../platform/store';
import { MeterRow } from '../../../ui/charts';
import Kpi from '../../../ui/Kpi';
import { Avatar, Btn, Card, CardTitle, PageHeader, Reveal, cx } from '../../../ui/ui';
import { Bar, HealthPill, pct } from '../components/parts';
import { THIS_WEEK, TASK_STATUS, isOverdue, useProj, useProjectStats, weekOf } from '../store';

export default function Dashboard({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const approvals = useApprovals();
  const projects = useProjectStats();
  const tasks = useProj((s) => s.tasks);
  const milestones = useProj((s) => s.milestones);
  const time = useProj((s) => s.time);
  const sheets = useProj((s) => s.sheets);
  const deals = useProj((s) => s.links.deals);
  const linksAt = useProj((s) => s.links.at);
  const all = useProj((s) => s.projects);
  const me = access.me.id;
  const money = (n) => fmtMoney(n, md.business.currency);
  const seeBudget = access.can('projects', 'budget');
  const m = useMemo(() => {
    const ids = new Set(projects.map((p) => p.id));
    const byId = Object.fromEntries(projects.map((p) => [p.id, p]));
    const active = projects.filter((p) => p.status === 'active');
    const open = tasks.filter((x) => ids.has(x.project) && x.status !== 'done');
    const week = time.filter((e) => ids.has(e.project) && weekOf(e.date) === THIS_WEEK);
    const people = {};
    for (const e of week) people[e.user] = (people[e.user] || 0) + Number(e.hours);
    const budget = active.reduce((s, p) => s + (p.budget || 0), 0);
    const cost = active.reduce((s, p) => s + p.stats.cost, 0);
    return {
      byId,
      active,
      overdue: open.filter(isOverdue).length,
      mine: open.filter((x) => x.assignee === me).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999')).slice(0, 7),
      weekHours: week.reduce((s, e) => s + Number(e.hours), 0),
      used: budget ? cost / budget : 0,
      milestones: milestones.filter((x) => ids.has(x.project) && !x.done && byId[x.project]?.status === 'active' && x.due <= addDays(TODAY_ISO, 21)).sort((a, b) => a.due.localeCompare(b.due)),
      people: Object.entries(people).sort((a, b) => b[1] - a[1]),
      won: deals.filter((d) => d.stage === 'won' && !all.some((p) => p.deal === d.id)),
    };
  }, [projects, tasks, milestones, time, deals, all, me]);
  const waiting = approvals.waiting.filter((a) => a.module === 'projects');
  const maxH = Math.max(1, ...m.people.map(([, v]) => v));
  const sheetOf = (a) => sheets.find((s) => s.id === a.payload?.sheetId);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('projects.name')}
        title={t('projects.dash.title')}
        subtitle={t('projects.dash.subtitle', { active: m.active.length, overdue: m.overdue })}
        actions={
          <>
            {access.can('projects', 'timesheets', 'create') && <Btn variant="soft" icon={Clock3} onClick={() => onNavigate('projects-time', { log: Date.now() })}>{t('projects.logTime')}</Btn>}
            {access.can('projects', 'projects', 'create') && <Btn icon={FolderKanban} onClick={() => onNavigate('projects-list', { create: Date.now() })}>{t('projects.newProject')}</Btn>}
          </>
        }
      />
      <Reveal className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={FolderKanban} label={t('projects.dash.active')} value={m.active.length} />
        <Kpi icon={ListChecks} label={t('projects.dash.overdue')} value={m.overdue} down={m.overdue > 0} />
        <Kpi icon={Clock3} label={t('projects.dash.week')} value={t('projects.hours', { n: m.weekHours })} />
        {seeBudget ? <Kpi icon={Wallet} label={t('projects.dash.budget')} value={pct(m.used)} /> : <Kpi icon={Flag} label={t('projects.dash.milestones')} value={m.milestones.length} />}
      </Reveal>
      <Reveal i={1} className="mt-5 grid gap-4 lg:grid-cols-[1fr_1.15fr]">
        <Card className="p-5">
          <CardTitle title={t('projects.dash.myTasks')} subtitle={t('projects.dash.myTasksSub')} right={<Btn variant="soft" onClick={() => onNavigate('projects-tasks')}>{t('projects.dash.allTasks')}</Btn>} />
          {m.mine.length === 0 ? (
            <p className="rounded-xl bg-soft p-4 text-center text-[12.5px] text-ink-4">{t('projects.dash.noTasks')}</p>
          ) : (
            <ul className="mt-1 divide-y divide-black/[.05]" data-card="my-tasks">
              {m.mine.map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => onNavigate('projects-project', { project: x.project, task: x.id, tab: 'tasks' })} className="flex w-full items-center justify-between gap-3 py-2.5 text-left">
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-ink">{x.key} · {x.title}</span>
                      <span className="text-[11.5px] text-ink-4">{m.byId[x.project]?.name} · {t(TASK_STATUS[x.status][0])}</span>
                    </span>
                    {x.due && <span className={cx('shrink-0 text-[12px] font-semibold', isOverdue(x) ? 'text-[#d64545]' : 'text-ink-3')}>{isOverdue(x) ? t('projects.task.overdue', { n: -dayDiff(x.due) }) : fmtDay(x.due)}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-5">
          <CardTitle title={t('projects.dash.health')} subtitle={t('projects.dash.healthSub')} right={<Btn variant="soft" onClick={() => onNavigate('projects-list')}>{t('projects.nav.list')}</Btn>} />
          {m.active.length === 0 ? (
            <p className="rounded-xl bg-soft p-4 text-center text-[12.5px] text-ink-4">{t('projects.dash.noProjects')}</p>
          ) : (
            <ul className="mt-1 divide-y divide-black/[.05]" data-card="health">
              {m.active.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => onNavigate('projects-project', { project: p.id })} className="grid w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5 py-2.5 text-left">
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-ink">{p.code} · {p.name}</span>
                      <span className="text-[11.5px] text-ink-4">{p.clientName || t('projects.list.internal')} · {t('projects.list.tasks', { done: p.stats.done, total: p.stats.tasks })}{p.stats.overdue ? ` · ${t('projects.list.overdue', { n: p.stats.overdue })}` : ''}</span>
                    </span>
                    <HealthPill health={p.stats.health} />
                    <span className="flex items-center gap-2">
                      <Bar value={p.stats.progress} label={t('projects.project.progress')} />
                      <span className="w-9 shrink-0 text-right text-[11px] font-bold tabular-nums text-ink-3">{pct(p.stats.progress)}</span>
                    </span>
                    <span className="text-right text-[11.5px] tabular-nums text-ink-4">{seeBudget && p.budget ? `${money(p.stats.cost)} / ${money(p.budget)}` : p.end ? fmtDay(p.end) : ''}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </Reveal>
      <Reveal i={2} className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('projects.dash.approve')} subtitle={t('projects.dash.approveSub')} />
          {waiting.length === 0 ? (
            <p className="rounded-xl bg-soft p-4 text-center text-[12.5px] text-ink-4">{t('projects.dash.nothing')}</p>
          ) : (
            <ul className="divide-y divide-black/[.05]">
              {waiting.map((a) => {
                const sh = sheetOf(a);
                return (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5" data-approval={a.id}>
                    <button type="button" onClick={() => onNavigate('projects-time', { sheet: sh?.id })} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                      <Avatar name={personById(a.requester)?.name || a.requester} size={28} />
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-semibold text-ink">{a.title}</span>
                        <span className="text-[11.5px] text-ink-4">{a.detail}</span>
                      </span>
                    </button>
                    <span className="flex gap-1.5">
                      <Btn variant="soft" icon={X} onClick={() => approvals.decide(a.id, 'rejected', '')}>{t('projects.reject')}</Btn>
                      <Btn icon={Check} onClick={() => approvals.decide(a.id, 'approved', '')}>{t('projects.approve')}</Btn>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card className="p-5">
          <CardTitle title={t('projects.dash.milestones')} subtitle={t('projects.dash.milestonesSub')} />
          {m.milestones.length === 0 ? (
            <p className="rounded-xl bg-soft p-4 text-center text-[12.5px] text-ink-4">{t('projects.dash.noMilestones')}</p>
          ) : (
            <ul className="divide-y divide-black/[.05]">
              {m.milestones.map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => onNavigate('projects-project', { project: x.project, tab: 'milestones' })} className="flex w-full items-center justify-between gap-3 py-2.5 text-left">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Flag size={15} className="shrink-0 text-ink-3" />
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-semibold text-ink">{x.name}</span>
                        <span className="text-[11.5px] text-ink-4">{m.byId[x.project]?.code} · {m.byId[x.project]?.name}</span>
                      </span>
                    </span>
                    <span className={cx('shrink-0 text-[12px] font-semibold', dayDiff(x.due) < 0 ? 'text-[#d64545]' : 'text-ink-3')}>{dayDiff(x.due) < 0 ? t('projects.milestone.late', { n: -dayDiff(x.due) }) : fmtDay(x.due)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </Reveal>
      <Reveal i={3} className="mt-4 grid gap-4 lg:grid-cols-2">
        {access.can('projects', 'projects', 'create') && (
          <Card className="p-5">
            <CardTitle title={t('projects.dash.won')} subtitle={t('projects.dash.wonSub')} />
            {!linksAt && !deals.length ? (
              <p className="rounded-xl bg-soft p-4 text-center text-[12.5px] text-ink-4">{t('projects.dash.noCrm')}</p>
            ) : m.won.length === 0 ? (
              <p className="rounded-xl bg-soft p-4 text-center text-[12.5px] text-ink-4">{t('projects.dash.noWon')}</p>
            ) : (
              <ul className="divide-y divide-black/[.05]" data-card="won">
                {m.won.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-ink">{d.company} · {d.name}</p>
                      <p className="text-[11.5px] text-ink-4">{personById(d.owner)?.name || d.owner}{d.close ? ` · ${fmtDay(d.close)}` : ''}</p>
                    </div>
                    <Btn variant="soft" icon={Rocket} onClick={() => onNavigate('projects-list', { fromDeal: d.id })}>{t('projects.dash.start')}</Btn>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
        <Card className="p-5">
          <CardTitle title={t('projects.dash.people')} subtitle={t('projects.dash.peopleSub')} right={<CalendarClock size={16} className="text-ink-4" />} />
          {m.people.length === 0 ? (
            <p className="rounded-xl bg-soft p-4 text-center text-[12.5px] text-ink-4">{t('projects.dash.noHours')}</p>
          ) : (
            <div className="mt-3 space-y-3">
              {m.people.map(([id, h]) => <MeterRow key={id} label={personById(id)?.name || id} value={h} max={Math.max(maxH, 40)} right={t('projects.hours', { n: h })} />)}
            </div>
          )}
        </Card>
      </Reveal>
    </div>
  );
}
