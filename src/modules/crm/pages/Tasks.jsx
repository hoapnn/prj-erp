import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, ChevronDown, Clock, Mail, Phone, Plus, Sparkles, SquareCheck, Trash2, Video } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useCrm } from '../components/Modals';
import { Btn, Card, EASE, Empty, PageHeader, Pill, Reveal, Ring, Segmented, cx } from '../../../ui/ui';
import { useMetrics, useStore, useUi } from '../store';
import { TODAY_ISO, addDays, dayDiff, fmtDay, fmtTime } from '../../../platform/format';

export const TYPE_META = {
  call: { label: 'Calls', one: 'Call', icon: Phone, tile: 'bg-brand-50 text-brand-600' },
  email: { label: 'Emails', one: 'Email', icon: Mail, tile: 'bg-[#eceffd] text-[#5468d4]' },
  meeting: { label: 'Meetings', one: 'Meeting', icon: Video, tile: 'bg-[#f3ecfd] text-[#8b5cd6]' },
  todo: { label: 'To-dos', one: 'To-do', icon: SquareCheck, tile: 'bg-brand-50 text-brand-600' },
};
const PRIORITY = { high: ['High', 'high'], medium: ['Medium', 'medium'], low: ['Low', 'low'] };

function dueLabel(t, tf) {
  const dd = dayDiff(t.due);
  const time = t.time ? fmtTime(t.time, tf) : null;
  if (dd < -1) return { text: `${-dd} days overdue`, late: true };
  if (dd === -1) return { text: 'Yesterday', late: true };
  if (dd === 0) return { text: time ? `Today · ${time}` : 'Today', late: false };
  if (dd === 1) return { text: time ? `Tomorrow · ${time}` : 'Tomorrow', late: false };
  return { text: time ? `${fmtDay(t.due)} · ${time}` : fmtDay(t.due), late: false };
}

function TaskRow({ t, contact, onToggle, onDelete, tf, canEdit, canDelete, denyEdit }) {
  const meta = TYPE_META[t.type] || TYPE_META.todo;
  const due = dueLabel(t, tf);
  const [p, tone] = PRIORITY[t.priority] || PRIORITY.medium;
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 24, transition: { duration: 0.2 } }}
      transition={{ duration: 0.3, ease: EASE }}
      className="group flex items-center gap-3 rounded-2xl px-2 py-[9px] transition-colors hover:bg-white sm:gap-3.5 sm:px-2.5"
    >
      <button
        onClick={canEdit ? onToggle : undefined}
        disabled={!canEdit}
        title={canEdit ? undefined : denyEdit}
        aria-label={t.done ? `Mark “${t.title}” as not done` : `Mark “${t.title}” as done`}
        className={cx(
          'grid h-[22px] w-[22px] shrink-0 place-items-center rounded-[7px] border transition disabled:cursor-not-allowed',
          t.done ? 'border-brand-600 bg-brand-600 text-white' : 'border-black/[.09] bg-white text-transparent shadow-[0_1px_1px_rgba(0,0,0,.04)]',
          !t.done && canEdit && 'hover:border-brand-400 hover:text-brand-400',
          !canEdit && 'opacity-60',
        )}
      >
        <Check size={13} strokeWidth={3} />
      </button>
      <span className={cx('grid h-[25px] w-[25px] shrink-0 place-items-center rounded-lg', meta.tile)}>
        <meta.icon size={12.5} strokeWidth={2.4} />
      </span>
      <div className="min-w-0 flex-1">
        <p className={cx('truncate text-[13.5px] font-semibold tracking-[-0.005em]', t.done ? 'text-ink-4 line-through' : 'text-ink')}>{t.title}</p>
        <p className="mt-[2px] flex min-w-0 items-center gap-1.5 text-[11.5px]">
          <span className={cx('flex shrink-0 items-center gap-1 font-medium', due.late && !t.done ? 'text-[#d64545]' : 'text-ink-4')}>
            <Clock size={11} strokeWidth={2.4} />
            {due.text}
          </span>
          {contact && (
            <span className="truncate font-medium text-brand-700">
              <span className="text-ink-4">·</span> {contact.name} · {contact.company}
            </span>
          )}
        </p>
      </div>
      {!t.done && (
        <Pill tone={tone} className="hidden min-[420px]:inline-flex">
          {p}
        </Pill>
      )}
      {canDelete ? (
        <button onClick={onDelete} aria-label={`Delete “${t.title}”`} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-4 opacity-0 transition hover:bg-[#fdecec] hover:text-[#d24545] focus:opacity-100 group-hover:opacity-100 max-sm:opacity-60">
          <Trash2 size={14} />
        </button>
      ) : (
        <span className="h-8 w-8 shrink-0" aria-hidden />
      )}
    </motion.div>
  );
}

function Group({ title, tone, items, children, collapsible, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  if (!items.length) return null;
  return (
    <Card className="px-2 pb-2 pt-3.5 sm:px-3">
      <button disabled={!collapsible} onClick={() => setOpen((v) => !v)} className="mb-1 flex items-center gap-2.5 px-2 text-[12.5px] font-bold">
        <span className={tone}>{title}</span>
        <span className="font-semibold text-ink-4">{items.length}</span>
        {collapsible && <ChevronDown size={14} className={cx('text-ink-4 transition', open && 'rotate-180')} />}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease: EASE }} className="overflow-hidden">
            <AnimatePresence initial={false}>{children}</AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}

export default function Tasks() {
  const { state, dispatch } = useStore();
  const { toast, openModal } = useUi();
  const { me, can, deny } = useCrm();
  const canCreate = can('tasks', 'create');
  const canEdit = can('tasks', 'edit');
  const canDelete = can('tasks', 'delete');
  const m = useMetrics();
  const tf = state.settings.timeFormat;
  const [filter, setFilter] = useState('all');
  const [qType, setQType] = useState('todo');
  const [qDue, setQDue] = useState('today');
  const [qText, setQText] = useState('');
  const inputRef = useRef(null);

  const contactById = m.contactById;
  const pass = (t) => filter === 'all' || t.type === filter;
  const byDue = (a, b) => a.due.localeCompare(b.due) || (a.time || '99').localeCompare(b.time || '99');

  const groups = useMemo(() => {
    const open = state.tasks.filter((t) => !t.done && pass(t));
    return {
      overdue: open.filter((t) => t.due < TODAY_ISO).sort(byDue),
      today: open.filter((t) => t.due === TODAY_ISO).sort(byDue),
      upcoming: open.filter((t) => t.due > TODAY_ISO).sort(byDue),
      done: state.tasks.filter((t) => t.done && pass(t)).sort((a, b) => b.due.localeCompare(a.due)),
    };
  }, [state.tasks, filter]); // eslint-disable-line

  const toggle = (t) => {
    if (!canEdit) return;
    dispatch({ type: 'task/toggle', id: t.id });
    // Undo puts it back to open; a second toggle would re-complete a task the user already reopened by hand
    if (!t.done) toast(`Done: ${t.title}`, { action: { label: 'Undo', run: () => dispatch({ type: 'task/update', id: t.id, patch: { done: false } }) } });
  };
  const remove = (t) => {
    if (!canDelete) return;
    const index = state.tasks.findIndex((x) => x.id === t.id);
    dispatch({ type: 'task/delete', id: t.id });
    toast('Task deleted', { action: { label: 'Undo', run: () => dispatch({ type: 'task/insert', task: t, index }) } });
  };
  const add = (e) => {
    e.preventDefault();
    const title = qText.trim();
    if (!title || !canCreate) return;
    const due = qDue === 'today' ? TODAY_ISO : qDue === 'tomorrow' ? addDays(TODAY_ISO, 1) : addDays(TODAY_ISO, 7);
    dispatch({ type: 'task/add', task: { title, type: qType, due } });
    setQText('');
    toast(`Added to ${qDue === 'today' ? 'today' : qDue === 'tomorrow' ? 'tomorrow' : 'next week'}`);
  };

  const todayAll = m.today;
  const todayDone = todayAll.filter((t) => t.done).length;
  const progress = todayAll.length ? Math.round((todayDone / todayAll.length) * 100) : 0;
  // "Up next" is the user's own next task (a team lead's or viewer's list also holds other people's work)
  const mine = (t) => (t.owner || 'ava') === me.id;
  const next = [...m.overdue, ...m.todayOpen].filter(mine).sort(byDue)[0] || m.upcoming.filter(mine).sort(byDue)[0];

  const row = (t) => (
    <TaskRow key={t.id} t={t} contact={t.contact ? contactById[t.contact] : null} onToggle={() => toggle(t)} onDelete={() => remove(t)} tf={tf} canEdit={canEdit} canDelete={canDelete} denyEdit={deny('tasks', 'edit')} />
  );
  const nothing = !groups.overdue.length && !groups.today.length && !groups.upcoming.length;

  return (
    <div className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow="Follow-ups"
        title="Tasks"
        subtitle={`${m.dueNow} open for today, ${m.upcoming.length} coming up. Check things off as you go.`}
        actions={
          canCreate && (
            <Btn icon={Plus} onClick={() => openModal('task')}>
              New task
            </Btn>
          )
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_292px]">
        <div className="min-w-0 space-y-3.5">
          {canCreate && (
          <Reveal i={1}>
            <form onSubmit={add} className="flex items-center gap-1 rounded-[18px] bg-white p-[7px] shadow-[0_1px_2px_rgba(16,24,20,.05),0_8px_24px_-14px_rgba(16,24,20,.22)] ring-1 ring-black/[.04] focus-within:ring-brand-300">
              <div className="hidden items-center sm:flex">
                {Object.entries(TYPE_META).map(([k, v]) => (
                  <button
                    type="button"
                    key={k}
                    onClick={() => {
                      setQType(k);
                      inputRef.current?.focus();
                    }}
                    aria-label={v.one}
                    aria-pressed={qType === k}
                    className={cx('grid h-[33px] w-[38px] place-items-center rounded-[11px] transition', qType === k ? 'bg-white text-brand-700 shadow-chip' : 'text-ink-4 hover:text-ink-2')}
                  >
                    <v.icon size={14} strokeWidth={2.2} />
                  </button>
                ))}
              </div>
              <input
                ref={inputRef}
                value={qText}
                onChange={(e) => setQText(e.target.value)}
                placeholder="Add a task and press Enter..."
                className="h-[38px] min-w-0 flex-1 bg-transparent px-3 text-[16px] text-ink outline-none placeholder:text-ink-4 sm:text-[13.5px]"
                aria-label="New task title"
              />
              <div className="relative">
                <select value={qDue} onChange={(e) => setQDue(e.target.value)} aria-label="Due" className="h-[38px] appearance-none rounded-xl bg-transparent pl-3 pr-8 text-[13px] font-semibold text-ink-2 hover:bg-soft">
                  <option value="today">Today</option>
                  <option value="tomorrow">Tomorrow</option>
                  <option value="week">Next week</option>
                </select>
                <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
              </div>
              <button type="submit" disabled={!qText.trim()} aria-label="Add task" className="grid h-[38px] w-[42px] place-items-center rounded-xl bg-brand-600 text-white transition disabled:bg-brand-300/70 enabled:hover:bg-brand-700">
                <ArrowRight size={15} strokeWidth={2.4} />
              </button>
            </form>
          </Reveal>
          )}

          <Reveal i={2}>
            <div className="scroll-x -mx-1 overflow-x-auto px-1">
              <Segmented
                value={filter}
                onChange={setFilter}
                className="bg-[#f1f3f2]"
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'call', label: 'Calls' },
                  { value: 'email', label: 'Emails' },
                  { value: 'meeting', label: 'Meetings' },
                  { value: 'todo', label: 'To-dos' },
                ]}
              />
            </div>
          </Reveal>

          <Reveal i={3} className="space-y-3.5">
            <Group title="Overdue" tone="text-[#d64545]" items={groups.overdue}>
              {groups.overdue.map(row)}
            </Group>
            <Group title="Today" tone="text-brand-700" items={groups.today}>
              {groups.today.map(row)}
            </Group>
            <Group title="Upcoming" tone="text-ink" items={groups.upcoming}>
              {groups.upcoming.map(row)}
            </Group>
            {nothing && (
              <Card>
                <Empty icon={Sparkles} title="All clear" text={state.tasks.length === 0 ? 'No tasks in your view yet.' : canCreate ? 'Nothing open in this view. Add a task above or switch filters.' : 'Nothing open in this view. Try another filter.'} />
              </Card>
            )}
            <Group title="Completed" tone="text-ink-3" items={groups.done} collapsible defaultOpen={false}>
              {groups.done.map(row)}
            </Group>
          </Reveal>
        </div>

        <div className="space-y-3.5">
          <Reveal i={2}>
            <Card className="flex items-center gap-4 p-4">
              <Ring value={progress} size={104} stroke={6} track="#e5eae7" color="rgb(var(--b-500))">
                <div className="text-center">
                  <div className="text-[23px] font-bold leading-none tracking-[-0.03em] text-ink">{progress}%</div>
                  <div className="mt-0.5 text-[10.5px] font-medium text-ink-4">today</div>
                </div>
              </Ring>
              <div>
                <p className="text-[14.5px] font-bold text-ink">Daily progress</p>
                <p className="mt-0.5 text-[12px] text-ink-4">
                  {todayDone} of {todayAll.length} task{todayAll.length === 1 ? '' : 's'} done
                </p>
              </div>
            </Card>
          </Reveal>
          <Reveal i={3}>
            <Card className="p-4">
              <p className="mb-2.5 text-[14.5px] font-bold text-ink">By type</p>
              <div className="space-y-0.5">
                {Object.entries(TYPE_META).map(([k, v]) => {
                  const all = state.tasks.filter((t) => t.type === k);
                  const open = all.filter((t) => !t.done).length;
                  return (
                    <button key={k} onClick={() => setFilter(filter === k ? 'all' : k)} className={cx('flex w-full items-center gap-3 rounded-xl px-1.5 py-[9px] text-left transition', filter === k ? 'bg-white shadow-chip' : 'hover:bg-white/70')}>
                      <span className={cx('grid h-[26px] w-[26px] place-items-center rounded-lg', v.tile)}>
                        <v.icon size={13} strokeWidth={2.4} />
                      </span>
                      <span className="flex-1 text-[13px] font-semibold text-ink">{v.label}</span>
                      <span className="text-[13px] font-bold tabular-nums text-ink">
                        {open}
                        <span className="font-medium text-ink-4"> / {all.length}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </Card>
          </Reveal>
          <Reveal i={4}>
            <div className="relative overflow-hidden rounded-card p-4 text-white shadow-[0_18px_40px_-18px_rgb(var(--b-900)/.9)]" style={{ background: 'linear-gradient(150deg, rgb(var(--b-700)), rgb(var(--b-900)) 70%)' }}>
              <div className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-white/[.07] blur-xl" />
              <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/60">
                <Sparkles size={11} strokeWidth={2.6} /> Up next
              </p>
              {next ? (
                <>
                  <p className="mt-2 text-[15.5px] font-bold tracking-[-0.01em]">{next.title}</p>
                  <p className="mt-0.5 text-[12px] text-white/50">{dueLabel(next, tf).text}</p>
                  <button
                    onClick={() => toggle(next)}
                    disabled={!canEdit}
                    title={canEdit ? undefined : deny('tasks', 'edit')}
                    className="mt-3.5 flex h-[42px] w-full items-center justify-center gap-2 rounded-full bg-white text-[13px] font-semibold text-ink shadow-[0_6px_16px_-6px_rgba(0,0,0,.35)] transition enabled:hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <Check size={14} strokeWidth={2.6} /> Mark done
                  </button>
                </>
              ) : (
                <p className="mt-2 text-[14px] font-semibold">You’re all caught up.</p>
              )}
            </div>
          </Reveal>
        </div>
      </div>
    </div>
  );
}
