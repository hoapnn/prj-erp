import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useCrm } from '../components/Modals';
import { Btn, Card, PageHeader, Reveal, cx, useSize } from '../../../ui/ui';
import { useMetrics, useStore, useUi } from '../store';
import { TODAY_ISO, addDays, dayName, fmtShort, fmtTime, parseISO } from '../../../platform/format';
import { demoNow } from '../lib/messaging';
import { TYPE_META } from './Tasks';

const START = 8;
const END = 19;
const HOUR = 54;

const toMin = (t) => {
  const [h, m] = String(t || '0:0').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};
// "now" line follows the demo clock (starts 14:20 and ticks), like the timestamps in the Inbox
const nowMinutes = () => {
  const d = new Date(demoNow());
  return d.getHours() * 60 + d.getMinutes();
};
function useNowMinutes() {
  const [now, setNow] = useState(nowMinutes);
  useEffect(() => {
    const id = setInterval(() => setNow(nowMinutes()), 30e3);
    return () => clearInterval(id);
  }, []);
  return now;
}

// Overlap layout: events that (transitively) overlap form a cluster sharing the column's width; each event takes
// the first free lane, so a lane freed by an earlier event is reused instead of squeezing everything narrower.
function layoutDay(list) {
  const sorted = [...list].sort((a, b) => a.s - b.s || b.e - a.e);
  const out = [];
  let cluster = [];
  let clusterEnd = -1;
  const flush = () => {
    const lanes = Math.max(0, ...cluster.map((ev) => ev.col)) + 1;
    cluster.forEach((ev) => out.push({ ...ev, cols: lanes }));
    cluster = [];
  };
  sorted.forEach((ev) => {
    if (cluster.length && ev.s >= clusterEnd) flush();
    const busy = new Set(cluster.filter((o) => o.s < ev.e && ev.s < o.e).map((o) => o.col));
    let col = 0;
    while (busy.has(col)) col++;
    cluster.push({ ...ev, col });
    clusterEnd = Math.max(clusterEnd, ev.e);
  });
  if (cluster.length) flush();
  return out;
}
const KIND = {
  meeting: 'bg-[#f3ecfd] text-[#6d3fbf] border-[#8b5cd6]',
  call: 'bg-brand-50 text-brand-800 border-brand-500',
  email: 'bg-[#eceffd] text-[#3d51b8] border-[#5468d4]',
  todo: 'bg-[#f1f3f2] text-ink-2 border-[#9aa09d]',
  internal: 'bg-[#fdf3e4] text-[#94600e] border-[#e3a13b]',
};

export default function Calendar() {
  const { state } = useStore();
  const { openModal } = useUi();
  const { can } = useCrm();
  const m = useMetrics();
  const tf = state.settings.timeFormat;
  const nowMin = useNowMinutes();
  const [offset, setOffset] = useState(0);
  const [ref, { w }] = useSize();
  const narrow = w > 0 && w < 760;
  const [day, setDay] = useState(TODAY_ISO);

  const weekStart = useMemo(() => {
    const d = parseISO(TODAY_ISO).getDay(); // 1 = Mon
    const back = state.settings.weekStart === 'sun' ? d : (d + 6) % 7;
    return addDays(TODAY_ISO, -back + offset * 7);
  }, [offset, state.settings.weekStart]);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const items = useMemo(() => {
    const fromTasks = state.tasks
      .filter((t) => t.time)
      .map((t) => {
        const c = t.contact ? m.contactById[t.contact] : null;
        const len = t.type === 'meeting' ? 60 : 30;
        const s = toMin(t.time);
        return { id: t.id, title: t.title, day: t.due, s, e: s + len, kind: KIND[t.type] ? t.type : 'todo', sub: c ? c.company : (TYPE_META[t.type] || TYPE_META.todo).one, done: t.done };
      });
    const fromEvents = state.events.map((e) => ({ id: e.id, title: e.title, day: e.day, s: toMin(e.start), e: toMin(e.end), kind: e.kind === 'meeting' ? 'meeting' : 'internal', sub: e.kind === 'internal' ? 'Internal' : 'Meeting' }));
    return [...fromTasks, ...fromEvents];
  }, [state.tasks, state.events, m.contactById]);

  const weekItems = items.filter((x) => days.includes(x.day));
  const meetings = weekItems.filter((x) => x.kind === 'meeting' || x.kind === 'call').length;
  const hours = Array.from({ length: END - START }, (_, i) => START + i);
  const shownDays = narrow ? [days.includes(day) ? day : days[0]] : days;
  const fmtH = (h) => (tf === '24h' ? `${String(h).padStart(2, '0')}:00` : `${h % 12 || 12} ${h >= 12 ? 'PM' : 'AM'}`);

  // events outside the 8 AM – 7 PM grid are pinned to its edge (still listed, never drawn over the day header)
  const GRID_S = START * 60;
  const GRID_E = END * 60;
  const visibleSpan = (ev) => {
    const s = Math.min(Math.max(ev.s, GRID_S), GRID_E - 30);
    return { s, e: Math.max(s + 30, Math.min(ev.e, GRID_E)) };
  };

  return (
    <div className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow="Schedule"
        title="Calendar"
        subtitle={`Week of ${fmtShort(days[0])} – ${fmtShort(days[6])}. ${meetings} meetings and calls on the books.`}
        actions={
          <>
            <div className="flex items-center gap-1 rounded-full bg-[#f1f3f2] p-[3px]">
              <button onClick={() => setOffset((o) => o - 1)} className="grid h-[30px] w-[30px] place-items-center rounded-full text-ink-2 hover:bg-white" aria-label="Previous week">
                <ChevronLeft size={15} />
              </button>
              <button onClick={() => { setOffset(0); setDay(TODAY_ISO); }} className={cx('h-[30px] rounded-full px-3.5 text-[12px] font-semibold', offset === 0 ? 'bg-white text-ink shadow-chip' : 'text-ink-3 hover:text-ink')}>
                This week
              </button>
              <button onClick={() => setOffset((o) => o + 1)} className="grid h-[30px] w-[30px] place-items-center rounded-full text-ink-2 hover:bg-white" aria-label="Next week">
                <ChevronRight size={15} />
              </button>
            </div>
            {can('tasks', 'create') && (
              <Btn icon={Plus} onClick={() => openModal('task')}>
                New event
              </Btn>
            )}
          </>
        }
      />

      <Reveal i={1}>
        <Card className="overflow-hidden p-0">
          <div ref={ref}>
            {narrow && (
              <div className="scroll-x flex gap-1 overflow-x-auto border-b border-black/[.05] p-2">
                {days.map((d) => (
                  <button key={d} onClick={() => setDay(d)} className={cx('flex min-w-[52px] flex-1 flex-col items-center rounded-xl py-1.5 text-[11px] font-semibold', shownDays[0] === d ? 'bg-white text-ink shadow-chip' : 'text-ink-3')}>
                    {dayName(d)}
                    <span className={cx('mt-0.5 grid h-7 w-7 place-items-center rounded-full text-[13px] font-bold', d === TODAY_ISO ? 'bg-brand-600 text-white' : 'text-ink')}>{parseISO(d).getDate()}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="grid" style={{ gridTemplateColumns: `52px repeat(${shownDays.length}, minmax(0,1fr))` }}>
              <div />
              {!narrow &&
                shownDays.map((d) => (
                  <div key={d} className={cx('border-b border-l border-black/[.05] px-3 py-3', d === TODAY_ISO && 'bg-brand-50/60')}>
                    <p className={cx('text-[11px] font-bold uppercase tracking-[0.1em]', d === TODAY_ISO ? 'text-brand-700' : 'text-ink-4')}>{dayName(d)}</p>
                    <p className={cx('text-[19px] font-bold tracking-[-0.02em]', d === TODAY_ISO ? 'text-brand-700' : 'text-ink')}>{parseISO(d).getDate()}</p>
                  </div>
                ))}
              {narrow && <div className="col-span-1" />}
              <div className="relative" style={{ height: hours.length * HOUR }}>
                {hours.map((h, i) => (
                  <span key={h} className="absolute right-2 -translate-y-1/2 text-[10px] font-medium text-ink-4" style={{ top: i * HOUR }}>
                    {i === 0 ? '' : fmtH(h)}
                  </span>
                ))}
              </div>
              {shownDays.map((d) => {
                const evs = layoutDay(items.filter((x) => x.day === d).map((x) => ({ ...x, at: x.s, ...visibleSpan(x) })));
                const isToday = d === TODAY_ISO;
                return (
                  <div key={d} className={cx('relative border-l border-black/[.05]', isToday && 'bg-brand-50/40')} style={{ height: hours.length * HOUR }}>
                    {hours.map((h, i) => (
                      <div key={h} className="absolute inset-x-0 border-t border-black/[.045]" style={{ top: i * HOUR }} />
                    ))}
                    {isToday && nowMin >= GRID_S && nowMin <= GRID_E && (
                      <div className="absolute inset-x-0 z-10 flex items-center" style={{ top: ((nowMin - START * 60) / 60) * HOUR }}>
                        <span className="-ml-[4px] h-2 w-2 rounded-full bg-[#f26b3a]" />
                        <span className="h-[1.5px] flex-1 bg-[#f26b3a]" />
                      </div>
                    )}
                    {evs.map((ev) => (
                      <div
                        key={ev.id}
                        className={cx('absolute overflow-hidden rounded-lg border-l-[3px] px-2 py-1 text-[11px] leading-tight shadow-[0_1px_2px_rgba(0,0,0,.04)]', KIND[ev.kind], ev.done && 'opacity-50')}
                        style={{
                          top: ((ev.s - START * 60) / 60) * HOUR + 1,
                          height: Math.max(24, ((ev.e - ev.s) / 60) * HOUR - 3),
                          left: `calc(${(ev.col / ev.cols) * 100}% + 3px)`,
                          width: `calc(${100 / ev.cols}% - 6px)`,
                        }}
                        title={`${ev.title} · ${fmtTime(`${Math.floor(ev.at / 60)}:${ev.at % 60}`, tf)}`}
                      >
                        <p className={cx('truncate font-bold', ev.done && 'line-through')}>{ev.title}</p>
                        {ev.e - ev.s >= 45 && <p className="truncate opacity-75">{fmtTime(`${Math.floor(ev.at / 60)}:${ev.at % 60}`, tf)} · {ev.sub}</p>}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      </Reveal>
    </div>
  );
}
