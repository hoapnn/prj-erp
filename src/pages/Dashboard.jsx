import { ArrowRight, CalendarClock, ChevronRight, CircleAlert, DollarSign, Plus, SlidersHorizontal, Sparkles, SquareKanban, Target, UserPlus, UserRound } from 'lucide-react';
import { useState } from 'react';
import { RevenueChart, Gauge } from '../components/charts';
import Kpi from '../components/Kpi';
import { givenName, useCrm } from '../components/Modals';
import { Avatar, Btn, Card, CardTitle, PageHeader, Pill, Popover, Reveal, Segmented, Toggle, cx } from '../components/ui';
import { REVENUE_SERIES, SPARKS } from '../data/seed';
import { STAGE_META, repById, useMetrics, useStore, useUi } from '../store';
import { TODAY_ISO, dayDiff, fmtK, fmtShort, fmtTime } from '../lib/format';
import { demoNow } from '../lib/messaging';

const TONE = {
  orange: 'bg-[#fdeedd] text-[#d9822b]',
  green: 'bg-brand-50 text-brand-600',
  red: 'bg-[#fde9ea] text-[#dc4b55]',
};

function Insight({ icon: Icon, tone, children, cta, onClick }) {
  return (
    <div className="flex min-w-0 gap-3 rounded-[15px] bg-white p-3 pr-3.5 shadow-[0_1px_2px_rgba(16,24,20,.05),0_6px_16px_-10px_rgba(16,24,20,.18)]">
      <span className={cx('grid h-[26px] w-[26px] shrink-0 place-items-center rounded-lg', TONE[tone])}>
        <Icon size={13} strokeWidth={2.4} />
      </span>
      <div className="min-w-0">
        <p className="text-[12px] leading-[1.55] text-ink-3 [&_b]:font-bold [&_b]:text-ink">{children}</p>
        {cta && (
          <button onClick={onClick} className="mt-1 inline-flex items-center gap-1 text-[12px] font-bold text-brand-700 hover:gap-1.5 hover:text-brand-600">
            {cta} <ArrowRight size={12} strokeWidth={2.6} />
          </button>
        )}
      </div>
    </div>
  );
}

// time of day on the demo clock, in Vietnam time (the demo opens at 14:20 → "Good afternoon")
const greeting = () => {
  const h = new Date(demoNow() + 7 * 3600e3).getUTCHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const WIDGETS = [
  ['kpis', 'Key metrics'],
  ['insights', 'Insights'],
  ['revenue', 'Revenue vs target'],
  ['forecast', 'Quarter forecast'],
  ['closing', 'Closing soon'],
  ['agenda', 'Today’s agenda'],
];

export default function Dashboard({ onNavigate }) {
  const { state, dispatch } = useStore();
  const { openModal } = useUi();
  const { me, can, deny } = useCrm();
  const m = useMetrics();
  const [mode, setMode] = useState('Revenue');
  const [custom, setCustom] = useState(false);
  const w = state.settings.widgets;
  const setW = (k, v) => dispatch({ type: 'settings/set', patch: { widgets: { ...w, [k]: v } } });
  const tf = state.settings.timeFormat;

  const revenue = mode === 'Revenue';
  const series = revenue ? REVENUE_SERIES.revenue : REVENUE_SERIES.deals;
  const target = revenue ? REVENUE_SERIES.target : REVENUE_SERIES.dealsTarget;

  const agenda = [...m.overdue, ...m.today].sort((a, b) => (a.done === b.done ? (a.time || '00').localeCompare(b.time || '00') : a.done ? 1 : -1));
  const closing = m.open.filter((d) => dayDiff(d.close) >= 0 && dayDiff(d.close) <= 21).sort((a, b) => a.close.localeCompare(b.close));
  const stale = m.stale;
  const canTick = can('tasks', 'edit');
  let i = 1;

  return (
    <div className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow="Overview"
        title={`${greeting()}, ${givenName(me.name)}`}
        subtitle={`You have ${plural(m.dueNow, 'task')} due today and ${plural(m.closingSoon.length, 'deal')} closing this week.`}
        actions={
          <>
            <div className="relative">
              <Btn variant="ghost" icon={SlidersHorizontal} data-pop-trigger onClick={() => setCustom((v) => !v)}>
                Customize
              </Btn>
              <Popover open={custom} onClose={() => setCustom(false)} className="w-[240px]">
                <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-ink-4">Show on dashboard</p>
                {WIDGETS.map(([k, label]) => (
                  <div key={k} className="flex items-center justify-between rounded-xl px-2.5 py-2 text-[13px] font-semibold text-ink hover:bg-soft">
                    {label}
                    <Toggle checked={w[k]} onChange={(v) => setW(k, v)} label={label} />
                  </div>
                ))}
              </Popover>
            </div>
            {can('deals', 'create') && (
              <Btn icon={Plus} onClick={() => openModal('deal')}>
                New deal
              </Btn>
            )}
          </>
        }
      />

      {w.kpis && (
        <Reveal i={i++} className="grid grid-cols-2 gap-2.5 min-[480px]:gap-3.5 xl:grid-cols-4">
          <Kpi icon={DollarSign} label="Revenue won" value={fmtK(m.revenueWon)} unit="this quarter" delta="+18.6%" spark={SPARKS.revenue} />
          <Kpi icon={SquareKanban} label="Open pipeline" value={fmtK(m.openPipeline)} unit={`${m.open.length} deals`} delta="+9.1%" spark={SPARKS.pipeline} />
          <Kpi icon={Target} label="Win rate" value="32.4" unit="%" delta="+3.2 pts" spark={SPARKS.winrate} />
          <Kpi icon={UserPlus} label="New leads" value={m.newLeads} unit="this month" delta="+4" spark={SPARKS.leads} />
        </Reveal>
      )}

      {w.insights && (
        <Reveal i={i++} className="grid gap-2.5 rounded-[20px] bg-brand-50/80 p-2.5 ring-1 ring-brand-100/60 lg:grid-cols-[96px_repeat(4,minmax(0,1fr))]">
          <div className="flex items-center gap-2.5 px-2 py-1 lg:flex-col lg:justify-center lg:gap-2 lg:px-0">
            <span className="grid h-[29px] w-[29px] place-items-center rounded-[9px] bg-gradient-to-b from-brand-500 to-brand-700 text-white shadow-[0_6px_14px_-6px_rgb(var(--b-700)/.8)]">
              <Sparkles size={14} strokeWidth={2.4} />
            </span>
            <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-brand-700">Insights</span>
          </div>
          <Insight icon={SquareKanban} tone="orange" cta={can('deals') && 'Review'} onClick={() => onNavigate('deals')}>
            <b>{plural(m.closingSoon.length, 'deal')}</b> worth <b>{fmtK(m.closingSoonValue)}</b> close in the next 7 days.
          </Insight>
          <Insight icon={Target} tone="green" cta={can('reports') && 'Forecast'} onClick={() => onNavigate('reports')}>
            {m.gap > 0 ? (
              <>
                You’re at <b>{m.quotaPct}%</b> of quota. <b>{fmtK(m.gap, 1)}</b> to go with {m.weeksLeft} weeks left.
              </>
            ) : (
              <>
                You’re at <b>{m.quotaPct}%</b> of quota — target reached with {m.weeksLeft} weeks left.
              </>
            )}
          </Insight>
          {stale && (
            <Insight icon={UserRound} tone="red" cta={can('contacts') && 'Open'} onClick={() => onNavigate('contacts', { contact: stale.id })}>
              <b>{stale.name}</b> at {stale.company} hasn’t heard from you in <b>{stale.days} days</b>.
            </Insight>
          )}
          <Insight icon={CalendarClock} tone="red" cta={can('tasks') && 'Tasks'} onClick={() => onNavigate('tasks')}>
            <b>{m.overdue.length} overdue</b> follow-ups need attention today.
          </Insight>
        </Reveal>
      )}

      {(w.revenue || w.forecast) && (
        <Reveal i={i++} className={cx('grid gap-4', w.revenue && w.forecast && 'lg:grid-cols-[minmax(0,2.05fr)_minmax(0,1fr)]')}>
          {w.revenue && (
            <Card className="p-5">
              <CardTitle
                title="Revenue vs target"
                subtitle={revenue ? 'Monthly closed-won revenue against plan' : 'Deals closed each month against plan'}
                right={<Segmented size="sm" value={mode} onChange={setMode} options={['Revenue', 'Deals']} className="bg-transparent" />}
              />
              <div className="mt-4">
                <RevenueChart
                  months={REVENUE_SERIES.months}
                  values={series}
                  target={target}
                  actualCount={11}
                  ticks={revenue ? [50, 100, 150, 200] : [0, 4, 8, 12]}
                  fmt={revenue ? (v) => `$${Math.round(v)}K` : (v) => `${Math.round(v * 10) / 10}`}
                  height={262}
                />
              </div>
            </Card>
          )}
          {w.forecast && (
            <Card className="flex flex-col p-5">
              <CardTitle
                title="Quarter forecast"
                subtitle={`Against a ${fmtK(m.quota)} quota`}
                right={
                  can('reports') && (
                    <button onClick={() => onNavigate('reports')} className="flex items-center gap-0.5 text-[12px] font-bold text-brand-700 hover:text-brand-600">
                      Report <ChevronRight size={13} strokeWidth={2.6} />
                    </button>
                  )
                }
              />
              <div className="relative mx-auto mt-[22px] w-full max-w-[238px]">
                <Gauge wonPct={(m.revenueWon / m.quota) * 100} commitPct={(m.commit / m.quota) * 100} />
                <div className="absolute inset-x-0 top-[50%] text-center">
                  <div className="text-[33px] font-bold leading-none tracking-[-0.04em] text-ink">{m.quotaPct}%</div>
                  <div className="mt-1 text-[11.5px] font-medium text-ink-4">of quota closed</div>
                </div>
              </div>
              <div className="mt-1 space-y-[7px] text-[12.5px]">
                {[
                  ['Closed won', m.revenueWon, 'rgb(var(--b-700))'],
                  ['Commit', m.commit, 'var(--accent-2)'],
                  ['Best case', m.bestCase, 'var(--accent-3)'],
                ].map(([l, v, c]) => (
                  <div key={l} className="flex items-center justify-between">
                    <span className="flex items-center gap-2.5 font-medium text-ink-3">
                      <span className="h-[9px] w-[9px] rounded-full" style={{ background: c }} />
                      {l}
                    </span>
                    <span className="font-bold tabular-nums text-ink">{fmtK(v)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3.5 flex items-center gap-2 rounded-xl bg-[#fdf1de] px-3 py-2 text-[12px] font-semibold text-[#b9741a]">
                <CircleAlert size={14} strokeWidth={2.4} />
                {m.gap > 0 ? `${fmtK(m.gap, 1)} gap to quota` : 'Quota reached — nice work'}
              </div>
            </Card>
          )}
        </Reveal>
      )}

      {(w.closing || w.agenda) && (
        <Reveal i={i++} className={cx('grid gap-4', w.closing && w.agenda && 'lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]')}>
          {w.closing && (
            <Card className="p-5">
              <CardTitle
                title="Closing soon"
                subtitle="Open deals with a close date in the next 3 weeks"
                right={
                  can('deals') && (
                    <button onClick={() => onNavigate('deals')} className="flex items-center gap-0.5 text-[12px] font-bold text-brand-700">
                      Pipeline <ChevronRight size={13} strokeWidth={2.6} />
                    </button>
                  )
                }
              />
              <div className="mt-3 divide-y divide-black/[.05]">
                {closing.map((d) => {
                  const dd = dayDiff(d.close);
                  return (
                    <div key={d.id} className="flex items-center gap-3 py-2.5">
                      <Avatar name={d.company} size={32} className="rounded-xl" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-ink">{d.company}</p>
                        <p className="truncate text-[11.5px] text-ink-4">
                          {d.name} · {givenName(repById(d.owner).name)}
                        </p>
                      </div>
                      <Pill tone={d.stage === 'negotiation' ? 'green' : d.stage === 'proposal' ? 'blue' : 'grey'} className="hidden sm:inline-flex">
                        {STAGE_META[d.stage].label}
                      </Pill>
                      <span className={cx('w-[64px] text-right text-[11.5px] font-semibold', dd <= 3 ? 'text-[#d9822b]' : 'text-ink-3')}>{dd === 0 ? 'Today' : dd === 1 ? 'Tomorrow' : fmtShort(d.close)}</span>
                      <span className="w-[56px] text-right text-[13px] font-bold tabular-nums text-ink">{fmtK(d.value, 1)}</span>
                    </div>
                  );
                })}
                {closing.length === 0 && (
                  <p className="py-8 text-center text-[12.5px] text-ink-3">{m.open.length ? 'Nothing closing in the next three weeks.' : 'No open deals in your pipeline yet.'}</p>
                )}
              </div>
            </Card>
          )}
          {w.agenda && (
            <Card className="p-5">
              <CardTitle
                title="Today’s agenda"
                subtitle={`${m.todayOpen.length + m.overdue.length} open · ${m.today.filter((t) => t.done).length} done`}
                right={
                  can('tasks') && (
                    <button onClick={() => onNavigate('tasks')} className="flex items-center gap-0.5 text-[12px] font-bold text-brand-700">
                      All tasks <ChevronRight size={13} strokeWidth={2.6} />
                    </button>
                  )
                }
              />
              <div className="mt-3 space-y-1">
                {agenda.map((t) => {
                  const c = t.contact ? m.contactById[t.contact] : null;
                  const late = t.due < TODAY_ISO;
                  return (
                    <label key={t.id} title={canTick ? undefined : deny('tasks', 'edit')} className={cx('flex items-center gap-3 rounded-xl px-1.5 py-2 hover:bg-white', canTick ? 'cursor-pointer' : 'cursor-not-allowed')}>
                      <input type="checkbox" checked={t.done} disabled={!canTick} onChange={() => canTick && dispatch({ type: 'task/toggle', id: t.id })} className="task-check disabled:cursor-not-allowed disabled:opacity-60" />
                      <div className="min-w-0 flex-1">
                        <p className={cx('truncate text-[13px] font-semibold', t.done ? 'text-ink-4 line-through' : 'text-ink')}>{t.title}</p>
                        <p className="truncate text-[11.5px] text-ink-4">{c ? `${c.name} · ${c.company}` : 'Internal'}</p>
                      </div>
                      <span className={cx('text-[11.5px] font-semibold', late ? 'text-[#d24545]' : 'text-ink-3')}>{late ? 'Overdue' : t.time ? fmtTime(t.time, tf) : 'Any time'}</span>
                    </label>
                  );
                })}
                {agenda.length === 0 && <p className="py-8 text-center text-[12.5px] text-ink-3">Nothing due today.</p>}
              </div>
            </Card>
          )}
        </Reveal>
      )}
    </div>
  );
}
