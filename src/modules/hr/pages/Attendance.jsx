import { LogIn, LogOut } from 'lucide-react';
import { useMemo } from 'react';
import { TODAY_ISO } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { Avatar, Btn, Card, PageHeader, Reveal, cx } from '../../../ui/ui';
import { isWorkDay, monthRange } from '../data/calc';
import { useHr, useHrActions, useStaff } from '../store';

const MONTH = TODAY_ISO.slice(0, 7);
const CELL = { ok: 'bg-[#2f9e6b]', late: 'bg-[#e0a43a]', leave: 'bg-[#6b8fd6]', absent: 'bg-[#d64545]', off: 'bg-black/[.06]', wait: 'bg-white ring-1 ring-black/10', none: 'bg-transparent' };

export default function Attendance() {
  const { t } = useI18n();
  const access = useAccess();
  const act = useHrActions();
  const staff = useStaff();
  const att = useHr((s) => s.attendance);
  const leave = useHr((s) => s.leave);
  const holidays = useHr((s) => s.holidays);
  const [from, to] = monthRange(MONTH);
  const days = useMemo(() => Array.from({ length: +to.slice(8) }, (_, i) => `${MONTH}-${String(i + 1).padStart(2, '0')}`), [to]);
  const rows = useMemo(
    () =>
      staff.rows
        .filter((u) => u.status === 'active')
        .map((u) => {
          const cells = days.map((d) => {
            if (!isWorkDay(d, holidays)) return ['off'];
            if (d < u.joined) return ['none'];
            if (leave.some((l) => l.user === u.id && l.status === 'approved' && l.from <= d && d <= l.to)) return ['leave'];
            const r = att[`${u.id}|${d}`];
            if (r) return [r[0] > '09:00' ? 'late' : 'ok', r];
            return [d < TODAY_ISO ? 'absent' : 'wait'];
          });
          const n = (k) => cells.filter((c) => c[0] === k).length;
          return { u, cells, worked: n('ok') + n('late'), late: n('late'), leave: n('leave'), absent: n('absent') };
        })
        .sort((a, b) => b.absent - a.absent || b.late - a.late || a.u.name.localeCompare(b.u.name)),
    [staff.rows, days, att, leave, holidays],
  );
  const mine = att[`${access.me.id}|${TODAY_ISO}`];
  const canPunch = access.can('hr', 'attendance', 'create');
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('hr.attendance.eyebrow')} title={t('hr.attendance.title')} subtitle={t('hr.attendance.subtitle', { month: new Date(`${from}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }) })} />
      {canPunch && (
        <Reveal i={1} className="mt-5">
          <Card className="flex flex-wrap items-center gap-4 p-4">
            <div className="min-w-[200px] flex-1">
              <p className="text-[12px] font-semibold text-ink-4">{t('hr.attendance.today')}</p>
              <p className="mt-0.5 text-[15px] font-bold text-ink">{!mine ? t('hr.attendance.notIn') : mine[1] ? t('hr.attendance.done', { from: mine[0], to: mine[1] }) : t('hr.attendance.in', { time: mine[0] })}</p>
            </div>
            {!mine && (
              <Btn icon={LogIn} onClick={() => act.punch('in')}>
                {t('hr.attendance.checkIn')}
              </Btn>
            )}
            {mine && !mine[1] && (
              <Btn icon={LogOut} onClick={() => act.punch('out')}>
                {t('hr.attendance.checkOut')}
              </Btn>
            )}
          </Card>
        </Reveal>
      )}
      <Reveal i={2} className="mt-5 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-ink-3">
        {['ok', 'late', 'leave', 'absent'].map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <i className={cx('h-2.5 w-2.5 rounded-[3px]', CELL[k])} />
            {t(`hr.attendance.legend.${k}`)}
          </span>
        ))}
      </Reveal>
      <Reveal i={3} className="mt-3">
        <div className="overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]">
          <table className="w-full min-w-[860px] text-left text-[12.5px]">
            <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
              <tr>
                <th className="px-4 py-3">{t('hr.employees.col.name')}</th>
                <th className="px-3 py-3 text-right">{t('hr.attendance.worked')}</th>
                <th className="px-3 py-3 text-right">{t('hr.attendance.lateDays')}</th>
                <th className="px-3 py-3 text-right">{t('hr.attendance.leaveDays')}</th>
                <th className="px-3 py-3 text-right">{t('hr.attendance.absent')}</th>
                <th className="px-4 py-3">{t('hr.attendance.month')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ u, cells, worked, late, leave: lv, absent }) => (
                <tr key={u.id} className="border-t border-black/[.05] bg-white/60">
                  <td className="px-4 py-2">
                    <span className="flex items-center gap-2.5">
                      <Avatar name={u.name} size={28} />
                      <span className="font-semibold text-ink">{u.name}</span>
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right font-bold tabular-nums">{worked}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-ink-3">{late || '—'}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-ink-3">{lv || '—'}</td>
                  <td className={cx('px-3 py-2 text-right tabular-nums', absent ? 'font-bold text-[#d64545]' : 'text-ink-4')}>{absent || '—'}</td>
                  <td className="px-4 py-2">
                    <span className="flex gap-[3px]">
                      {cells.map(([k, r], i) => (
                        <i key={days[i]} title={`${days[i]}${r ? ` · ${r[0]}–${r[1] || '…'}` : ''}`} className={cx('h-4 w-[7px] rounded-[2px]', CELL[k])} />
                      ))}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Reveal>
    </div>
  );
}
