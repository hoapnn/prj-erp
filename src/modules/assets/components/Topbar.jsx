// The Assets top bar, built like the other modules': waffle, date, search over assets and subscriptions,
// notifications, register.
import { Calendar, ChevronRight, Menu, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { stripAccents } from '../../../platform/clock';
import { TODAY_ISO, fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { cx } from '../../../ui/ui';
import { searchAssets } from '../search';
import { useAssets, useSubs } from '../store';
import { useDirectory } from './parts';

export default function Topbar({ onNavigate, onMenu, slots = {} }) {
  const { t } = useI18n();
  const access = useAccess();
  const assets = useAssets();
  const subs = useSubs();
  const dir = useDirectory();
  const [q, setQ] = useState('');
  const hits = searchAssets(assets, subs, q, dir.name).slice(0, 7);
  const chip = 'shadow-[0_1px_2px_rgba(16,24,20,.05),0_4px_14px_-6px_rgba(16,24,20,.12)]';
  return (
    <header className="relative z-40 flex h-[66px] shrink-0 items-center gap-2 px-4 pt-1.5 sm:px-5">
      <button onClick={onMenu} className="grid h-9 w-9 place-items-center rounded-full bg-white text-ink shadow-chip md:hidden" aria-label="Open menu">
        <Menu size={17} />
      </button>
      {slots.waffle}
      <button onClick={() => onNavigate('assets-subscriptions')} className={cx('group flex h-[34px] items-center gap-2 rounded-full bg-white pl-3 pr-2.5 text-[12.5px] font-semibold text-ink transition hover:shadow-chip', chip)}>
        <Calendar size={14} className="text-ink-3" />
        <span>{fmtDay(TODAY_ISO)}</span>
        <ChevronRight size={13} className="text-ink-4 transition group-hover:translate-x-0.5" />
      </button>
      <div className="flex-1" />
      <div className="relative hidden sm:block">
        <Search size={14} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-3" />
        <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setQ('')} placeholder={t('assets.search')} aria-label={t('assets.search')} className="h-[39px] w-[min(400px,36vw)] rounded-full bg-[#f1f3f2] pl-10 pr-4 text-[12.5px] outline-none ring-1 ring-black/[.03] placeholder:text-ink-4 focus:bg-white focus:ring-2 focus:ring-brand-300" />
        {stripAccents(q.trim()).length >= 2 && hits.length > 0 && (
          <div className="absolute left-0 right-0 top-[calc(100%+6px)] rounded-2xl bg-white p-1.5 shadow-pop">
            {hits.map(({ type, x }) => (
              <button
                key={x.id}
                type="button"
                onClick={() => {
                  setQ('');
                  onNavigate(type === 'sub' ? 'assets-subscription' : 'assets-asset', type === 'sub' ? { sub: x.id } : { asset: x.id });
                }}
                className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left hover:bg-soft"
              >
                <span className="min-w-0 truncate text-[12.5px]">
                  <b className="text-ink">{x.code}</b> <span className="text-ink-3">{x.name}</span>
                </span>
                <span className="shrink-0 text-[11px] text-ink-4">{type === 'sub' ? x.plan : dir.name(x.holder) === '—' ? x.location : dir.name(x.holder)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {slots.bell}
      {(access.can('assets', 'assets', 'create') || access.can('assets', 'requests', 'create')) && (
        <button
          onClick={() => (access.can('assets', 'assets', 'create') ? onNavigate('assets-register', { create: Date.now() }) : onNavigate('assets-requests', { create: Date.now() }))}
          className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-b from-brand-600 to-brand-800 text-white shadow-[0_8px_18px_-6px_rgb(var(--b-700)/.7),inset_0_1px_0_rgba(255,255,255,.2)] transition hover:brightness-110"
          aria-label={access.can('assets', 'assets', 'create') ? t('assets.newAsset') : t('assets.newRequest')}
        >
          <Plus size={18} />
        </button>
      )}
    </header>
  );
}
