// Access review: a control page for the people who answer for who can do what.
import { Crown, ShieldAlert, ShieldOff, Swords, TimerOff, Users } from 'lucide-react';
import { useMemo } from 'react';
import { demoNow } from '../../../platform/clock';
import { MODULES } from '../../../platform/data/erp';
import { useI18n } from '../../../platform/i18n';
import Kpi from '../../../ui/Kpi';
import { ExportBtn, RankList } from '../../../ui/reportKit';
import { Card, CardTitle, PageHeader, Pill, Reveal } from '../../../ui/ui';
import { accessReview } from '../accessReview';
import { ModuleTile, useAdminCan, useDirectory } from '../components/common';
import '../messages.more';

export default function Access({ onNavigate }) {
  const { t } = useI18n();
  const dir = useDirectory();
  const can = useAdminCan();
  const r = useMemo(() => accessReview({ users: dir.users, roles: dir.roles, modules: dir.modules, now: demoNow() }), [dir.users, dir.roles, dir.modules]);
  const who = (id) => dir.userById[id]?.name || id;
  const open = (id) => onNavigate('admin-users', { user: id });
  const roleName = (id) => dir.roleById[id]?.name || id;
  const moduleName = (id) => MODULES.find((m) => m.id === id)?.name || id;
  const conflicts = (id) => r.sod.filter((x) => x.user === id).map((x) => t(`adminAccess.rule.${x.rule}`)).join('; ');
  const priv = new Set(r.noMfaPrivileged);
  const person = (id, right, key = id) => (
    <button key={key} type="button" onClick={() => open(id)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white">
      <span className="min-w-0 flex-1 text-[12.5px]"><b className="block truncate text-ink">{who(id)}</b><span className="block truncate text-ink-4">{dir.userById[id]?.title || ''}</span></span>
      {right}
    </button>
  );
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('adminAccess.eyebrow')}
        title={t('adminAccess.title')}
        subtitle={t('adminAccess.subtitle')}
        actions={can('access', 'export') && (
          <ExportBtn
            filename="access-matrix.csv"
            rows={dir.users}
            columns={[
              { label: t('adminAccess.matrix.person'), get: (u) => u.name },
              { label: t('adminAccess.matrix.email'), get: (u) => u.email },
              { label: t('adminAccess.matrix.department'), get: (u) => dir.deptById[u.dept]?.name || '' },
              { label: t('adminAccess.matrix.status'), get: (u) => t(`admin.status.${u.status}`) },
              { label: t('adminAccess.matrix.mfa'), get: (u) => t(u.mfa ? 'adminAccess.mfaOn' : 'adminAccess.mfaOff') },
              { label: t('adminAccess.matrix.lastActive'), get: (u) => (u.lastActive ? new Date(u.lastActive).toISOString().slice(0, 10) : '') },
              ...dir.modules.filter((m) => m.enabled).map((m) => ({ label: moduleName(m.id), get: (u) => (dir.roleById[u.access?.[m.id]] ? roleName(u.access[m.id]) : '') })),
              { label: t('adminAccess.matrix.conflicts'), get: (u) => conflicts(u.id) },
            ]}
          />
        )}
      />
      <Reveal i={1} className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi icon={Users} label={t('adminAccess.kPeople')} value={r.status.active} unit={t('adminAccess.invitedSuspended', { i: r.status.invited, s: r.status.suspended })} />
        <Kpi icon={ShieldOff} label={t('adminAccess.kNoMfa')} value={r.noMfa.length} unit={t('adminAccess.privilegedN', { n: r.noMfaPrivileged.length })} down={r.noMfaPrivileged.length > 0} />
        <Kpi icon={TimerOff} label={t('adminAccess.kInactive')} value={r.inactive.length} unit={t('adminAccess.over60')} down={r.inactive.length > 0} />
        <Kpi icon={Swords} label={t('adminAccess.kSod')} value={r.sod.length} unit={t('adminAccess.peopleN', { n: r.sodUsers })} down={r.sod.length > 0} />
        <Kpi icon={ShieldAlert} label={t('adminAccess.kSeats')} value={r.seatsOver} down={r.seatsOver > 0} />
        <Kpi icon={Crown} label={t('adminAccess.kAdmins')} value={r.admins.length} />
      </Reveal>
      <Reveal i={2} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('adminAccess.sodTitle')} subtitle={t('adminAccess.sodHint')} />
          <div className="mt-2 space-y-1">
            {r.sod.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('adminAccess.noSod')}</p>}
            {r.sod.map((x) => person(x.user, <Pill tone="red">{t(`adminAccess.rule.${x.rule}`)}</Pill>, `${x.user}-${x.rule}`))}
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('adminAccess.seatsTitle')} subtitle={t('adminAccess.seatsHint')} />
          <div className="mt-3">
            <RankList
              items={r.seats.map((s) => ({ key: s.module, label: moduleName(s.module), value: s.seats > 0 ? s.used / s.seats : 0, right: s.seats > 0 ? t('adminAccess.seatOf', { used: s.used, seats: s.seats }) : `${s.used} · ${t('adminAccess.unlimited')}` }))}
              empty={t('rk.noData')}
            />
          </div>
          <p className="mb-1 mt-5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('adminAccess.holdersTitle')}</p>
          <RankList items={r.holders.slice(0, 6).map((h) => ({ key: h.role, label: `${roleName(h.role)} · ${moduleName(h.module)}`, value: h.count, right: String(h.count) }))} empty={t('rk.noData')} />
        </Card>
      </Reveal>
      <Reveal i={3} className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('adminAccess.mfaTitle')} subtitle={t('adminAccess.mfaHint')} />
          <div className="mt-2 space-y-1">
            {r.noMfa.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('adminAccess.noMfa')}</p>}
            {[...r.noMfa].sort((a, b) => priv.has(b) - priv.has(a)).slice(0, 10).map((id) => person(id, priv.has(id) ? <Pill tone="amber">{t('adminAccess.privileged')}</Pill> : null))}
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('adminAccess.inactiveTitle')} subtitle={t('adminAccess.inactiveHint')} />
          <div className="mt-2 space-y-1">
            {r.inactive.length === 0 && <p className="rounded-xl bg-white px-3 py-4 text-center text-[12.5px] text-ink-3">{t('adminAccess.noInactive')}</p>}
            {r.inactive.slice(0, 10).map((x) => person(x.user, <Pill tone="grey">{t('adminAccess.daysN', { n: x.days })}</Pill>))}
          </div>
        </Card>
      </Reveal>
    </div>
  );
}
