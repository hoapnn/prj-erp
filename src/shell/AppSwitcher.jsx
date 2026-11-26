import { ArrowRight, Building, Check, House, LayoutGrid, Lock, ServerCog, UserRound } from 'lucide-react';
import { useState } from 'react';
import { MODULES } from '../platform/data/erp';
import { useI18n } from '../platform/i18n';
import { getModule } from '../platform/registry';
import { moduleOf } from '../platform/router';
import { useAccess, useStore } from '../platform/store';
import { Popover, cx } from '../ui/ui';

const ICONS = Object.fromEntries(MODULES.map((m) => [m.id, m.icon]));

const Tile = ({ icon: Icon, color, label, note, current, disabled, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-current={current ? 'true' : undefined}
    className={cx('relative flex min-h-[88px] flex-col items-center justify-start gap-1.5 rounded-2xl px-1.5 pb-2 pt-3 text-center transition', current ? 'bg-brand-50 ring-1 ring-brand-200' : disabled ? 'cursor-not-allowed opacity-50' : 'hover:bg-soft')}
  >
    <span className="grid h-10 w-10 place-items-center rounded-[12px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25),0_6px_14px_-8px_rgba(0,0,0,.5)]" style={{ background: `linear-gradient(160deg, ${color}, color-mix(in srgb, ${color} 72%, black))` }}>
      {Icon && <Icon size={18} strokeWidth={2.1} />}
    </span>
    <span className="text-[11.5px] font-semibold leading-tight text-ink">{label}</span>
    {note && (
      <span className={cx('flex items-center gap-0.5 text-[10px] font-medium', current ? 'text-brand-700' : 'text-ink-4')}>
        {current ? <Check size={10} strokeWidth={3} /> : disabled ? <Lock size={9} strokeWidth={2.6} /> : null}
        {note}
      </span>
    )}
  </button>
);

/**
 * Google-style app launcher: the person's apps first (modules licensed to the tenant that their roles open),
 * then what the organization doesn't have yet. Modules without a registered manifest are "coming soon".
 */
export function AppSwitcherPanel({ page, onNavigate, onDone }) {
  const { t } = useI18n();
  const { state } = useStore();
  const access = useAccess();
  const current = moduleOf(page);
  const mods = state.erp.modules;
  const go = (target) => {
    onDone?.();
    onNavigate(target);
  };
  const name = (m) => (t(`shell.appNames.${m.id}`) !== `shell.appNames.${m.id}` ? t(`shell.appNames.${m.id}`) : m.name);
  const mine = mods.filter((m) => m.enabled && access.role(m.id));
  const rest = mods.filter((m) => !mine.includes(m));
  const tile = (m) => {
    const built = getModule(m.id);
    const usable = mine.includes(m) && built;
    const note = m.id === current ? t('shell.apps.current') : !m.licensed ? t('shell.apps.notLicensed') : !m.enabled ? t('shell.apps.disabled') : !access.role(m.id) ? t('shell.apps.noAccess') : !built ? t('shell.apps.soon') : null;
    return <Tile key={m.id} icon={ICONS[m.id]} color={m.color} label={name(m)} note={note} current={m.id === current} disabled={!usable} onClick={() => usable && go(m.id === current ? page : built.home)} />;
  };

  return (
    <div className="w-[min(348px,calc(100vw-24px))] p-1.5">
      <div className="grid grid-cols-3 gap-1">
        <Tile icon={House} color="#4b47b8" label={t('shell.apps.home')} current={page === 'home'} note={page === 'home' ? t('shell.apps.current') : null} onClick={() => go('home')} />
        {mine.map(tile)}
        {access.operator && <Tile icon={ServerCog} color="#22324a" label={t('shell.apps.console')} current={page === 'console'} note={page === 'console' ? t('shell.apps.current') : null} onClick={() => go('console')} />}
        {access.role('portal') && getModule('portal') && <Tile icon={Building} color="#1d4f6e" label={t('shell.apps.portal')} current={current === 'portal'} note={current === 'portal' ? t('shell.apps.current') : null} onClick={() => go(current === 'portal' ? page : 'portal')} />}
      </div>
      {rest.length > 0 && (
        <>
          <p className="px-2.5 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wide text-ink-4">{t('shell.apps.more')}</p>
          <div className="grid grid-cols-3 gap-1">{rest.map(tile)}</div>
        </>
      )}
      <div className="mt-1.5 flex flex-col border-t border-black/[.05] pt-1.5">
        <button type="button" onClick={() => go('account')} className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[12px] font-semibold text-ink-2 hover:bg-soft">
          <span className="flex items-center gap-2">
            <UserRound size={14} /> {t('shell.apps.account')}
          </span>
          <ArrowRight size={13} />
        </button>
        {access.can('admin', 'modules', 'view') && (
          <button type="button" onClick={() => go('admin-modules')} className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[12px] font-semibold text-brand-700 hover:bg-brand-50">
            {t('shell.apps.manage')} <ArrowRight size={13} />
          </button>
        )}
      </div>
    </div>
  );
}

/** The waffle button that opens the launcher; modules place it in their own top bar (slots.waffle). */
export function Waffle({ page, onNavigate }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        data-pop-trigger
        onClick={() => setOpen((v) => !v)}
        aria-label={t('shell.apps.title')}
        aria-expanded={open}
        className="grid h-[34px] w-[34px] place-items-center rounded-full bg-white text-ink-2 shadow-[0_1px_2px_rgba(16,24,20,.05),0_4px_14px_-6px_rgba(16,24,20,.12)] transition hover:text-ink hover:shadow-chip"
      >
        <LayoutGrid size={15} strokeWidth={2.2} />
      </button>
      <Popover open={open} onClose={() => setOpen(false)} align="left" className="max-w-[calc(100vw-24px)]">
        <AppSwitcherPanel page={page} onNavigate={onNavigate} onDone={() => setOpen(false)} />
      </Popover>
    </div>
  );
}
