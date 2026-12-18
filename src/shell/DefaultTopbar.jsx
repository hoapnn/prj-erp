import { LogOut, Menu, Moon, Sun, UserRound } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../platform/i18n';
import { useColorScheme } from '../platform/scheme';
import { useAccess, useStore } from '../platform/store';
import { Avatar, Popover } from '../ui/ui';

/** Avatar button with the Google-style account card: who you are, which organization, manage account, sign out. */
export function AccountMenu({ onNavigate }) {
  const { t } = useI18n();
  const { state, dispatch } = useStore();
  const access = useAccess();
  const { scheme, toggle } = useColorScheme();
  const [open, setOpen] = useState(false);
  const me = access.real;
  return (
    <div className="relative">
      <button data-pop-trigger type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={t('shell.account.menu')} className="rounded-full ring-2 ring-transparent transition hover:ring-black/[.06]">
        <Avatar name={me.name} size={36} me className="text-[12px]" />
      </button>
      <Popover open={open} onClose={() => setOpen(false)} className="w-[280px] max-w-[calc(100vw-24px)]">
        <div className="flex flex-col items-center px-3 pb-3 pt-3 text-center">
          <Avatar name={me.name} size={56} me className="text-[18px]" />
          <p className="mt-2 text-[14px] font-bold text-ink">{me.name}</p>
          <p className="text-[12px] text-ink-3">{me.email}</p>
          <p className="mt-1 rounded-full bg-soft px-2.5 py-0.5 text-[11px] font-semibold text-ink-3">{state.tenant.name}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            onNavigate('account');
          }}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold text-ink hover:bg-soft"
        >
          <UserRound size={15} className="text-brand-700" /> {t('shell.account.manage')}
        </button>
        <button type="button" onClick={toggle} data-testid="scheme-toggle" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold text-ink hover:bg-soft">
          {scheme === 'dark' ? <Sun size={15} className="text-ink-3" /> : <Moon size={15} className="text-ink-3" />} {scheme === 'dark' ? t('shell.account.lightOn') : t('shell.account.darkOn')}
        </button>
        <button type="button" onClick={() => dispatch({ type: 'session/logout' })} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold text-ink hover:bg-soft">
          <LogOut size={15} className="text-ink-3" /> {t('shell.account.signOut')}
        </button>
      </Popover>
    </div>
  );
}

/** Top bar for modules without their own (Administration) and for shell pages (Home, Account, Console). */
export default function DefaultTopbar({ title, onMenu, slots }) {
  return (
    <header className="relative z-40 flex h-[66px] shrink-0 items-center gap-2 px-4 pt-1.5 sm:px-5">
      <button onClick={onMenu} className="grid h-9 w-9 place-items-center rounded-full bg-white text-ink shadow-chip md:hidden" aria-label="Open menu">
        <Menu size={17} />
      </button>
      {slots.waffle}
      {title && <span className="ml-1 truncate text-[13px] font-semibold text-ink-3">{title}</span>}
      <div className="flex-1" />
      {slots.bell}
      {slots.account}
    </header>
  );
}
