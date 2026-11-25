import { Users } from 'lucide-react';
import { useI18n } from '../../../../platform/i18n';
import { Pill, cx } from '../../../../ui/ui';
import { ScopeBadge } from '../common';

/** Roles of one module. A vertical list beside the editor on wide screens, a swipeable row above it otherwise. */
export default function RoleList({ module, roles, selected, onSelect, membersOf }) {
  const { t } = useI18n();
  return (
    <div className="scroll-x -mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5 xl:mx-0 xl:overflow-visible xl:px-0">
      <ul aria-label={t('adminRoles.rolesLabel', { module: t(`admin.modules.${module}`) })} className="flex gap-2 pb-1 xl:flex-col xl:gap-1 xl:rounded-card xl:bg-soft xl:p-1.5 xl:pb-1.5 xl:ring-1 xl:ring-black/[.035]">
        {roles.map((r) => {
          const on = r.id === selected;
          const n = membersOf(r.id).length;
          return (
            <li key={r.id} className="w-[228px] shrink-0 xl:w-auto">
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onSelect(r.id)}
                className={cx(
                  'block h-full w-full rounded-2xl px-3.5 py-3 text-left outline-none transition focus-visible:ring-2 focus-visible:ring-brand-300',
                  on ? 'bg-white shadow-card ring-1 ring-black/[.06]' : 'bg-soft ring-1 ring-black/[.035] hover:bg-white/80 xl:bg-transparent xl:ring-0',
                )}
              >
                <span className="flex items-start justify-between gap-2">
                  <span className={cx('min-w-0 truncate text-[13px] font-semibold', on ? 'text-ink' : 'text-ink-2')}>{r.name}</span>
                  <Pill tone={r.builtIn ? 'grey' : 'violet'} className="shrink-0">
                    {t(r.builtIn ? 'admin.builtIn' : 'admin.custom')}
                  </Pill>
                </span>
                <span className="mt-2 flex items-center gap-2 text-[11.5px] text-ink-4">
                  <span className="flex items-center gap-1 whitespace-nowrap">
                    <Users size={12} /> {t('adminRoles.members', { count: n })}
                  </span>
                  {module !== 'admin' && <ScopeBadge scope={r.scope} />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
