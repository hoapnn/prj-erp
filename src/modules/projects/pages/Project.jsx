// One project: overview with links to CRM and Sales, tasks (board or list), milestones, time and budget.
import { ArrowLeft, Check, Clock3, Flag, Link2, Pencil, PiggyBank, Plus, Receipt, Trash2, TrendingUp, Unlink, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { TODAY_ISO, dayDiff, fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useMasterData } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { Avatar, Btn, Card, CardTitle, Empty, PageHeader, Pill, Reveal, Segmented, cx, inputCls } from '../../../ui/ui';
import { Board, TaskList } from '../components/Board';
import { Bar, HealthPill, pct } from '../components/parts';
import ProjectModal from '../components/ProjectModal';
import TaskModal from '../components/TaskModal';
import TimeModal from '../components/TimeModal';
import { PROJECT_STATUS, SHEET_STATUS, rateOf, useCanManage, useProj, useProjectActions, useProjectStats } from '../store';

const row = 'flex items-center justify-between gap-3 py-2.5';

function Overview({ p, onNavigate, canManage }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useProjectActions();
  const orders = useProj((s) => s.links.orders);
  const deals = useProj((s) => s.links.deals);
  const time = useProj((s) => s.time);
  const [pick, setPick] = useState('');
  const st = p.stats;
  const deal = p.deal && deals.find((d) => d.id === p.deal);
  const left = dayDiff(p.end);
  const hoursBy = (u) => time.filter((e) => e.project === p.id && e.user === u && e.status !== 'rejected').reduce((s, e) => s + Number(e.hours), 0);
  const candidates = orders.filter((o) => !(p.orders || []).includes(o.id) && (!p.client || o.partner === p.client || o.company === p.clientName));
  return (
    <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
      <div className="space-y-4">
        <Card className="p-5">
          <CardTitle title={t('projects.project.progress')} subtitle={t('projects.project.dates2', { start: fmtDay(p.start), end: fmtDay(p.end) })} right={<HealthPill health={st.health} />} />
          <div className="mt-1 flex items-center gap-3">
            <Bar value={st.progress} className="!h-2" label={t('projects.project.progress')} />
            <span className="text-[20px] font-bold tabular-nums tracking-[-0.02em] text-ink">{pct(st.progress)}</span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-[12px] sm:grid-cols-4">
            {[
              [t('projects.list.tasks', { done: st.done, total: st.tasks }), t('projects.project.tabs.tasks')],
              [st.overdue, t('projects.dash.overdue')],
              [t('projects.hours', { n: st.hours }), t('projects.project.tabs.time')],
              [['done', 'cancelled'].includes(p.status) ? '—' : left >= 0 ? t('projects.project.daysLeft', { n: left }) : t('projects.project.daysLate', { n: -left }), t('projects.project.end')],
            ].map(([v, l]) => (
              <div key={l} className="rounded-xl bg-white px-3 py-2 ring-1 ring-black/[.04]">
                <p className={cx('text-[14px] font-bold tabular-nums text-ink', l === t('projects.dash.overdue') && v > 0 && 'text-[#d64545]')}>{v}</p>
                <p className="text-[11px] text-ink-4">{l}</p>
              </div>
            ))}
          </div>
          {p.description && <p className="mt-3 whitespace-pre-wrap text-[12.5px] leading-relaxed text-ink-2">{p.description}</p>}
        </Card>
        <Card className="p-5">
          <CardTitle title={t('projects.project.next')} />
          {st.next ? (
            <div className={row}>
              <span className="flex min-w-0 items-center gap-2.5">
                <Flag size={16} className="shrink-0 text-brand-600" />
                <span className="truncate text-[13px] font-semibold text-ink">{st.next.name}</span>
              </span>
              <span className={cx('text-[12px] font-semibold', dayDiff(st.next.due) < 0 ? 'text-[#d64545]' : 'text-ink-3')}>{fmtDay(st.next.due)}</span>
            </div>
          ) : (
            <p className="rounded-xl bg-soft p-3 text-center text-[12.5px] text-ink-4">{t('projects.project.noNext')}</p>
          )}
        </Card>
      </div>
      <div className="space-y-4">
        <Card className="p-5" data-card="links">
          <CardTitle title={t('projects.project.links')} />
          <div className="divide-y divide-black/[.05] text-[12.5px]">
            <div className={row}>
              <span className="text-ink-4">{t('projects.project.clientLabel')}</span>
              <span className="truncate font-semibold text-ink">{p.clientName || t('projects.list.internal')}</span>
            </div>
            <div className={row}>
              <span className="text-ink-4">{t('projects.project.dealLabel')}</span>
              {p.deal ? (
                <button type="button" disabled={!access.can('crm', 'deals')} onClick={() => onNavigate('crm-deals')} className="truncate font-semibold text-ink enabled:hover:underline">
                  {deal ? `${deal.name} · ${deal.stage}` : p.dealName}
                </button>
              ) : (
                <span className="text-ink-4">{t('projects.none')}</span>
              )}
            </div>
          </div>
          <p className="mb-1.5 mt-3 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('projects.project.orders')}</p>
          {st.orders.length === 0 && (p.orders || []).length === 0 && <p className="rounded-xl bg-soft px-3 py-3 text-[12.5px] text-ink-3">{t('projects.project.noOrders')}</p>}
          <div className="space-y-1.5">
            {(p.orders || []).map((id) => {
              const o = orders.find((x) => x.id === id);
              return (
                <div key={id} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-black/[.04]" data-order={o?.number}>
                  <Receipt size={15} className="shrink-0 text-ink-3" />
                  <button type="button" disabled={!access.can('sales', 'orders')} onClick={() => onNavigate('sales-orders', { order: id })} className="min-w-0 flex-1 truncate text-left text-[12.5px] enabled:hover:underline">
                    <b className="text-ink">{o?.number || id}</b> <span className="text-ink-4">· {o ? `${o.status} · ${fmtMoney(o.total, o.currency)}` : ''}</span>
                  </button>
                  {canManage && (
                    <button type="button" onClick={() => act.linkOrder(p.id, id, false)} className="grid h-7 w-7 place-items-center rounded-lg text-ink-4 hover:bg-black/5" aria-label={`${t('projects.project.unlink')} ${o?.number || id}`}>
                      <Unlink size={13} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {canManage && candidates.length > 0 && (
            <div className="mt-2 flex gap-2">
              <select value={pick} onChange={(e) => setPick(e.target.value)} className={cx(inputCls, '!h-10')} aria-label={t('projects.project.linkOrder')}>
                <option value="">{t('projects.project.pickOrder')}</option>
                {candidates.map((o) => <option key={o.id} value={o.id}>{o.number} · {o.company} · {fmtMoney(o.total, o.currency)}</option>)}
              </select>
              <Btn variant="soft" icon={Link2} disabled={!pick} onClick={() => (act.linkOrder(p.id, pick, true), setPick(''))}>{t('projects.project.linkOrder')}</Btn>
            </div>
          )}
        </Card>
        <Card className="p-5">
          <CardTitle title={t('projects.project.teamTitle')} />
          <ul className="divide-y divide-black/[.05]">
            {p.members.map((m) => {
              const u = personById(m.user);
              return (
                <li key={m.user} className={row}>
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={u?.name || m.user} size={28} />
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-ink">{u?.name || m.user}</span>
                      <span className="text-[11.5px] text-ink-4">{m.user === p.manager ? t('projects.project.lead') : u?.title}</span>
                    </span>
                  </span>
                  <span className="text-[12px] font-semibold tabular-nums text-ink-3">{t('projects.hours', { n: hoursBy(m.user) })}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function Tasks({ p, focusTask }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useProjectActions();
  const all = useProj((s) => s.tasks);
  const time = useProj((s) => s.time);
  const [view, setView] = useState('board');
  const [who, setWho] = useState('all');
  const [modal, setModal] = useState(null);
  useEffect(() => {
    const x = focusTask && all.find((y) => y.id === focusTask);
    if (x) setModal({ task: x });
  }, [focusTask]); // eslint-disable-line react-hooks/exhaustive-deps
  const tasks = all.filter((x) => x.project === p.id && (who === 'all' || x.assignee === access.me.id)).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  const logged = useMemo(() => {
    const out = {};
    for (const e of time) if (e.task && e.project === p.id) out[e.task] = (out[e.task] || 0) + Number(e.hours);
    return out;
  }, [time, p.id]);
  const canEdit = access.can('projects', 'tasks', 'edit');
  const open = (x) => setModal({ task: x });
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented size="sm" value={view} onChange={setView} className="bg-[#f1f3f2]" options={[{ value: 'board', label: t('projects.project.board') }, { value: 'list', label: t('projects.project.listView') }]} />
        <Segmented size="sm" value={who} onChange={setWho} className="bg-[#f1f3f2]" options={[{ value: 'all', label: t('projects.project.everyone') }, { value: 'mine', label: t('projects.project.mine') }]} />
        {access.can('projects', 'tasks', 'create') && !['done', 'cancelled'].includes(p.status) && <Btn icon={Plus} className="ml-auto" onClick={() => setModal({})}>{t('projects.newTask')}</Btn>}
      </div>
      <div className="mt-4">
        {tasks.length === 0 && view === 'list' ? (
          <Empty title={t('projects.project.noTasks')} />
        ) : view === 'board' ? (
          <Board tasks={tasks} onOpen={open} onMove={act.moveTask} canEdit={canEdit} />
        ) : (
          <TaskList tasks={tasks} onOpen={open} onMove={act.moveTask} canEdit={canEdit} logged={logged} />
        )}
      </div>
      <TaskModal open={!!modal} onClose={() => setModal(null)} task={modal?.task} project={p.id} />
    </div>
  );
}

function Milestones({ p, canManage }) {
  const { t } = useI18n();
  const act = useProjectActions();
  const tasks = useProj((s) => s.tasks);
  const [f, setF] = useState({ name: '', due: '' });
  const [err, setErr] = useState('');
  const list = p.stats.milestones;
  const add = () => {
    const r = act.saveMilestone({ ...f, project: p.id });
    if (r.error) return setErr(t('projects.milestone.incomplete'));
    setF({ name: '', due: '' });
    setErr('');
  };
  return (
    <Card className="p-5">
      {list.length === 0 && <Empty icon={Flag} title={t('projects.milestone.empty')} />}
      <ul className="divide-y divide-black/[.05]">
        {list.map((m) => {
          const ts = tasks.filter((x) => x.milestone === m.id);
          const done = ts.filter((x) => x.status === 'done').length;
          const late = !m.done && dayDiff(m.due) < 0;
          return (
            <li key={m.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 py-3" data-milestone={m.name}>
              <button type="button" disabled={!canManage} onClick={() => act.toggleMilestone(m.id)} aria-pressed={m.done} aria-label={t('projects.milestone.markReached', { name: m.name })} className={cx('grid h-[26px] w-[26px] place-items-center rounded-full ring-1 transition', m.done ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-transparent ring-black/15 enabled:hover:text-ink-4')}>
                <Check size={14} strokeWidth={3} />
              </button>
              <div className="min-w-0">
                <p className={cx('truncate text-[13px] font-semibold', m.done ? 'text-ink-3' : 'text-ink')}>{m.name}</p>
                <div className="mt-1 flex items-center gap-2">
                  <Bar value={ts.length ? done / ts.length : m.done ? 1 : 0} className="max-w-[220px]" label={m.name} />
                  <span className="text-[11px] text-ink-4">{t('projects.milestone.tasks', { done, total: ts.length })}</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className={cx('text-[12px] font-semibold', late ? 'text-[#d64545]' : 'text-ink-3')}>{m.done ? t('projects.milestone.reached', { date: fmtDay(m.doneAt || m.due) }) : late ? `${fmtDay(m.due)} · ${t('projects.milestone.late', { n: -dayDiff(m.due) })}` : fmtDay(m.due)}</span>
                {canManage && (
                  <button type="button" onClick={() => act.removeMilestone(m.id)} className="grid h-8 w-8 place-items-center rounded-lg text-ink-4 hover:bg-black/5" aria-label={`${t('projects.delete')} ${m.name}`}>
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {canManage && (
        <div className="mt-3 grid gap-2 border-t border-black/[.05] pt-3 sm:grid-cols-[1fr_170px_auto]">
          <input value={f.name} onChange={(e) => setF((s) => ({ ...s, name: e.target.value }))} placeholder={t('projects.milestone.name')} aria-label={t('projects.milestone.name')} className={inputCls} />
          <input type="date" value={f.due} onChange={(e) => setF((s) => ({ ...s, due: e.target.value }))} aria-label={t('projects.milestone.due')} className={inputCls} />
          <Btn icon={Plus} onClick={add}>{t('projects.milestone.add')}</Btn>
          {err && <p className="text-[12px] font-semibold text-red-600 sm:col-span-3">{err}</p>}
        </div>
      )}
    </Card>
  );
}

function Time({ p, onLog }) {
  const { t } = useI18n();
  const access = useAccess();
  const time = useProj((s) => s.time);
  const tasks = useProj((s) => s.tasks);
  const entries = time.filter((e) => e.project === p.id).sort((a, b) => b.date.localeCompare(a.date));
  const by = {};
  for (const e of entries.filter((x) => x.status !== 'rejected')) by[e.user] = (by[e.user] || 0) + Number(e.hours);
  const canLog = access.can('projects', 'timesheets', 'create') && p.status === 'active' && p.members.some((m) => m.user === access.me.id);
  return (
    <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
      <Card className="p-5">
        <CardTitle title={t('projects.time.entries')} right={canLog && <Btn variant="soft" icon={Clock3} onClick={onLog}>{t('projects.logTime')}</Btn>} />
        {entries.length === 0 ? (
          <p className="rounded-xl bg-soft p-4 text-center text-[12.5px] text-ink-4">{t('projects.time.empty')}</p>
        ) : (
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-[12.5px]">
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id} className="border-t border-black/[.05] first:border-0">
                    <td className="px-1 py-2 text-ink-3">{fmtDay(e.date)}</td>
                    <td className="px-1 py-2 font-semibold text-ink">{personById(e.user)?.name || e.user}</td>
                    <td className="px-1 py-2 text-ink-3">{tasks.find((x) => x.id === e.task)?.key || t('projects.time.noTask')}{e.note ? ` · ${e.note}` : ''}</td>
                    <td className="px-1 py-2"><Pill tone={SHEET_STATUS[e.status][1]}>{t(SHEET_STATUS[e.status][0])}</Pill></td>
                    <td className="px-1 py-2 text-right font-bold tabular-nums">{e.hours}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Card className="p-5">
        <CardTitle title={t('projects.time.byPerson')} />
        <ul className="divide-y divide-black/[.05]">
          {Object.entries(by).sort((a, b) => b[1] - a[1]).map(([u, h]) => (
            <li key={u} className={row}>
              <span className="flex items-center gap-2 text-[13px] font-semibold text-ink"><Avatar name={personById(u)?.name || u} size={24} />{personById(u)?.name || u}</span>
              <span className="text-[12.5px] font-bold tabular-nums">{t('projects.hours', { n: h })}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function Budget({ p }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const act = useProjectActions();
  const settings = useProj((s) => s.settings);
  const time = useProj((s) => s.time);
  const expenses = useProj((s) => s.expenses).filter((x) => x.project === p.id);
  const bills = useProj((s) => s.links.bills);
  const linksAt = useProj((s) => s.links.at);
  const projects = useProj((s) => s.projects);
  const [x, setX] = useState({ description: '', amount: '', date: TODAY_ISO });
  const [pick, setPick] = useState('');
  const [err, setErr] = useState('');
  if (!access.can('projects', 'budget')) return <Empty title={t('projects.budget.noAccess')} />;
  const cur = md.business.currency;
  const money = (n) => fmtMoney(n, cur);
  const st = p.stats;
  const edit = access.can('projects', 'budget', 'edit');
  const people = {};
  for (const e of time.filter((y) => y.project === p.id && y.status !== 'rejected')) people[e.user] = (people[e.user] || 0) + Number(e.hours);
  const free = bills.filter((b) => !projects.some((q) => (q.bills || []).includes(b.id)));
  const left = p.budget - st.cost;
  const addExpense = () => {
    const r = act.addExpense({ ...x, project: p.id });
    if (r.error) return setErr(t('projects.budget.incomplete'));
    setX({ description: '', amount: '', date: TODAY_ISO });
    setErr('');
  };
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={PiggyBank} label={t('projects.budget.budget')} value={money(p.budget)} />
        <Kpi icon={Wallet} label={t('projects.budget.spent')} value={money(st.cost)} unit={p.budget ? pct(st.used) : ''} />
        <Kpi icon={Receipt} label={left >= 0 ? t('projects.budget.left') : t('projects.budget.overLabel')} value={money(Math.abs(left))} down={left < 0} />
        <Kpi icon={TrendingUp} label={st.revenue ? t('projects.budget.margin') : t('projects.budget.revenue')} value={st.revenue ? money(st.margin) : money(0)} unit={st.revenue ? `${t('projects.budget.revenue')} ${money(st.revenue)}` : ''} />
      </div>
      {p.budget > 0 && <Bar value={st.used} tone={st.over ? 'red' : st.used > 0.85 ? 'amber' : 'brand'} className="!h-2" label={t('projects.dash.budget')} />}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5" data-card="costs">
          <CardTitle title={t('projects.budget.title')} />
          <div className="divide-y divide-black/[.05] text-[12.5px]">
            <div className={row}><span><b className="text-ink">{t('projects.budget.labor')}</b><span className="block text-[11.5px] text-ink-4">{t('projects.budget.laborSub', { hours: st.hours })}</span></span><span className="font-bold tabular-nums">{money(st.labor)}</span></div>
            <div className={row}><b className="text-ink">{t('projects.budget.other')}</b><span className="font-bold tabular-nums">{money(st.other)}</span></div>
            <div className={row}><span><b className="text-ink">{t('projects.budget.bills')}</b><span className="block text-[11.5px] text-ink-4">{t('projects.budget.billsSub')}</span></span><span className="font-bold tabular-nums">{money(st.billCost)}</span></div>
            <div className={row}><span><b className="text-ink">{t('projects.budget.revenue')}</b><span className="block text-[11.5px] text-ink-4">{t('projects.budget.revenueSub')}</span></span><span className="font-bold tabular-nums">{money(st.revenue)}</span></div>
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('projects.budget.byPerson')} />
          <ul className="divide-y divide-black/[.05]">
            {Object.entries(people).sort((a, b) => b[1] - a[1]).map(([u, h]) => (
              <li key={u} className={row}>
                <span className="min-w-0 text-[12.5px]"><b className="text-ink">{personById(u)?.name || u}</b><span className="block text-[11.5px] text-ink-4">{h} h × {money(rateOf(p, u, settings))}</span></span>
                <span className="text-[12.5px] font-bold tabular-nums">{money(h * rateOf(p, u, settings))}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('projects.budget.other')} />
          {expenses.length === 0 && <p className="rounded-xl bg-soft px-3 py-3 text-[12.5px] text-ink-3">{t('projects.budget.noExpenses')}</p>}
          <ul className="divide-y divide-black/[.05]">
            {expenses.map((e) => (
              <li key={e.id} className={row}>
                <span className="min-w-0 text-[12.5px]"><b className="text-ink">{e.description}</b><span className="block text-[11.5px] text-ink-4">{fmtDay(e.date)} · {personById(e.by)?.name || e.by}</span></span>
                <span className="flex items-center gap-1">
                  <span className="text-[12.5px] font-bold tabular-nums">{money(e.amount)}</span>
                  {edit && <button type="button" onClick={() => act.removeExpense(e.id)} className="grid h-8 w-8 place-items-center rounded-lg text-ink-4 hover:bg-black/5" aria-label={`${t('projects.delete')} ${e.description}`}><Trash2 size={14} /></button>}
                </span>
              </li>
            ))}
          </ul>
          {edit && (
            <div className="mt-3 grid gap-2 border-t border-black/[.05] pt-3 sm:grid-cols-[1fr_120px]">
              <input value={x.description} onChange={(e) => setX((s) => ({ ...s, description: e.target.value }))} placeholder={t('projects.budget.description')} aria-label={t('projects.budget.description')} className={cx(inputCls, 'sm:col-span-2')} />
              <input type="number" min="0" step="any" value={x.amount} onChange={(e) => setX((s) => ({ ...s, amount: e.target.value }))} placeholder={t('projects.budget.amount', { currency: cur })} aria-label={t('projects.budget.amount', { currency: cur })} className={inputCls} />
              <input type="date" value={x.date} onChange={(e) => setX((s) => ({ ...s, date: e.target.value }))} aria-label={t('projects.budget.date')} className={inputCls} />
              <Btn icon={Plus} className="sm:col-span-2" onClick={addExpense}>{t('projects.budget.addExpense')}</Btn>
              {err && <p className="text-[12px] font-semibold text-red-600 sm:col-span-2">{err}</p>}
            </div>
          )}
        </Card>
        <Card className="p-5" data-card="bills">
          <CardTitle title={t('projects.budget.bills')} subtitle={t('projects.budget.billsSub')} />
          {st.bills.length === 0 && <p className="rounded-xl bg-soft px-3 py-3 text-[12.5px] text-ink-3">{!linksAt && !bills.length ? t('projects.budget.noPurchasing') : t('projects.budget.noBills')}</p>}
          <ul className="divide-y divide-black/[.05]">
            {st.bills.map((b) => (
              <li key={b.id} className={row}>
                <span className="min-w-0 text-[12.5px]"><b className="text-ink">{b.number}</b> <span className="text-ink-4">· {b.vendorName} · {b.poNumber}</span></span>
                <span className="flex items-center gap-1">
                  <span className="text-[12.5px] font-bold tabular-nums">{fmtMoney(b.net, b.currency)}</span>
                  {edit && <button type="button" onClick={() => act.linkBill(p.id, b.id, false)} className="grid h-8 w-8 place-items-center rounded-lg text-ink-4 hover:bg-black/5" aria-label={`${t('projects.project.unlink')} ${b.number}`}><Unlink size={14} /></button>}
                </span>
              </li>
            ))}
          </ul>
          {edit && free.length > 0 && (
            <div className="mt-3 flex gap-2 border-t border-black/[.05] pt-3">
              <select value={pick} onChange={(e) => setPick(e.target.value)} className={cx(inputCls, '!h-10')} aria-label={t('projects.budget.linkBill')}>
                <option value="">{t('projects.budget.pickBill')}</option>
                {free.map((b) => <option key={b.id} value={b.id}>{b.number} · {b.vendorName} · {fmtMoney(b.net, b.currency)}</option>)}
              </select>
              <Btn variant="soft" icon={Link2} disabled={!pick} onClick={() => (act.linkBill(p.id, pick, true), setPick(''))}>{t('projects.budget.linkBill')}</Btn>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

export default function Project({ onNavigate, params, recordId }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useProjectActions();
  const canManageFn = useCanManage();
  const projects = useProjectStats();
  const last = useProj((s) => s.last);
  const id = params?.project || recordId || last;
  const p = projects.find((x) => x.id === id);
  const [tab, setTab] = useState(params?.tab || 'overview');
  const [edit, setEdit] = useState(false);
  const [log, setLog] = useState(false);
  useEffect(() => {
    if (params?.tab) setTab(params.tab);
  }, [params]);
  useEffect(() => {
    if (p && last !== p.id) act.open(p.id);
  }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!p)
    return (
      <div className="px-4 pb-10 pt-[26px] sm:px-5">
        <Empty title={t('projects.project.notFound')} />
        <div className="text-center"><Btn variant="soft" icon={ArrowLeft} onClick={() => onNavigate('projects-list')}>{t('projects.project.back')}</Btn></div>
      </div>
    );
  const canManage = canManageFn(p);
  const tabs = ['overview', 'tasks', 'milestones', 'time', ...(access.can('projects', 'budget') ? ['budget'] : [])];
  const [label, tone] = PROJECT_STATUS[p.status];
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <button type="button" onClick={() => onNavigate('projects-list')} className="mb-2 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-3 hover:text-ink">
        <ArrowLeft size={14} /> {t('projects.project.back')}
      </button>
      <PageHeader
        eyebrow={`${p.number} · ${p.clientName || t('projects.list.internal')}`}
        title={`${p.code} · ${p.name}`}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <Pill tone={tone}>{t(label)}</Pill>
            <span>{t('projects.project.dates2', { start: fmtDay(p.start), end: fmtDay(p.end) })} · {personById(p.manager)?.name || p.manager}</span>
          </span>
        }
        actions={
          <>
            {canManage && (
              <select value={p.status} onChange={(e) => act.setStatus(p.id, e.target.value)} aria-label={t('projects.project.statusMenu')} className="h-9 rounded-full bg-white px-3 text-[12.5px] font-semibold text-ink shadow-chip outline-none">
                {Object.entries(PROJECT_STATUS).map(([k, [l]]) => <option key={k} value={k}>{t(l)}</option>)}
              </select>
            )}
            {canManage && <Btn variant="soft" icon={Pencil} onClick={() => setEdit(true)}>{t('projects.edit')}</Btn>}
            {access.can('projects', 'projects', 'delete') && p.status !== 'active' && <Btn variant="ghost" icon={Trash2} onClick={() => (act.removeProject(p.id), onNavigate('projects-list'))}>{t('projects.delete')}</Btn>}
          </>
        }
      />
      <Reveal i={1} className="mt-5">
        <div className="max-w-full overflow-x-auto">
          <Segmented value={tab} onChange={setTab} className="w-max bg-[#f1f3f2]" options={tabs.map((k) => ({ value: k, label: t(`projects.project.tabs.${k}`) }))} />
        </div>
      </Reveal>
      <Reveal i={2} className="mt-4">
        {tab === 'overview' && <Overview p={p} onNavigate={onNavigate} canManage={canManage} />}
        {tab === 'tasks' && <Tasks p={p} focusTask={params?.task} />}
        {tab === 'milestones' && <Milestones p={p} canManage={canManage} />}
        {tab === 'time' && <Time p={p} onLog={() => setLog(true)} />}
        {tab === 'budget' && <Budget p={p} />}
      </Reveal>
      <ProjectModal open={edit} onClose={() => setEdit(false)} project={p} />
      <TimeModal open={log} onClose={() => setLog(false)} project={p.id} />
    </div>
  );
}
