import { ArrowRight, ChevronRight, CircleCheck, Gauge, KeyRound, MailWarning, ShieldCheck, ShieldOff, UserRoundX, Users } from 'lucide-react';
import { motion } from 'framer-motion';
import { useMemo } from 'react';
import { ActorAvatar, AuditSentence, useAuditFormat } from '../../components/admin/audit/format';
import { ModuleTile, useDirectory } from '../../components/admin/common';
import { seatTone, useSeats } from '../../components/admin/modules/seats';
import { mfaReach } from '../../components/admin/security/policy';
import { Btn, Card, CardTitle, EASE, PageHeader, Pill, Reveal, cx } from '../../components/ui';
import { useI18n } from '../../i18n';
import { demoNow } from '../../lib/messaging';
import { useAccess } from '../../store';

const STALE_INVITE = 3 * 864e5;
// when the invite went out: an explicit timestamp if the Users page stored one, else the record's date
const invitedAt = (u) => u.invitedAt ?? (u.joined ? new Date(`${u.joined}T00:00:00`).getTime() : null);
const PAGE_RESOURCE = { admin: 'users', 'admin-users': 'users', 'admin-org': 'org', 'admin-roles': 'roles', 'admin-modules': 'modules', 'admin-security': 'security', 'admin-audit': 'audit' };

function Bar({ value, color = 'rgb(var(--b-500))', className }) {
  return (
    <div className={cx('h-[6px] overflow-hidden rounded-full bg-[#e6eae8]', className)}>
      <motion.div className="h-full rounded-full" style={{ background: color }} initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(100, value))}%` }} transition={{ duration: 0.9, ease: EASE, delay: 0.2 }} />
    </div>
  );
}

function Tile({ icon: Icon, label, value, unit, sub, bar, barColor, onClick }) {
  const body = (
    <>
      <span className="flex items-center gap-2 text-[12px] font-medium text-ink-3">
        <span className="grid h-[18px] w-[18px] place-items-center rounded-md bg-brand-100/70 text-brand-700">
          <Icon size={11} strokeWidth={2.6} />
        </span>
        <span className="truncate">{label}</span>
      </span>
      <span className="mt-[11px] flex items-baseline gap-1.5">
        <span className="text-[22px] font-bold leading-none tracking-[-0.03em] text-ink tabular-nums min-[480px]:text-[27px]">{value}</span>
        {unit && <span className="truncate text-[11.5px] font-medium text-ink-4">{unit}</span>}
      </span>
      {bar != null && <Bar value={bar} color={barColor} className="mt-3" />}
      <span className={cx('block truncate text-[11.5px] text-ink-4', bar != null ? 'mt-2' : 'mt-[14px]')}>{sub}</span>
    </>
  );
  const cls = 'flex w-full flex-col items-stretch justify-start rounded-card bg-soft p-[14px] text-left ring-1 ring-black/[.035] transition-shadow min-[480px]:p-[18px]';
  return onClick ? (
    <button type="button" onClick={onClick} className={cx(cls, 'hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300')}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

const TONE = {
  red: 'bg-[#fdecec] text-[#d24545]',
  amber: 'bg-[#fdf3dc] text-[#b97c0c]',
  blue: 'bg-[#eaf0fd] text-[#4361c9]',
};

export default function AdminOverview({ onNavigate }) {
  const { t, fmt } = useI18n();
  const dir = useDirectory();
  const access = useAccess();
  const seats = useSeats();
  const f = useAuditFormat();
  const { users, roles, security, org, modules, audit } = dir;
  const canOpen = (page) => access.can('admin', PAGE_RESOURCE[page] || 'users', 'view');
  const go = (page, params) => (canOpen(page) ? () => onNavigate(page, params) : undefined);
  const now = demoNow();

  const people = useMemo(() => {
    const by = (s) => users.filter((u) => u.status === s);
    const active = by('active');
    return { total: users.length, active, invited: by('invited'), suspended: by('suspended'), mfaOn: active.filter((u) => u.mfa).length };
  }, [users]);
  const mfaPct = people.active.length ? Math.round((people.mfaOn / people.active.length) * 100) : 0;
  const policy = security.mfa?.policy || 'optional';

  const names = (list, max = 3) => {
    const shown = list.slice(0, max).map((u) => u.name);
    return list.length > max ? `${shown.join(', ')} ${t('adminOverview.attention.more', { count: list.length - max })}` : shown.join(', ');
  };

  const attention = useMemo(() => {
    const out = [];
    const reach = mfaReach(policy, users, roles);
    if (policy !== 'optional' && reach.blocked.length)
      out.push({ id: 'mfa', tone: 'red', icon: ShieldOff, title: t('adminOverview.attention.mfa.title', { count: reach.blocked.length }), text: t(`adminOverview.attention.mfa.${policy}`, { names: names(reach.blocked) }), page: 'admin-users', params: { filter: 'mfa-off' } });
    const stale = people.invited.filter((u) => invitedAt(u) != null && now - invitedAt(u) > STALE_INVITE);
    if (stale.length) out.push({ id: 'invites', tone: 'amber', icon: MailWarning, title: t('adminOverview.attention.invites.title', { count: stale.length }), text: t('adminOverview.attention.invites.text', { names: names(stale) }), page: 'admin-users', params: { filter: 'invited' } });
    const holding = people.suspended.filter((u) => Object.values(u.access || {}).some(Boolean));
    if (holding.length) out.push({ id: 'suspended', tone: 'amber', icon: UserRoundX, title: t('adminOverview.attention.suspended.title', { count: holding.length }), text: t('adminOverview.attention.suspended.text', { names: names(holding) }), page: 'admin-users', params: { filter: 'suspended' } });
    for (const m of modules) {
      const s = seats.by[m.id];
      if (!m.enabled || !s?.near) continue;
      const label = t(`admin.modules.${m.id}`);
      out.push({ id: `seats-${m.id}`, tone: s.over ? 'red' : 'amber', icon: Gauge, title: t(s.over ? 'adminOverview.attention.seats.over' : 'adminOverview.attention.seats.near', { module: label, pct: s.pct }), text: t('adminOverview.attention.seats.text', { used: s.used, licensed: s.licensed }), page: 'admin-modules' });
    }
    const sso = security.sso || {};
    if (!sso.enabled) out.push({ id: 'sso', tone: 'blue', icon: KeyRound, title: t('adminOverview.attention.sso.off'), text: t('adminOverview.attention.sso.offText'), page: 'admin-security' });
    else if (!sso.enforce) out.push({ id: 'sso', tone: 'blue', icon: KeyRound, title: t('adminOverview.attention.sso.notEnforced'), text: t('adminOverview.attention.sso.notEnforcedText', { provider: t(`adminSecurity.sso.providers.${sso.provider || 'google'}`) }), page: 'admin-security' });
    const rank = { red: 0, amber: 1, blue: 2 };
    return out.sort((a, b) => rank[a.tone] - rank[b.tone]);
  }, [policy, users, roles, people, modules, seats, security, t, Math.floor(now / 60e3)]); // eslint-disable-line react-hooks/exhaustive-deps

  const staleCount = people.invited.filter((u) => invitedAt(u) != null && now - invitedAt(u) > STALE_INVITE).length;
  const recent = useMemo(() => [...audit].sort((a, b) => b.at - a.at).slice(0, 8), [audit]);
  const enabledCount = modules.filter((m) => m.enabled).length;

  return (
    <div className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('admin.eyebrow')}
        title={t('adminOverview.title')}
        subtitle={t('adminOverview.subtitle', { org: org.name, domain: org.domain })}
        actions={
          <Pill tone="green" className="!px-2.5 !py-1 !text-[12px]">
            <ShieldCheck size={13} strokeWidth={2.4} /> {t('adminOverview.plan', { plan: org.plan })}
          </Pill>
        }
      />

      <Reveal i={1} className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-4">
        <Tile icon={Users} label={t('adminOverview.kpi.people')} value={people.active.length} unit={t('adminOverview.kpi.peopleOf', { total: people.total })} sub={t('adminOverview.kpi.peopleSub', { invited: people.invited.length, suspended: people.suspended.length })} onClick={go('admin-users')} />
        <Tile
          icon={MailWarning}
          label={t('adminOverview.kpi.invites')}
          value={people.invited.length}
          sub={!people.invited.length ? t('adminOverview.kpi.invitesNone') : staleCount ? t('adminOverview.kpi.invitesSub', { count: staleCount }) : t('adminOverview.kpi.invitesFresh')}
          onClick={go('admin-users', { filter: 'invited' })}
        />
        <Tile icon={ShieldCheck} label={t('adminOverview.kpi.mfa')} value={`${mfaPct}%`} bar={mfaPct} barColor={mfaPct < 80 ? '#e3a13b' : undefined} sub={t('adminOverview.kpi.mfaSub', { policy: t(`adminSecurity.mfa.policies.${policy}`) })} onClick={go('admin-security')} />
        <Tile
          icon={Gauge}
          label={t('adminOverview.kpi.seats')}
          value={fmt.number(seats.totals.used)}
          unit={t('adminOverview.kpi.seatsOf', { total: fmt.number(seats.totals.total) })}
          bar={seats.totals.pct}
          sub={t('adminOverview.kpi.seatsSub', { count: seats.totals.modules })}
          onClick={go('admin-modules')}
        />
      </Reveal>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <Reveal i={2}>
            <Card className="p-5">
              <CardTitle title={t('adminOverview.attention.title')} subtitle={t('adminOverview.attention.subtitle')} right={attention.length ? <Pill tone={attention.some((a) => a.tone === 'red') ? 'red' : 'amber'}>{attention.length}</Pill> : null} />
              {attention.length === 0 ? (
                <div className="mt-4 flex items-center gap-3 rounded-2xl bg-brand-50/70 px-4 py-3.5 ring-1 ring-brand-100">
                  <CircleCheck size={18} className="shrink-0 text-brand-600" />
                  <span>
                    <span className="block text-[13px] font-semibold text-ink">{t('adminOverview.attention.clear')}</span>
                    <span className="block text-[12px] text-ink-3">{t('adminOverview.attention.clearText')}</span>
                  </span>
                </div>
              ) : (
                <ul className="mt-3 space-y-1.5">
                  {attention.map((a) => {
                    const Icon = a.icon;
                    const onClick = go(a.page, a.params);
                    const inner = (
                      <>
                        <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-xl', TONE[a.tone])}>
                          <Icon size={16} strokeWidth={2.2} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] font-semibold leading-snug text-ink">{a.title}</span>
                          <span className="mt-0.5 block text-[12px] leading-snug text-ink-3">{a.text}</span>
                        </span>
                        {onClick && <ChevronRight size={16} className="shrink-0 text-ink-4 transition group-hover:translate-x-0.5 group-hover:text-ink-2" />}
                      </>
                    );
                    return (
                      <li key={a.id}>
                        {onClick ? (
                          <button type="button" onClick={onClick} className="group flex w-full items-center gap-3 rounded-2xl bg-white/60 px-3 py-2.5 text-left ring-1 ring-black/[.04] transition hover:bg-white hover:shadow-card">
                            {inner}
                          </button>
                        ) : (
                          <div className="flex items-center gap-3 rounded-2xl bg-white/60 px-3 py-2.5 ring-1 ring-black/[.04]">{inner}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </Reveal>

          <Reveal i={3}>
            <Card className="p-5">
              <CardTitle
                title={t('adminOverview.activity.title')}
                subtitle={t('adminOverview.activity.subtitle', { count: recent.length })}
                right={
                  canOpen('admin-audit') && (
                    <Btn variant="soft" onClick={() => onNavigate('admin-audit')} className="hidden sm:inline-flex">
                      {t('adminOverview.activity.viewAll')} <ArrowRight size={14} strokeWidth={2.4} />
                    </Btn>
                  )
                }
              />
              {recent.length === 0 ? (
                <p className="mt-4 text-[12.5px] text-ink-4">{t('adminOverview.activity.empty')}</p>
              ) : (
                <ul className="mt-3 divide-y divide-black/[.05]">
                  {recent.map((e) => {
                    const meta = f.meta(e);
                    return (
                      <li key={e.id} className="flex items-start gap-3 py-2.5">
                        <ActorAvatar id={e.actor} size={30} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[12.5px] leading-snug">
                            <AuditSentence entry={e} onNavigate={onNavigate} />
                          </span>
                          <span className="mt-0.5 block truncate text-[11.5px] text-ink-4">{[fmt.relative(e.at - now), meta].filter(Boolean).join(' · ')}</span>
                        </span>
                        <ModuleTile module={e.module} size={20} className="mt-0.5 !rounded-[6px]" />
                      </li>
                    );
                  })}
                </ul>
              )}
              {canOpen('admin-audit') && (
                <Btn variant="soft" onClick={() => onNavigate('admin-audit')} className="mt-3 w-full sm:hidden">
                  {t('adminOverview.activity.viewAll')} <ArrowRight size={14} strokeWidth={2.4} />
                </Btn>
              )}
            </Card>
          </Reveal>
        </div>

        <Reveal i={3} className="min-w-0">
          <Card className="p-5">
            <CardTitle
              title={t('adminOverview.modules.title')}
              subtitle={t('adminOverview.modules.subtitle', { enabled: enabledCount, total: modules.length })}
              right={
                canOpen('admin-modules') && (
                  <Btn variant="soft" onClick={() => onNavigate('admin-modules')}>
                    {t('adminOverview.modules.manage')} <ArrowRight size={14} strokeWidth={2.4} />
                  </Btn>
                )
              }
            />
            <ul className="mt-3 divide-y divide-black/[.05]">
              {modules.map((m) => {
                const s = seats.by[m.id];
                return (
                  <li key={m.id} className={cx('flex items-center gap-3 py-2.5', !m.enabled && 'opacity-60')}>
                    <ModuleTile module={m.id} size={32} className={!m.enabled ? 'saturate-0' : ''} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-[13px] font-semibold text-ink">{t(`admin.modules.${m.id}`)}</span>
                          {!m.enabled && <Pill tone="grey">{t('adminOverview.modules.disabled')}</Pill>}
                        </span>
                        <span className={cx('shrink-0 text-[12px] font-bold tabular-nums', s.over ? 'text-[#c43d3d]' : s.near ? 'text-[#b97c0c]' : 'text-ink-2')}>
                          {s.licensed == null ? '' : t('adminOverview.modules.seats', { used: fmt.number(s.used), licensed: fmt.number(s.licensed) })}
                        </span>
                      </span>
                      {s.licensed == null ? (
                        <span className="mt-0.5 block text-[11.5px] text-ink-4">{t('adminOverview.modules.included', { count: s.used })}</span>
                      ) : (
                        <Bar value={s.pct} color={seatTone(s)} className="mt-1.5" />
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
        </Reveal>
      </div>
    </div>
  );
}
