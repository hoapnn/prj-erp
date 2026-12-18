// Log hours on a project (and optionally one of its tasks).
import { useEffect, useState } from 'react';
import { TODAY_ISO } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { Btn, Field, Modal, inputCls } from '../../../ui/ui';
import { useProj, useProjectActions, useProjects } from '../store';

export default function TimeModal({ open, onClose, project, task, date }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useProjectActions();
  const me = access.me.id;
  const projects = useProjects().filter((p) => p.status === 'active' && p.members.some((m) => m.user === me));
  const tasks = useProj((s) => s.tasks);
  const [f, setF] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!open) return;
    const pid = project || tasks.find((x) => x.id === task)?.project || projects[0]?.id || '';
    setF({ project: pid, task: task || '', date: date || TODAY_ISO, hours: '', note: '' });
    setErr('');
  }, [open, project, task, date]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) return null;
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const save = () => {
    const r = act.logTime(f);
    if (r.error) return setErr(t(`projects.time.${r.error === 'day' ? 'day' : r.error === 'locked' ? 'locked' : 'incomplete'}`));
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={t('projects.time.log')} footer={<>{err && <p className="mr-auto text-[12.5px] font-semibold text-red-600">{err}</p>}<Btn variant="soft" onClick={onClose}>{t('projects.cancel')}</Btn><Btn onClick={save}>{t('projects.time.log')}</Btn></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label={t('projects.time.project')}>
            <select value={f.project} onChange={(e) => setF((s) => ({ ...s, project: e.target.value, task: '' }))} className={inputCls} aria-label={t('projects.time.project')}>
              <option value="">{t('projects.none')}</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
            </select>
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label={t('projects.time.task')}>
            <select value={f.task} onChange={set('task')} className={inputCls} aria-label={t('projects.time.task')}>
              <option value="">{t('projects.time.noTask')}</option>
              {tasks.filter((x) => x.project === f.project && x.status !== 'done').map((x) => <option key={x.id} value={x.id}>{x.key} · {x.title}</option>)}
            </select>
          </Field>
        </div>
        <Field label={t('projects.time.date')}>
          <input type="date" value={f.date} onChange={set('date')} className={inputCls} aria-label={t('projects.time.date')} />
        </Field>
        <Field label={t('projects.time.hours')}>
          <input type="number" min="0.25" max="24" step="0.25" value={f.hours} onChange={set('hours')} className={inputCls} aria-label={t('projects.time.hours')} />
        </Field>
        <div className="sm:col-span-2">
          <Field label={t('projects.time.note')}>
            <input value={f.note} onChange={set('note')} className={inputCls} aria-label={t('projects.time.note')} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
