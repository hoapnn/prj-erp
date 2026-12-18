// Create or edit a task: project, assignee from the project team, status, priority, due date, estimate, milestone.
import { Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess } from '../../../platform/store';
import { Btn, Field, Modal, cx, inputCls } from '../../../ui/ui';
import { PRIORITY, TASK_ORDER, TASK_STATUS, useProj, useProjectActions, useProjects } from '../store';

export default function TaskModal({ open, onClose, task, project, status, onSaved }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useProjectActions();
  const projects = useProjects().filter((p) => !['done', 'cancelled'].includes(p.status) || p.id === task?.project || p.id === project);
  const milestones = useProj((s) => s.milestones);
  const time = useProj((s) => s.time);
  const [f, setF] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!open) return;
    setF(task ? { ...task, estimate: task.estimate ? String(task.estimate) : '', due: task.due || '', assignee: task.assignee || '', milestone: task.milestone || '' } : { title: '', project: project || projects[0]?.id || '', assignee: access.me.id, status: status || 'todo', priority: 'medium', due: '', estimate: '', milestone: '', description: '' });
    setErr('');
  }, [open, task?.id, project, status]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) return null;
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const p = projects.find((x) => x.id === f.project);
  const team = p ? p.members.map((m) => m.user) : [];
  const logged = task ? time.filter((e) => e.task === task.id).reduce((s, e) => s + Number(e.hours), 0) : 0;
  const can = access.can('projects', 'tasks', task ? 'edit' : 'create');
  const save = () => {
    const r = act.saveTask(f, task?.id);
    if (r.error) return setErr(t('projects.task.incomplete'));
    onSaved?.(r.task);
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      width={600}
      title={task ? t('projects.task.edit', { key: task.key }) : t('projects.task.new')}
      subtitle={task ? `${p?.name || ''} · ${t('projects.task.logged', { n: logged })}` : undefined}
      footer={
        <>
          {err && <p className="mr-auto text-[12.5px] font-semibold text-red-600">{err}</p>}
          {task && access.can('projects', 'tasks', 'delete') && <Btn variant="ghost" icon={Trash2} className="mr-auto" onClick={() => (act.removeTask(task.id), onClose())}>{t('projects.delete')}</Btn>}
          <Btn variant="soft" onClick={onClose}>{t('projects.cancel')}</Btn>
          {can && <Btn onClick={save}>{t('projects.save')}</Btn>}
        </>
      }
    >
      <fieldset disabled={!can} className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label={t('projects.task.title')}>
            <input value={f.title} onChange={set('title')} className={inputCls} aria-label={t('projects.task.title')} />
          </Field>
        </div>
        <Field label={t('projects.task.project')}>
          <select value={f.project} onChange={(e) => setF((s) => ({ ...s, project: e.target.value, milestone: '', assignee: projects.find((x) => x.id === e.target.value)?.members.some((m) => m.user === s.assignee) ? s.assignee : '' }))} disabled={!!task} className={inputCls} aria-label={t('projects.task.project')}>
            {projects.map((x) => <option key={x.id} value={x.id}>{x.code} · {x.name}</option>)}
          </select>
        </Field>
        <Field label={t('projects.task.assignee')}>
          <select value={f.assignee} onChange={set('assignee')} className={inputCls} aria-label={t('projects.task.assignee')}>
            <option value="">{t('projects.task.unassigned')}</option>
            {team.map((id) => <option key={id} value={id}>{personById(id)?.name || id}</option>)}
          </select>
        </Field>
        <Field label={t('projects.task.statusLabel')}>
          <select value={f.status} onChange={set('status')} className={inputCls} aria-label={t('projects.task.statusLabel')}>
            {TASK_ORDER.map((k) => <option key={k} value={k}>{t(TASK_STATUS[k][0])}</option>)}
          </select>
        </Field>
        <Field label={t('projects.task.priority')}>
          <select value={f.priority} onChange={set('priority')} className={inputCls} aria-label={t('projects.task.priority')}>
            {Object.entries(PRIORITY).map(([k, [label]]) => <option key={k} value={k}>{t(label)}</option>)}
          </select>
        </Field>
        <Field label={t('projects.task.due')}>
          <input type="date" value={f.due} onChange={set('due')} className={inputCls} aria-label={t('projects.task.due')} />
        </Field>
        <Field label={t('projects.task.estimate')}>
          <input type="number" min="0" step="0.5" value={f.estimate} onChange={set('estimate')} className={inputCls} aria-label={t('projects.task.estimate')} />
        </Field>
        <div className="sm:col-span-2">
          <Field label={t('projects.task.milestone')}>
            <select value={f.milestone} onChange={set('milestone')} className={inputCls} aria-label={t('projects.task.milestone')}>
              <option value="">{t('projects.task.noMilestone')}</option>
              {milestones.filter((m) => m.project === f.project).map((m) => <option key={m.id} value={m.id}>{m.name} · {m.due}</option>)}
            </select>
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label={t('projects.task.description')}>
            <textarea value={f.description} onChange={set('description')} rows={3} className={cx(inputCls, '!h-auto py-2.5')} aria-label={t('projects.task.description')} />
          </Field>
        </div>
      </fieldset>
    </Modal>
  );
}
