// Small building blocks shared by the admin pages.
import { ShieldCheck, ShieldOff } from 'lucide-react';
import { useMemo } from 'react';
import { MODULES } from '../../../platform/data/erp';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useStore } from '../../../platform/store';
import { Avatar, cx } from '../../../ui/ui';

export const MODULE_ICON = Object.fromEntries(MODULES.map((m) => [m.id, m.icon]));
export const MODULE_COLOR = Object.fromEntries(MODULES.map((m) => [m.id, m.color]));

/** Lookups over the ERP directory: users, departments, roles by id, plus helpers */
export function useDirectory() {
  const { fullState } = useStore();
  const { users, departments, roles, modules, security, audit, org } = fullState.erp;
  return useMemo(() => {
    const userById = Object.fromEntries(users.map((u) => [u.id, u]));
    const deptById = Object.fromEntries(departments.map((d) => [d.id, d]));
    const roleById = Object.fromEntries(roles.map((r) => [r.id, r]));
    const rolesOf = (module) => roles.filter((r) => r.module === module);
    return { users, departments, roles, modules, security, audit, org, userById, deptById, roleById, rolesOf };
  }, [users, departments, roles, modules, security, audit, org]);
}

/** can(resource, action) inside the admin module, for disabling controls */
export function useAdminCan() {
  const access = useAccess();
  return (resource, action) => access.can('admin', resource, action);
}

export function ModuleTile({ module, size = 28, className }) {
  const Icon = MODULE_ICON[module];
  const color = MODULE_COLOR[module] || '#5b6573';
  return (
    <span className={cx('inline-grid shrink-0 place-items-center rounded-[9px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25)]', className)} style={{ width: size, height: size, background: `linear-gradient(160deg, ${color}, color-mix(in srgb, ${color} 72%, black))` }}>
      {Icon && <Icon size={Math.round(size * 0.52)} strokeWidth={2.2} />}
    </span>
  );
}

export function StatusBadge({ status }) {
  const { t } = useI18n();
  const cls = { active: 'bg-brand-50 text-brand-700', invited: 'bg-[#eaf0fd] text-[#4361c9]', suspended: 'bg-[#fdecec] text-[#c43d3d]' }[status] || 'bg-[#eef0ef] text-ink-3';
  const dot = { active: 'bg-brand-500', invited: 'bg-[#5b7be0]', suspended: 'bg-[#d24545]' }[status] || 'bg-ink-4';
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-[3px] text-[11px] font-semibold', cls)}>
      <span className={cx('h-1.5 w-1.5 rounded-full', dot)} />
      {t(`admin.status.${status}`)}
    </span>
  );
}

export function MfaBadge({ on }) {
  const { t } = useI18n();
  const Icon = on ? ShieldCheck : ShieldOff;
  return (
    <span className={cx('inline-flex items-center gap-1 whitespace-nowrap text-[11.5px] font-medium', on ? 'text-brand-700' : 'text-[#b9741a]')}>
      <Icon size={13} strokeWidth={2.2} /> {t(on ? 'admin.mfa.on' : 'admin.mfa.off')}
    </span>
  );
}

export function UserCell({ user, sub, size = 34 }) {
  if (!user) return null;
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar name={user.name} size={size} me={user.id === 'ava'} />
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-semibold text-ink">{user.name}</span>
        <span className="block truncate text-[11.5px] text-ink-4">{sub ?? user.email}</span>
      </span>
    </span>
  );
}

export function ScopeBadge({ scope }) {
  const { t } = useI18n();
  const cls = { own: 'bg-[#eef0ef] text-ink-3', team: 'bg-[#eaf0fd] text-[#4361c9]', department: 'bg-[#f2ecfc] text-[#7c4dc9]', all: 'bg-brand-50 text-brand-700' }[scope] || 'bg-[#eef0ef] text-ink-3';
  return <span className={cx('inline-flex items-center whitespace-nowrap rounded-md px-2 py-[3px] text-[11px] font-semibold', cls)}>{t(`common.scope.${scope}`)}</span>;
}
