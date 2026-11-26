// Tasks of a project as a board (drag between columns, or pick the column on the card for touch screens) or a list.
import { Check, GripVertical } from 'lucide-react';
import { useState } from 'react';
import { dayDiff, fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { Avatar, Pill, cx } from '../../../ui/ui';
import { PRIORITY, TASK_ORDER, TASK_STATUS, isOverdue } from '../store';

const DOT = { todo: 'bg-[#a3aaa6]', doing: 'bg-[#4361c9]', review: 'bg-[#7c4dc9]', done: 'bg-brand-500' };

function Due({ t: task }) {
  const { t } = useI18n();
  if (!task.due) return null;
  const late = isOverdue(task);
  return <span className={cx('text-[11px] font-semibold', late ? 'text-[#d64545]' : task.status !== 'done' && dayDiff(task.due) <= 2 ? 'text-[#d9822b]' : 'text-ink-4')}>{late ? t('projects.task.overdue', { n: -dayDiff(task.due) }) : fmtDay(task.due)}</span>;
}

function Card({ task, onOpen, onMove, canEdit, dragging, onDragStart }) {
  const { t } = useI18n();
  const who = personById(task.assignee);
  return (
    <div
      draggable={canEdit}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', task.id);
        onDragStart(task.id);
      }}
      onClick={() => onOpen(task)}
      onKeyDown={(e) => e.key === 'Enter' && onOpen(task)}
      tabIndex={0}
      data-task={task.key}
      className={cx('group cursor-pointer rounded-2xl bg-white p-3 outline-none ring-1 ring-black/[.035] shadow-[0_1px_2px_rgba(16,24,20,.05),0_6px_16px_-10px_rgba(16,24,20,.2)] focus-visible:ring-2 focus-visible:ring-brand-400', canEdit && 'cursor-grab active:cursor-grabbing', dragging && 'opacity-40')}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-ink-4">{task.key}</p>
          <p className={cx('mt-0.5 text-[13px] font-semibold leading-snug text-ink', task.status === 'done' && 'text-ink-3 line-through decoration-black/20')}>{task.title}</p>
        </div>
        {canEdit && <GripVertical size={14} className="mt-0.5 shrink-0 text-ink-4 opacity-0 transition group-hover:opacity-100" />}
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {task.priority !== 'medium' && <Pill tone={PRIORITY[task.priority][1]}>{t(PRIORITY[task.priority][0])}</Pill>}
        <Due t={task} />
        {task.estimate > 0 && <span className="text-[11px] text-ink-4">· {t('projects.hours', { n: task.estimate })}</span>}
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-black/[.05] pt-2">
        <span className="flex min-w-0 items-center gap-1.5 text-[11.5px] text-ink-3">
          {who ? <Avatar name={who.name} size={20} /> : <span className="h-5 w-5 rounded-full border border-dashed border-black/15" />}
          <span className="truncate">{who?.name || t('projects.task.unassigned')}</span>
        </span>
        {canEdit && (
          <select
            value={task.status}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => onMove(task.id, e.target.value)}
            aria-label={t('projects.task.moveTo', { key: task.key })}
            className="h-7 w-[104px] shrink-0 rounded-lg bg-soft px-1.5 text-[11px] font-semibold text-ink-2"
          >
            {TASK_ORDER.map((k) => <option key={k} value={k}>{t(TASK_STATUS[k][0])}</option>)}
          </select>
        )}
      </div>
    </div>
  );
}

export function Board({ tasks, onOpen, onMove, canEdit }) {
  const { t } = useI18n();
  const [dragId, setDragId] = useState(null);
  const [over, setOver] = useState(null);
  return (
    <div className="scroll-x -mx-4 overflow-x-auto px-4 pb-2 sm:-mx-5 sm:px-5">
      <div className="grid min-w-[960px] grid-cols-4 gap-3">
        {TASK_ORDER.map((s) => {
          const cards = tasks.filter((x) => x.status === s);
          return (
            <div
              key={s}
              data-column={s}
              onDragOver={(e) => {
                if (!canEdit) return;
                e.preventDefault();
                setOver(s);
              }}
              onDragLeave={() => setOver((o) => (o === s ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData('text/plain') || dragId;
                setOver(null);
                setDragId(null);
                if (id) onMove(id, s);
              }}
              className={cx('flex min-h-[360px] flex-col rounded-[20px] p-2 transition-colors', over === s ? 'bg-brand-50 ring-2 ring-brand-300' : 'bg-soft ring-1 ring-black/[.035]')}
            >
              <div className="flex items-center justify-between px-2 pb-2.5 pt-1.5">
                <span className="flex items-center gap-2 text-[12.5px] font-bold text-ink">
                  <span className={cx('h-2 w-2 rounded-full', DOT[s])} />
                  {t(TASK_STATUS[s][0])}
                  <span className="font-semibold text-ink-4">{cards.length}</span>
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-2">
                {cards.map((x) => <Card key={x.id} task={x} onOpen={onOpen} onMove={onMove} canEdit={canEdit} dragging={dragId === x.id} onDragStart={setDragId} />)}
                {cards.length === 0 && <p className="rounded-2xl border border-dashed border-black/[.08] px-3 py-6 text-center text-[11.5px] font-medium text-ink-4">{t('projects.project.emptyColumn')}</p>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function TaskList({ tasks, onOpen, onMove, canEdit, logged = {}, showProject }) {
  const { t } = useI18n();
  return (
    <div className="overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]">
      <table className="w-full min-w-[720px] text-left text-[12.5px]">
        <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
          <tr>
            <th className="w-10 px-3 py-3" />
            <th className="px-3 py-3">{t('projects.project.col.key')}</th>
            <th className="px-3 py-3">{t('projects.project.col.task')}</th>
            <th className="px-3 py-3">{t('projects.project.col.assignee')}</th>
            <th className="px-3 py-3">{t('projects.project.col.status')}</th>
            <th className="px-3 py-3">{t('projects.project.col.due')}</th>
            <th className="px-3 py-3 text-right">{t('projects.project.col.estimate')}</th>
            <th className="px-3 py-3 text-right">{t('projects.project.col.logged')}</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((x) => (
            <tr key={x.id} data-task={x.key} onClick={() => onOpen(x)} className="cursor-pointer border-t border-black/[.05] bg-white/60 transition hover:bg-white">
              <td className="px-3 py-2">
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={(e) => {
                    e.stopPropagation();
                    onMove(x.id, x.status === 'done' ? 'todo' : 'done');
                  }}
                  aria-label={t('projects.task.complete', { key: x.key })}
                  aria-pressed={x.status === 'done'}
                  className={cx('grid h-[22px] w-[22px] place-items-center rounded-full ring-1 transition', x.status === 'done' ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-transparent ring-black/15 hover:text-ink-4')}
                >
                  <Check size={13} strokeWidth={3} />
                </button>
              </td>
              <td className="px-3 py-2 font-semibold text-ink-3">{x.key}</td>
              <td className="px-3 py-2 font-semibold text-ink">
                {x.title}
                {showProject && <span className="block text-[11px] font-normal text-ink-4">{showProject(x)}</span>}
              </td>
              <td className="px-3 py-2 text-ink-3">{personById(x.assignee)?.name || '—'}</td>
              <td className="px-3 py-2"><Pill tone={TASK_STATUS[x.status][1]}>{t(TASK_STATUS[x.status][0])}</Pill></td>
              <td className="px-3 py-2"><Due t={x} /></td>
              <td className="px-3 py-2 text-right tabular-nums text-ink-3">{x.estimate || '—'}</td>
              <td className="px-3 py-2 text-right tabular-nums text-ink-3">{logged[x.id] || 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
