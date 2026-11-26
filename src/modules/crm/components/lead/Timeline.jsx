// Activity timeline of a lead: logged notes, calls, meetings and emails, its CRM tasks and its inbox conversations,
// in one list with a kind filter, a search box, sort order and expand/collapse.
import { ArrowDownUp, CalendarDays, ChevronDown, ChevronsDownUp, ChevronsUpDown, CircleCheck, Mail, MessageCircle, MessageSquareText, Phone, Search, SquareCheck, StickyNote, Users, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useI18n } from '../../../../platform/i18n';
import { Btn, Card, Empty, Segmented, cx, inputCls } from '../../../../ui/ui';
import { CHANNELS } from '../../data/channels';
import { ACTIVITY_KINDS } from '../../data/leads';
import { fmtClock, stripAccents } from '../../lib/messaging';
import { repById } from '../../store';

const ICON = { note: StickyNote, email: Mail, task: SquareCheck, call: Phone, meeting: Users, sms: MessageSquareText, chat: MessageCircle, system: Zap };
const TINT = { note: 'bg-[#fdf3dc] text-[#b97c0c]', email: 'bg-[#eaf0fd] text-[#4361c9]', task: 'bg-brand-50 text-brand-700', call: 'bg-[#f2ecfc] text-[#7c4dc9]', meeting: 'bg-[#e8f6f8] text-[#1f7a8c]', sms: 'bg-[#fdecec] text-[#d24545]', chat: 'bg-[#eaf0fd] text-[#4361c9]', system: 'bg-[#eef0ef] text-ink-3' };
const LOG_KINDS = ['note', 'call', 'meeting', 'email'];
const LONG = 180;

/** Everything that happened with this lead, newest first */
export function useActivity(lead, state) {
  return useMemo(() => {
    if (!lead) return [];
    const own = (lead.activities || []).map((a) => ({ ...a, source: 'log' }));
    const tasks = state.tasks
      .filter((tk) => tk.contact === lead.id)
      .map((tk) => ({ id: `task-${tk.id}`, kind: 'task', by: tk.owner, at: new Date(`${tk.due}T${tk.time || '09:00'}:00`).getTime(), subject: tk.title, task: tk, source: 'task' }));
    const convs = state.conversations
      .filter((cv) => cv.contact === lead.id && cv.messages.length)
      .map((cv) => {
        const last = cv.messages[cv.messages.length - 1];
        return { id: `conv-${cv.id}`, kind: cv.channel === 'sms' ? 'sms' : 'chat', by: cv.assignee, at: last.at, conv: cv, text: cv.messages.slice(-3).map((m) => `${m.dir === 'out' ? '→' : '←'} ${m.text}`).join('\n'), source: 'conv' };
      });
    return [...own, ...tasks, ...convs].filter((a) => Number.isFinite(a.at)).sort((a, b) => b.at - a.at);
  }, [lead, state.tasks, state.conversations]);
}

function Composer({ lead, canLog, canTask, onLog, onTask }) {
  const { t } = useI18n();
  const [kind, setKind] = useState('note');
  const [text, setText] = useState('');
  const [subject, setSubject] = useState('');
  const callBlocked = kind === 'call' && lead.doNotCall;
  if (!canLog && !canTask) return null;
  const submit = (e) => {
    e.preventDefault();
    if (!text.trim() || callBlocked) return;
    onLog({ kind, text: text.trim(), subject: subject.trim() || undefined });
    setText('');
    setSubject('');
  };
  return (
    <form onSubmit={submit} className="rounded-2xl bg-white p-3 shadow-chip" data-composer>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {canLog && (
          <div className="scroll-x -my-1 max-w-full overflow-x-auto py-1">
            <Segmented size="sm" value={kind} onChange={setKind} options={LOG_KINDS.map((k) => ({ value: k, label: t(`crmLeads.rec.log.${k}`) }))} />
          </div>
        )}
        {canTask && (
          <Btn type="button" variant="soft" icon={SquareCheck} onClick={onTask} className="!h-[34px]">
            {t('crmLeads.rec.newTask')}
          </Btn>
        )}
      </div>
      {canLog && (
        <>
          {(kind === 'email' || kind === 'meeting') && <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={t('crmLeads.rec.subject')} aria-label={t('crmLeads.rec.subject')} className={cx(inputCls, 'mt-2.5 !h-10')} />}
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder={t(`crmLeads.rec.logPh.${kind}`)} aria-label={t(`crmLeads.rec.log.${kind}`)} disabled={callBlocked} className={cx(inputCls, 'mt-2.5 !h-auto resize-y py-2.5 leading-snug')} />
          <div className="mt-2 flex items-center justify-between gap-3">
            <p className={cx('text-[11.5px]', callBlocked ? 'font-semibold text-[#d24545]' : 'text-ink-4')}>{callBlocked ? t('crmLeads.rec.dncBlocked', { name: lead.name }) : ''}</p>
            <Btn type="submit" disabled={!text.trim() || callBlocked} className="!h-9 !px-4">
              {t('crmLeads.rec.save')}
            </Btn>
          </div>
        </>
      )}
    </form>
  );
}

function Item({ a, open, onToggle, onNavigate, tf }) {
  const { t, fmt } = useI18n();
  const Icon = ICON[a.kind] || Zap;
  const person = a.by ? repById(a.by) : null;
  const long = (a.text || '').length > LONG || (a.text || '').split('\n').length > 3;
  const label = a.kind === 'chat' && a.conv ? CHANNELS[a.conv.channel]?.short || t('crmLeads.kindOne.chat') : t(`crmLeads.kindOne.${a.kind}`);
  return (
    <li className="relative pb-4 pl-11 last:pb-0" data-activity={a.kind}>
      <span className="absolute bottom-0 left-[15px] top-8 w-px bg-black/[.07]" aria-hidden />
      <span className={cx('absolute left-0 top-0 grid h-8 w-8 place-items-center rounded-full', TINT[a.kind])}>
        <Icon size={14} />
      </span>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <p className="min-w-0 text-[12.5px] text-ink-3">
          {person && <span className="font-semibold text-ink">{person.name}</span>}
          {person ? ' · ' : ''}
          {label}
          {a.subject && <span className="font-semibold text-ink-2"> · {a.subject}</span>}
        </p>
        <time className="shrink-0 text-[11.5px] text-ink-4">
          {fmt.date(a.at, { day: 'numeric', month: 'short' })} · {fmtClock(a.at, tf)}
        </time>
      </div>
      {a.task && (
        <p className="mt-1 flex items-center gap-1.5 text-[12px] text-ink-3">
          {a.task.done ? <CircleCheck size={13} className="text-brand-600" /> : <CalendarDays size={13} />}
          {a.task.done ? t('crmLeads.rec.taskDone') : t('crmLeads.rec.taskDue', { date: fmt.date(`${a.task.due}T00:00:00`, { day: 'numeric', month: 'short' }) })}
        </p>
      )}
      {a.text && (
        <div className="mt-1.5 rounded-xl bg-white px-3 py-2.5 text-[12.5px] leading-relaxed text-ink-2 shadow-chip">
          <p className={cx('whitespace-pre-line [overflow-wrap:anywhere]', !open && long && 'line-clamp-3')}>{a.text}</p>
          {long && (
            <button type="button" onClick={onToggle} className="mt-1 inline-flex items-center gap-1 text-[11.5px] font-bold text-brand-700">
              {open ? t('crmLeads.rec.less') : t('crmLeads.rec.more')}
              <ChevronDown size={12} className={cx('transition', open && 'rotate-180')} />
            </button>
          )}
          {a.conv && (
            <button type="button" onClick={() => onNavigate('inbox', { conversation: a.conv.id })} className="mt-1.5 block text-[11.5px] font-bold text-brand-700">
              {t('crmLeads.rec.convMessages', { count: a.conv.messages.length, channel: CHANNELS[a.conv.channel]?.short || a.conv.channel })} · {t('crmLeads.rec.openConv')}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

export function Timeline({ lead, items, canLog, canTask, onLog, onTask, onNavigate, tf }) {
  const { t } = useI18n();
  const [kind, setKind] = useState('all');
  const [q, setQ] = useState('');
  const [oldest, setOldest] = useState(false);
  const [openIds, setOpenIds] = useState(() => new Set());
  const counts = useMemo(() => {
    const c = { all: items.filter((a) => a.kind !== 'system').length };
    ACTIVITY_KINDS.forEach((k) => (c[k] = items.filter((a) => a.kind === k).length));
    return c;
  }, [items]);
  const shown = useMemo(() => {
    const s = stripAccents(q.trim().toLowerCase());
    const list = items.filter((a) => (kind === 'all' || a.kind === kind) && (!s || stripAccents(`${a.subject || ''} ${a.text || ''} ${repById(a.by).name}`.toLowerCase()).includes(s)));
    return oldest ? [...list].reverse() : list;
  }, [items, kind, q, oldest]);
  const allOpen = shown.length > 0 && shown.every((a) => openIds.has(a.id));
  return (
    <div className="space-y-3">
      <Composer lead={lead} canLog={canLog} canTask={canTask} onLog={onLog} onTask={onTask} />
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-auto sm:max-w-[260px] sm:flex-1">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('crmLeads.rec.searchActivity')} aria-label={t('crmLeads.rec.searchActivity')} className="h-10 w-full rounded-full bg-white pl-9 pr-4 text-[16px] text-ink shadow-chip outline-none placeholder:text-ink-4 focus:ring-1 focus:ring-brand-300 sm:text-[13px]" />
        </div>
        <button type="button" onClick={() => setOldest((v) => !v)} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-3.5 text-[12px] font-semibold text-ink-2 shadow-chip" aria-pressed={oldest}>
          <ArrowDownUp size={14} />
          {oldest ? t('crmLeads.rec.oldestFirst') : t('crmLeads.rec.newestFirst')}
        </button>
        <button type="button" onClick={() => setOpenIds(allOpen ? new Set() : new Set(shown.map((a) => a.id)))} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-3.5 text-[12px] font-semibold text-ink-2 shadow-chip">
          {allOpen ? <ChevronsDownUp size={14} /> : <ChevronsUpDown size={14} />}
          {allOpen ? t('crmLeads.rec.collapseAll') : t('crmLeads.rec.expandAll')}
        </button>
      </div>
      <div className="scroll-x -mx-1 overflow-x-auto px-1 py-0.5" role="tablist" aria-label={t('crmLeads.rec.tab.activity')}>
        <div className="flex gap-1.5">
          {['all', ...ACTIVITY_KINDS].map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={kind === k}
              onClick={() => setKind(k)}
              className={cx('inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition', kind === k ? 'bg-ink text-white' : 'bg-white text-ink-3 shadow-chip hover:text-ink')}
            >
              {t(`crmLeads.kind.${k}`)}
              <span className={cx('tabular-nums', kind === k ? 'text-white/70' : 'text-ink-4')}>{counts[k]}</span>
            </button>
          ))}
        </div>
      </div>
      <Card className="p-4">
        {items.length === 0 ? (
          <Empty icon={MessageCircle} title={t('crmLeads.rec.noActivity')} text={t('crmLeads.rec.noActivityText')} />
        ) : shown.length === 0 ? (
          <p className="py-6 text-center text-[12.5px] text-ink-4">{t('crmLeads.rec.noMatch')}</p>
        ) : (
          <ol className="[&>li:last-child>span:first-child]:hidden" aria-label={t('crmLeads.rec.tab.activity')}>
            {shown.map((a) => (
              <Item
                key={a.id}
                a={a}
                tf={tf}
                open={openIds.has(a.id)}
                onNavigate={onNavigate}
                onToggle={() =>
                  setOpenIds((s) => {
                    const n = new Set(s);
                    n.has(a.id) ? n.delete(a.id) : n.add(a.id);
                    return n;
                  })
                }
              />
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}

