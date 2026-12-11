// Tasks across the projects the person can see: mine by default, open or done, with the project of each.
import { ListChecks, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess } from '../../../platform/store';
import { ExportBtn } from '../../../ui/reportKit';
import { Btn, Empty, PageHeader, Reveal, Segmented } from '../../../ui/ui';
import { TaskList } from '../components/Board';
import TaskModal from '../components/TaskModal';
import '../messages.more';
import { isOverdue, useProj, useProjectActions, useProjects } from '../store';

export default function Tasks({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useProjectActions();
  const projects = useProjects();
  const all = useProj((s) => s.tasks);
  const time = useProj((s) => s.time);
  const [who, setWho] = useState('mine');
  const [state, setState] = useState('open');
  const [modal, setModal] = useState(null);
  useEffect(() => {
    if (params?.create && access.can('projects', 'tasks', 'create')) setModal({});
    const x = params?.task && all.find((y) => y.id === params.task);
    if (x) setModal({ task: x });
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const byId = Object.fromEntries(projects.map((p) => [p.id, p]));
  const tasks = all
    .filter((x) => byId[x.project] && (who === 'all' || x.assignee === access.me.id) && (state === 'open' ? x.status !== 'done' : state === 'overdue' ? isOverdue(x) : x.status === 'done'))
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  const logged = useMemo(() => {
    const out = {};
    for (const e of time) if (e.task) out[e.task] = (out[e.task] || 0) + Number(e.hours);
    return out;
  }, [time]);
  const mine = all.filter((x) => byId[x.project] && x.assignee === access.me.id && x.status !== 'done');
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('projects.name')}
        title={t('projects.nav.tasks')}
        subtitle={t('projects.tasks.subtitle', { open: mine.length, overdue: mine.filter(isOverdue).length })}
        actions={access.can('projects', 'tasks', 'create') && <Btn icon={Plus} onClick={() => setModal({})}>{t('projects.newTask')}</Btn>}
      />
      <Reveal i={1} className="mt-5 flex flex-wrap gap-2">
        <Segmented size="sm" value={who} onChange={setWho} className="bg-[#f1f3f2]" options={[{ value: 'mine', label: t('projects.project.mine') }, { value: 'all', label: t('projects.project.everyone') }]} />
        <Segmented size="sm" value={state} onChange={setState} className="bg-[#f1f3f2]" options={[{ value: 'open', label: t('projects.tasks.open') }, { value: 'overdue', label: t('projects.tasks.overdue') }, { value: 'done', label: t('projects.task.status.done') }]} />
        {access.can('projects', 'reports', 'export') && <ExportBtn filename="tasks.csv" rows={tasks} columns={[{ label: t('projects.reports.key'), get: (x) => x.key }, { label: t('projects.reports.project'), get: (x) => byId[x.project].name }, { label: t('projects.reports.task'), get: (x) => x.title }, { label: t('rk.col.status'), get: (x) => t(`projects.task.status.${x.status}`) }, { label: t('projects.reports.person'), get: (x) => personById(x.assignee)?.name || '' }, { label: t('projects.reports.due'), get: (x) => x.due || '' }, { label: t('projects.reports.estimateH'), get: (x) => x.estimate || 0 }, { label: t('projects.reports.hours'), get: (x) => logged[x.id] || 0 }]} />}
      </Reveal>
      <Reveal i={2} className="mt-4">
        {tasks.length === 0 ? (
          <Empty icon={ListChecks} title={t('projects.dash.noTasks')} />
        ) : (
          <TaskList tasks={tasks} onOpen={(x) => setModal({ task: x })} onMove={act.moveTask} canEdit={access.can('projects', 'tasks', 'edit')} logged={logged} showProject={(x) => `${byId[x.project].code} · ${byId[x.project].name}`} />
        )}
      </Reveal>
      <TaskModal open={!!modal} onClose={() => setModal(null)} task={modal?.task} />
    </div>
  );
}
