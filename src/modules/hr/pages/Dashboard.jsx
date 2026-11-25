import { CalendarClock, CalendarOff, FileWarning, Users, Wallet } from 'lucide-react';
import { useMemo } from 'react';
import { TODAY_ISO, fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useApprovals } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { Avatar, Btn, Card, CardTitle, PageHeader, Pill, Reveal } from '../../../ui/ui';
import { runTotals, useBalance, useHr, useStaff } from '../store';

const addDays = (iso, n) => new Date(new Date(`${iso}T00:00:00Z`).getTime() + n * 864e5).toISOString().slice(0, 10);
const vnd = (n) => `${Math.round(n).toLocaleString('vi-VN')} ₫`;

export default function Dashboard({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const staff = useStaff();
  const approvals = useApprovals();
  const leave = useHr((s) => s.leave);
  const runs = useHr((s) => s.runs);
  const bal = useBalance(access.me.id);
  const hrEdit = access.can('hr', 'employees', 'edit');
  const m = useMemo(() => {
    const active = staff.rows.filter((u) => u.status === 'active');
    const mine = leave.filter((l) => l.status === 'approved' && (!staff.ids || staff.ids.has(l.user)));
    const today = mine.filter((l) => l.from <= TODAY_ISO && TODAY_ISO <= l.to);
    const soon = mine.filter((l) => l.to >= TODAY_ISO && l.from <= addDays(TODAY_ISO, 14)).sort((a, b) => a.from.localeCompare(b.from));
    const renew = active.filter((u) => u.profile.contractEnd && u.profile.contract !== 'indefinite' && u.profile.contractEnd <= addDays(TODAY_ISO, 75)).sort((a, b) => a.profile.contractEnd.localeCompare(b.profile.contractEnd));
    const hires = active.filter((u) => u.joined >= addDays(TODAY_ISO, -90));
    return { active, today, soon, renew, hires };
  }, [staff.rows, staff.ids, leave]);
  const waiting = approvals.waiting.filter((a) => a.module === 'hr');
  const last = [...runs].sort((a, b) => b.month.localeCompare(a.month))[0];
  const lt = last && runTotals(last);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('hr.dashboard.eyebrow')} title={t('hr.dashboard.title')} subtitle={t('hr.dashboard.subtitle', { count: m.active.length, out: m.today.length })} />
      <Reveal i={1} className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Users} label={t('hr.dashboard.kPeople')} value={m.active.length} />
        <Kpi icon={CalendarOff} label={t('hr.dashboard.kOut')} value={m.today.length} />
        <Kpi icon={CalendarClock} label={t('hr.dashboard.kWaiting')} value={waiting.length} />
        <Kpi icon={FileWarning} label={hrEdit ? t('hr.dashboard.kRenew') : t('hr.dashboard.kBalance')} value={hrEdit ? m.renew.length : bal.left} />
      </Reveal>
      <Reveal i={2} className="mt-5 grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-5">
          <Card className="p-5">
            <CardTitle title={t('hr.dashboard.approve')} subtitle={t('hr.dashboard.approveSub')} />
            <div className="mt-2 space-y-1.5">
              {waiting.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('hr.dashboard.approveEmpty')}</p>}
              {waiting.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-black/[.04]">
                  <span className="min-w-[160px] flex-1 text-[12.5px]">
                    <b className="text-ink">{a.title}</b>
                    <span className="block text-[11px] text-ink-4">{a.detail}</span>
                  </span>
                  <Btn variant="soft" onClick={() => onNavigate(a.ref.page, a.ref.params)}>
                    {t('hr.dashboard.review')}
                  </Btn>
                </div>
              ))}
            </div>
          </Card>
          <Card className="p-5">
            <CardTitle title={t('hr.dashboard.outSoon')} />
            <div className="mt-2 space-y-1">
              {m.soon.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('hr.dashboard.outEmpty')}</p>}
              {m.soon.map((l) => (
                <div key={l.id} className="flex items-center gap-3 rounded-xl px-2 py-1.5 text-[12.5px]">
                  <Avatar name={personById(l.user)?.name || l.user} size={28} />
                  <span className="min-w-0 flex-1">
                    <b className="text-ink">{personById(l.user)?.name}</b>
                    <span className="block text-[11px] text-ink-4">
                      {t(`hr.leaveType.${l.type}`)} · {fmtDay(l.from)}
                      {l.to !== l.from && ` → ${fmtDay(l.to)}`}
                    </span>
                  </span>
                  {l.from <= TODAY_ISO && <Pill tone="blue">{t('hr.dashboard.today')}</Pill>}
                </div>
              ))}
            </div>
          </Card>
        </div>
        <div className="space-y-5">
          {hrEdit && (
            <Card className="p-5">
              <CardTitle title={t('hr.dashboard.renew')} />
              <div className="mt-2 space-y-1">
                {m.renew.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('hr.dashboard.renewEmpty')}</p>}
                {m.renew.map((u) => (
                  <button key={u.id} type="button" onClick={() => onNavigate('hr-employees', { employee: u.id })} className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left text-[12.5px] hover:bg-white">
                    <span className="min-w-0 flex-1">
                      <b className="text-ink">{u.name}</b>
                      <span className="block text-[11px] text-ink-4">{t(`hr.contract.${u.profile.contract}`)}</span>
                    </span>
                    <span className="font-semibold text-[#c2410c]">{fmtDay(u.profile.contractEnd)}</span>
                  </button>
                ))}
              </div>
            </Card>
          )}
          {access.can('hr', 'payroll', 'edit') && last && (
            <Card className="p-5">
              <CardTitle title={t('hr.dashboard.payroll')} />
              <button type="button" onClick={() => onNavigate('hr-payroll', { run: last.id })} className="mt-2 flex w-full items-center gap-3 rounded-xl bg-white px-3 py-3 text-left ring-1 ring-black/[.04] hover:ring-brand-200">
                <Wallet size={18} className="text-ink-3" />
                <span className="flex-1 text-[12.5px]">
                  <b className="block text-ink">{last.month}</b>
                  <span className="text-ink-4">{t(`hr.runStatus.${last.status}`)} · {t('hr.payroll.people', { count: lt.count })}</span>
                </span>
                <span className="text-[13px] font-bold tabular-nums">{vnd(lt.net)}</span>
              </button>
            </Card>
          )}
          <Card className="p-5">
            <CardTitle title={t('hr.dashboard.hires')} />
            <div className="mt-2 space-y-1">
              {m.hires.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('hr.dashboard.hiresEmpty')}</p>}
              {m.hires.map((u) => (
                <div key={u.id} className="flex items-center gap-3 px-2 py-1.5 text-[12.5px]">
                  <Avatar name={u.name} size={28} />
                  <span className="flex-1">
                    <b className="text-ink">{u.name}</b>
                    <span className="block text-[11px] text-ink-4">{u.title}</span>
                  </span>
                  <span className="text-ink-3">{fmtDay(u.joined)}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </Reveal>
    </div>
  );
}
