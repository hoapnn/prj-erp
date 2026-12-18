// People analytics: headcount, tenure, contracts due, leave, attendance and (for payroll approvers) labour cost.
import { CalendarClock, CalendarOff, Clock3, FileWarning, Timer, UserPlus, Users, Wallet } from 'lucide-react';
import { useMemo } from 'react';
import { TODAY_ISO, fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { ColumnChart, ExportBtn, RankList } from '../../../ui/reportKit';
import { Card, CardTitle, PageHeader, Pill, Reveal } from '../../../ui/ui';
import '../messages.more';
import { hrReport } from '../report';
import { useHr, useStaff } from '../store';

const monthLabel = (k) => `${k.slice(5)}/${k.slice(2, 4)}`;

export default function Reports({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const staff = useStaff();
  const leave = useHr((s) => s.leave);
  const attendance = useHr((s) => s.attendance);
  const runs = useHr((s) => s.runs);
  const holidays = useHr((s) => s.holidays);
  const r = useMemo(() => hrReport({ rows: staff.rows, leave, attendance, runs, holidays, today: TODAY_ISO }), [staff.rows, leave, attendance, runs, holidays]);
  const canExport = access.can('hr', 'reports', 'export');
  const showCost = access.can('hr', 'payroll', 'approve') || access.can('hr', 'payroll', 'edit');
  const vnd = (v) => fmtMoney(v, 'VND');
  const list = (groups, label = (g) => g.key) => groups.map((g) => ({ key: String(g.key), label: label(g), value: g.value, right: String(Math.round(g.value * 10) / 10) }));
  const a = r.attendance;
  const L = r.payroll.latest;
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('hr.reports.eyebrow')} title={t('hr.reports.title')} subtitle={t('hr.reports.subtitle')} />
      <Reveal i={1} className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Users} label={t('hr.reports.kHeadcount')} value={r.headcount.active} unit={t('hr.reports.ofTotal', { invited: r.headcount.invited, suspended: r.headcount.suspended })} />
        <Kpi icon={UserPlus} label={t('hr.reports.kHires')} value={r.hires90} unit={t('hr.reports.last90')} />
        <Kpi icon={Timer} label={t('hr.reports.kTenure')} value={r.tenure.avg === null ? '—' : t('hr.reports.years', { n: r.tenure.avg })} unit={t('hr.reports.avgTenure')} />
        <Kpi icon={FileWarning} label={t('hr.reports.kContracts')} value={r.contractsDue.length} unit={t('hr.reports.within', { days: 60 })} />
        <Kpi icon={Clock3} label={t('hr.reports.kAttendance')} value={`${a.rate}%`} unit={t('hr.reports.thisMonth')} />
        <Kpi icon={CalendarClock} label={t('hr.reports.kPunctual')} value={`${a.punctuality}%`} unit={a.avgHours === null ? t('hr.reports.onTime') : t('hr.reports.hoursDay', { n: a.avgHours })} />
        <Kpi icon={CalendarOff} label={t('hr.reports.kLeave')} value={r.leave.byType.reduce((s, g) => s + g.value, 0)} unit={t('hr.reports.leavePending', { count: r.leave.pending })} />
        {showCost && L ? <Kpi icon={Wallet} label={t('hr.reports.kCost')} value={vnd(L.cost)} unit={t('hr.reports.costRun', { month: L.month, n: L.count })} /> : <Kpi icon={Users} label={t('hr.reports.kContractMix')} value={r.byContract.length} unit={r.byContract.map((g) => `${t(`hr.contract.${g.key}`)} ${g.value}`).join(' · ')} />}
      </Reveal>
      <Reveal i={2} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('hr.reports.byDept')} right={canExport && <ExportBtn filename="headcount-by-department.csv" rows={r.byDept} columns={[{ label: t('hr.employees.col.department'), get: (g) => g.key }, { label: t('hr.reports.people'), get: (g) => g.value }]} />} />
          <div className="mt-3">
            <RankList items={list(r.byDept)} empty={t('rk.noData')} />
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('hr.reports.tenure')} subtitle={t('hr.reports.tenureHint')} />
          <div className="mt-3">
            <RankList items={[['lt1', r.tenure.lt1], ['y1', r.tenure.y1], ['y3', r.tenure.y3], ['y5', r.tenure.y5]].map(([k, v]) => ({ key: k, label: t(`hr.reports.tenureBand.${k}`), value: v, right: String(v) }))} empty={t('rk.noData')} />
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('hr.reports.hiresByMonth')} subtitle={t('hr.reports.byJoinDate')} />
          <div className="mt-3">
            <ColumnChart labels={r.hiresByMonth.months.map(monthLabel)} values={r.hiresByMonth.values} fmt={(v) => String(v)} />
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('hr.reports.leaveByMonth')} subtitle={t('hr.reports.approvedDays')} />
          <div className="mt-3">
            <ColumnChart labels={r.hiresByMonth.months.map(monthLabel)} values={r.leave.byMonth} fmt={(v) => t('hr.reports.nDays', { count: v })} color="#6b8fd6" />
          </div>
        </Card>
      </Reveal>
      <Reveal i={3} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('hr.reports.contractsDue')} subtitle={t('hr.reports.contractsDueHint')} right={canExport && <ExportBtn filename="contracts-due.csv" rows={r.contractsDue} columns={[{ label: t('hr.employees.col.name'), get: (c) => c.name }, { label: t('hr.employees.col.department'), get: (c) => c.deptName }, { label: t('hr.employees.col.contract'), get: (c) => t(`hr.contract.${c.contract}`) }, { label: t('hr.reports.endDate'), get: (c) => c.end }, { label: t('hr.reports.daysLeft'), get: (c) => c.daysLeft }]} />} />
          <div className="mt-2 space-y-1">
            {r.contractsDue.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('hr.reports.noneDue')}</p>}
            {r.contractsDue.map((c) => (
              <button key={c.id} type="button" onClick={() => onNavigate('hr-employees', { employee: c.id })} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white">
                <span className="min-w-0 flex-1 text-[12.5px]">
                  <b className="block truncate text-ink">{c.name}</b>
                  <span className="block truncate text-ink-4">{c.deptName} · {t(`hr.contract.${c.contract}`)} · {fmtDay(c.end)}</span>
                </span>
                <Pill tone={c.daysLeft < 0 ? 'red' : c.daysLeft <= 14 ? 'amber' : 'grey'}>{c.daysLeft < 0 ? t('hr.reports.expired', { n: -c.daysLeft }) : t('hr.reports.inDays', { n: c.daysLeft })}</Pill>
              </button>
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('hr.reports.leaveByType')} subtitle={t('hr.reports.thisYear')} right={canExport && <ExportBtn filename="leave-by-type.csv" rows={r.leave.byType} columns={[{ label: t('hr.leave.type'), get: (g) => t(`hr.leaveType.${g.key}`) }, { label: t('hr.leave.days'), get: (g) => g.value }, { label: t('hr.reports.requests'), get: (g) => g.count }]} />} />
          <div className="mt-3">
            <RankList items={list(r.leave.byType, (g) => t(`hr.leaveType.${g.key}`))} empty={t('rk.noData')} />
          </div>
          <p className="mb-1 mt-4 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('hr.reports.topAbsent')}</p>
          <RankList items={list(r.leave.top, (g) => g.name)} empty={t('rk.noData')} />
        </Card>
      </Reveal>
      {showCost && r.payroll.runs.length > 0 && (
        <Reveal i={4} className="mt-5 grid gap-5 lg:grid-cols-2">
          <Card className="p-5">
            <CardTitle title={t('hr.reports.costTrend')} subtitle={t('hr.reports.costTrendHint')} right={canExport && <ExportBtn filename="payroll-cost.csv" rows={r.payroll.runs} columns={[{ label: t('hr.reports.month'), get: (x) => x.month }, { label: t('hr.reports.people'), get: (x) => x.count }, { label: t('hr.reports.gross'), get: (x) => x.gross }, { label: t('hr.reports.net'), get: (x) => x.net }, { label: t('hr.reports.tax'), get: (x) => x.tax }, { label: t('hr.reports.insEmp'), get: (x) => x.insEmp }, { label: t('hr.reports.insEr'), get: (x) => x.insEr }, { label: t('hr.reports.cost'), get: (x) => x.cost }]} />} />
            <div className="mt-3">
              <ColumnChart labels={r.payroll.runs.map((x) => monthLabel(x.month))} values={r.payroll.runs.map((x) => x.cost)} fmt={vnd} color="#b8572a" />
            </div>
          </Card>
          <Card className="p-5">
            <CardTitle title={t('hr.reports.costByDept')} subtitle={L ? t('hr.reports.costRun', { month: L.month, n: L.count }) : ''} />
            <div className="mt-3">
              <RankList items={r.payroll.costByDept.map((g) => ({ key: String(g.key), label: g.key, value: g.value, right: vnd(g.value) }))} empty={t('rk.noData')} />
            </div>
            {L && <p className="mt-3 text-[12px] text-ink-3">{t('hr.reports.perHead', { value: vnd(L.perHead) })}</p>}
          </Card>
        </Reveal>
      )}
    </div>
  );
}
