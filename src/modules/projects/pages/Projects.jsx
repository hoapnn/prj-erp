// All projects the person can see: cards with progress, health, dates and team; new project, hourly cost.
import { FolderKanban, Plus, Search, Settings2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { stripAccents } from '../../../platform/clock';
import { fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useMasterData } from '../../../platform/store';
import { ExportBtn } from '../../../ui/reportKit';
import { Avatar, Btn, Card, Empty, Field, Modal, PageHeader, Pill, Reveal, Segmented, inputCls } from '../../../ui/ui';
import { Bar, HealthPill, pct } from '../components/parts';
import ProjectModal from '../components/ProjectModal';
import '../messages.more';
import { PROJECT_STATUS, useProj, useProjectActions, useProjectStats } from '../store';

function SettingsModal({ open, onClose }) {
  const { t } = useI18n();
  const md = useMasterData();
  const act = useProjectActions();
  const rate = useProj((s) => s.settings.defaultRate);
  const [v, setV] = useState('');
  useEffect(() => {
    if (open) setV(String(rate));
  }, [open, rate]);
  const label = t('projects.settings.rate', { currency: md.business.currency });
  return (
    <Modal open={open} onClose={onClose} title={t('projects.settings.title')} footer={<Btn onClick={() => (act.setRate(v), onClose())}>{t('projects.save')}</Btn>}>
      <Field label={label} hint={t('projects.settings.rateHint')}>
        <input type="number" min="0" step="any" value={v} onChange={(e) => setV(e.target.value)} className={inputCls} aria-label={label} />
      </Field>
    </Modal>
  );
}

export default function Projects({ onNavigate, params }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const projects = useProjectStats();
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const [modal, setModal] = useState(null); // {} | { fromDeal }
  const [settings, setSettings] = useState(false);
  useEffect(() => {
    if (!access.can('projects', 'projects', 'create')) return;
    if (params?.create) setModal({});
    if (params?.fromDeal) setModal({ fromDeal: params.fromDeal });
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const s = stripAccents(q.trim().toLowerCase());
  const counts = Object.fromEntries(Object.keys(PROJECT_STATUS).map((k) => [k, projects.filter((p) => p.status === k).length]));
  const shown = projects
    .filter((p) => (status === 'all' || (status === 'mine' ? p.manager === access.me.id || p.members.some((m) => m.user === access.me.id) : p.status === status)) && (!s || stripAccents(`${p.number} ${p.code} ${p.name} ${p.clientName}`.toLowerCase()).includes(s)))
    .sort((a, b) => (a.status === 'done') - (b.status === 'done') || a.end.localeCompare(b.end));
  const seeBudget = access.can('projects', 'budget');
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('projects.name')}
        title={t('projects.list.title')}
        subtitle={t('projects.list.subtitle', { count: projects.length })}
        actions={
          <>
            {access.can('projects', 'settings', 'manage') && <Btn variant="soft" icon={Settings2} onClick={() => setSettings(true)}>{t('projects.list.settings')}</Btn>}
            {access.can('projects', 'projects', 'create') && <Btn icon={Plus} onClick={() => setModal({})}>{t('projects.newProject')}</Btn>}
          </>
        }
      />
      <Reveal i={1} className="mt-5 flex flex-wrap items-center gap-2">
        <div className="max-w-full overflow-x-auto">
          <Segmented size="sm" value={status} onChange={setStatus} className="w-max bg-[#f1f3f2]" options={[{ value: 'all', label: t('projects.all') }, { value: 'mine', label: t('projects.list.mine') }, ...Object.entries(PROJECT_STATUS).filter(([k]) => counts[k]).map(([k, [label]]) => ({ value: k, label: `${t(label)} ${counts[k]}` }))]} />
        </div>
        {access.can('projects', 'reports', 'export') && <ExportBtn filename="projects.csv" rows={shown} columns={[{ label: t('projects.reports.project'), get: (p) => `${p.number} ${p.name}` }, { label: t('projects.reports.client'), get: (p) => p.clientName || '' }, { label: t('rk.col.status'), get: (p) => t(PROJECT_STATUS[p.status][0]) }, { label: t('projects.reports.start'), get: (p) => p.start || '' }, { label: t('projects.reports.end'), get: (p) => p.end || '' }, { label: t('projects.reports.progress'), get: (p) => Math.round(p.stats.progress * 100) }, ...(seeBudget ? [{ label: t('projects.reports.budget'), get: (p) => p.budget || 0 }, { label: t('projects.reports.cost'), get: (p) => p.stats.cost }, { label: t('projects.reports.revenue'), get: (p) => p.stats.revenue }] : [])]} />}
        <div className="relative ml-auto w-full sm:w-[280px]">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('projects.search')} aria-label={t('projects.search')} className="h-10 w-full rounded-full bg-[#f1f3f2] pl-9 pr-3 text-[13px] outline-none ring-1 ring-black/[.03] focus:ring-2 focus:ring-brand-300" />
        </div>
      </Reveal>
      <Reveal i={2} className="mt-4">
        {shown.length === 0 ? (
          <Empty icon={FolderKanban} title={t('projects.list.empty')} text={t('projects.list.emptyText')} />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {shown.map((p) => (
              <Card key={p.id} className="cursor-pointer p-4 transition-shadow hover:shadow-card" onClick={() => onNavigate('projects-project', { project: p.id })} data-project={p.code}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11.5px] font-semibold text-ink-4">{p.number} · {p.clientName || t('projects.list.internal')}</p>
                    <p className="mt-0.5 truncate text-[15px] font-bold tracking-[-0.01em] text-ink">{p.code} · {p.name}</p>
                  </div>
                  <Pill tone={PROJECT_STATUS[p.status][1]}>{t(PROJECT_STATUS[p.status][0])}</Pill>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <Bar value={p.stats.progress} label={t('projects.project.progress')} />
                  <span className="w-9 shrink-0 text-right text-[11.5px] font-bold tabular-nums text-ink-2">{pct(p.stats.progress)}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-ink-3">
                  <HealthPill health={p.stats.health} />
                  <span>{t('projects.list.tasks', { done: p.stats.done, total: p.stats.tasks })}</span>
                  <span>· {t('projects.list.ends', { date: fmtDay(p.end) })}</span>
                </div>
                {seeBudget && p.budget > 0 && (
                  <div className="mt-3">
                    <div className="flex justify-between text-[11px] text-ink-4">
                      <span>{t('projects.budget.spent')} {fmtMoney(p.stats.cost, md.business.currency)}</span>
                      <span>{pct(p.stats.used)} · {fmtMoney(p.budget, md.business.currency)}</span>
                    </div>
                    <Bar value={p.stats.used} tone={p.stats.over ? 'red' : p.stats.used > 0.85 ? 'amber' : 'brand'} className="mt-1" label={t('projects.dash.budget')} />
                  </div>
                )}
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-black/[.05] pt-2.5">
                  <span className="flex -space-x-1.5">
                    {p.members.slice(0, 5).map((m) => <Avatar key={m.user} name={personById(m.user)?.name || m.user} size={24} className="ring-2 ring-white" />)}
                  </span>
                  <span className="truncate text-[11.5px] text-ink-4">{personById(p.manager)?.name}</span>
                </div>
              </Card>
            ))}
          </div>
        )}
      </Reveal>
      <ProjectModal open={!!modal} onClose={() => setModal(null)} fromDeal={modal?.fromDeal} onSaved={(p) => onNavigate('projects-project', { project: p.id })} />
      <SettingsModal open={settings} onClose={() => setSettings(false)} />
    </div>
  );
}
