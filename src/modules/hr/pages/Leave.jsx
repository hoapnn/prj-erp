import { CalendarOff, Check, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useApprovals } from '../../../platform/store';
import { ExportBtn } from '../../../ui/reportKit';
import { Avatar, Btn, Card, Empty, PageHeader, Pill, Reveal, Segmented } from '../../../ui/ui';
import LeaveModal from '../components/LeaveModal';
import '../messages.more';
import { useBalance, useHr, useHrActions, useStaff } from '../store';

const TONE = { pending: 'amber', approved: 'green', rejected: 'red', cancelled: 'grey' };

export default function Leave({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const staff = useStaff();
  const act = useHrActions();
  const approvals = useApprovals();
  const leave = useHr((s) => s.leave);
  const bal = useBalance(access.me.id);
  const [filter, setFilter] = useState('pending');
  const [modal, setModal] = useState(!!params?.create);
  const [note, setNote] = useState({});
  useEffect(() => {
    if (params?.create) setModal(true);
  }, [params]);
  const rows = useMemo(() => leave.filter((l) => !staff.ids || staff.ids.has(l.user)).sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || b.from.localeCompare(a.from)), [leave, staff.ids]);
  const shown = rows.filter((l) => filter === 'all' || (filter === 'mine' ? l.user === access.me.id : l.status === filter));
  const counts = { pending: rows.filter((l) => l.status === 'pending').length };
  const apOf = (l) => approvals.list.find((a) => a.id === `ap-hr-${l.id}`);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('hr.leave.eyebrow')} title={t('hr.leave.title')} subtitle={t('hr.leave.subtitle', { count: counts.pending })} actions={access.can('hr', 'leave', 'create') && <Btn icon={Plus} onClick={() => setModal(true)}>{t('hr.requestLeave')}</Btn>} />
      <Reveal i={1} className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['hr.leave.left', `${bal.left}`, `${t('hr.leave.of', { total: bal.total })}`],
          ['hr.leave.used', bal.used, ''],
          ['hr.leave.pending', bal.pending, ''],
          ['hr.leave.sick', bal.sick, ''],
        ].map(([k, v, sub]) => (
          <Card key={k} className="p-4">
            <p className="text-[12px] font-semibold text-ink-4">{t(k)}</p>
            <p className="mt-1 text-[24px] font-bold tabular-nums tracking-[-0.02em] text-ink">
              {v} <span className="text-[12px] font-semibold text-ink-4">{sub || t('hr.leave.days')}</span>
            </p>
          </Card>
        ))}
      </Reveal>
      <Reveal i={2} className="mt-5 flex flex-wrap items-center gap-2">
        <Segmented size="sm" value={filter} onChange={setFilter} className="bg-[#f1f3f2]" options={[{ value: 'pending', label: `${t('hr.leaveStatus.pending')} ${counts.pending}` }, { value: 'approved', label: t('hr.leaveStatus.approved') }, { value: 'rejected', label: t('hr.leaveStatus.rejected') }, { value: 'mine', label: t('hr.leave.mine') }, { value: 'all', label: t('hr.employees.all') }]} />
        <ExportBtn filename="leave-requests.csv" rows={shown} columns={[{ label: t('hr.employees.col.name'), get: (l) => personById(l.user)?.name || l.user }, { label: t('hr.leave.type'), get: (l) => t(`hr.leaveType.${l.type}`) }, { label: t('hr.leave.from'), get: (l) => l.from }, { label: t('hr.leave.to'), get: (l) => l.to }, { label: t('hr.leave.days'), get: (l) => l.days }, { label: 'Status', get: (l) => t(`hr.leaveStatus.${l.status}`) }, { label: t('hr.leave.reason'), get: (l) => l.reason || '' }]} />
      </Reveal>
      <Reveal i={3} className="mt-4 space-y-2">
        {shown.length === 0 && <Empty icon={CalendarOff} title={t('hr.leave.empty')} text="" />}
        {shown.map((l) => {
          const ap = apOf(l);
          const decide = l.status === 'pending' && ap && approvals.canDecide(ap);
          const name = personById(l.user)?.name || l.user;
          return (
            <Card key={l.id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 p-3.5 ${params?.request === l.id ? 'ring-2 ring-brand-300' : ''}`}>
              <Avatar name={name} size={34} />
              <div className="min-w-[180px] flex-1 text-[12.5px]">
                <p className="font-bold text-ink">
                  {name} <span className="font-medium text-ink-4">· {t(`hr.leaveType.${l.type}`)}</span>
                </p>
                <p className="text-ink-3">
                  {fmtDay(l.from)}
                  {l.to !== l.from && ` → ${fmtDay(l.to)}`} · {t('hr.leave.nDays', { count: l.days })}
                  {l.half && ` · ${t('hr.leave.halfDay')}`}
                </p>
                {l.reason && <p className="text-[11.5px] text-ink-4">{l.reason}</p>}
                {l.note && <p className="text-[11.5px] text-ink-4">“{l.note}”</p>}
              </div>
              <Pill tone={TONE[l.status]}>{t(`hr.leaveStatus.${l.status}`)}</Pill>
              {decide && (
                <span className="flex flex-wrap items-center gap-1.5">
                  <input value={note[l.id] || ''} onChange={(e) => setNote((s) => ({ ...s, [l.id]: e.target.value }))} placeholder={t('hr.leave.note')} aria-label={t('hr.leave.note')} className="h-8 w-[130px] rounded-full bg-white px-3 text-[12px] outline-none ring-1 ring-black/[.06]" />
                  <Btn variant="soft" icon={X} onClick={() => approvals.decide(ap.id, 'rejected', note[l.id])}>
                    {t('hr.leave.reject')}
                  </Btn>
                  <Btn icon={Check} onClick={() => approvals.decide(ap.id, 'approved', note[l.id])}>
                    {t('hr.leave.approve')}
                  </Btn>
                </span>
              )}
              {l.status === 'pending' && l.user === access.me.id && (
                <Btn variant="ghost" onClick={() => act.cancelLeave(l)}>
                  {t('hr.leave.cancel')}
                </Btn>
              )}
            </Card>
          );
        })}
      </Reveal>
      <LeaveModal open={modal} onClose={() => setModal(false)} />
    </div>
  );
}
