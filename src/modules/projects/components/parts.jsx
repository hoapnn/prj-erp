// Small pieces shared by the Projects pages: progress bar, health pill, people with access to Projects.
import { useMemo } from 'react';
import { useI18n } from '../../../platform/i18n';
import { useStore as usePlatform } from '../../../platform/store';
import { Pill, cx } from '../../../ui/ui';
import { HEALTH } from '../store';

export function Bar({ value, tone = 'brand', className, label }) {
  const pct = Math.max(0, Math.min(1, value || 0)) * 100;
  const color = tone === 'red' ? 'bg-[#d64545]' : tone === 'amber' ? 'bg-[#e0a22b]' : 'bg-brand-500';
  return (
    <div className={cx('h-[6px] w-full overflow-hidden rounded-full bg-black/[.06]', className)} role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx('h-full rounded-full transition-[width] duration-500', color)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function HealthPill({ health }) {
  const { t } = useI18n();
  const [label, tone] = HEALTH[health] || HEALTH.ok;
  return <Pill tone={tone}>{t(label)}</Pill>;
}

/** Active people of the organization who have a role in Projects */
export function usePeople() {
  const { state } = usePlatform();
  const users = state.erp.users;
  return useMemo(() => users.filter((u) => u.status !== 'suspended' && u.access?.projects).sort((a, b) => a.name.localeCompare(b.name)), [users]);
}
export const pct = (v) => `${Math.round((v || 0) * 100)}%`;
