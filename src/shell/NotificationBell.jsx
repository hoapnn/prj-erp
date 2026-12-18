import { Bell, CheckCheck, MessageCircle, SquareCheck, SquareKanban, Trophy, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { MODULES } from '../platform/data/erp';
import { useI18n } from '../platform/i18n';
import { useNotifications } from '../platform/store';
import { Popover, cx } from '../ui/ui';
import './messages.notifications';

const KIND_ICON = { deal: SquareKanban, won: Trophy, lead: UserPlus, task: SquareCheck, message: MessageCircle };
const MOD = Object.fromEntries(MODULES.map((m) => [m.id, m]));

/**
 * One notification center for the whole ERP. Opened from a module, it starts on that module's
 * notifications; "All" shows every module's. Clicking one opens the page it points to.
 */
export default function NotificationBell({ module, onNavigate }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const all = useNotifications();
  const present = [...new Set(all.list.map((n) => n.module))];
  const [filter, setFilter] = useState(null);
  const active = filter ?? (present.includes(module) && present.length > 1 ? module : 'all');
  const list = active === 'all' ? all.list : all.list.filter((n) => n.module === active);
  const unread = all.unread;
  const readAll = () => {
    if (active === 'all') all.readAll();
    else list.filter((n) => !n.read).forEach((n) => all.read(n.id));
  };

  return (
    <div className="relative">
      <button
        data-pop-trigger
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="relative grid h-10 w-10 place-items-center rounded-full text-ink-2 transition hover:bg-black/[.04]"
        aria-label={unread ? t('shell.notifications.labelUnread', { count: unread }) : t('shell.notifications.title')}
      >
        <Bell size={17} strokeWidth={2} />
        {unread > 0 && <span className="absolute right-[10px] top-[9px] h-[7px] w-[7px] rounded-full bg-[#f26b3a] ring-2 ring-panel" />}
      </button>
      <Popover open={open} onClose={() => setOpen(false)} className="w-[340px] max-w-[calc(100vw-24px)] max-sm:fixed max-sm:left-3 max-sm:right-3 max-sm:top-[64px] max-sm:w-auto">
        <div className="flex items-center justify-between px-2.5 pb-1 pt-1.5">
          <span className="text-[13px] font-bold text-ink">{t('shell.notifications.title')}</span>
          <button onClick={() => { setOpen(false); onNavigate('notifications'); }} className="rounded-full px-2 py-1 text-[11.5px] font-semibold text-ink-3 hover:bg-soft">{t('shell.notif.seeAll')}</button>
          <button onClick={readAll} className="flex items-center gap-1 rounded-full px-2 py-1 text-[11.5px] font-semibold text-brand-700 hover:bg-brand-50">
            <CheckCheck size={13} /> {t('shell.notifications.markAll')}
          </button>
        </div>
        {present.length > 1 && (
          <div className="flex gap-1 px-2 pb-1.5" role="tablist">
            {['all', ...present].map((id) => (
              <button
                key={id}
                role="tab"
                aria-selected={active === id}
                onClick={() => setFilter(id)}
                className={cx('h-7 rounded-full px-2.5 text-[11.5px] font-semibold transition', active === id ? 'bg-ink text-white' : 'bg-soft text-ink-3 hover:text-ink')}
              >
                {id === 'all' ? t('shell.notifications.all') : MOD[id]?.name || id}
              </button>
            ))}
          </div>
        )}
        <div className="max-h-[min(340px,calc(100dvh-160px))] overflow-y-auto">
          {list.length === 0 && <p className="px-2.5 py-6 text-center text-[12.5px] text-ink-3">{t('shell.notifications.empty')}</p>}
          {list.map((n) => {
            const I = KIND_ICON[n.kind] || MOD[n.module]?.icon || Bell;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  setOpen(false);
                  all.read(n.id);
                  if (n.page) onNavigate(n.page, n.conversation ? { conversation: n.conversation } : n.params || null);
                }}
                className="flex w-full gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-soft"
              >
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700">
                  <I size={14} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cx('block break-words text-[12.5px] leading-snug', n.read ? 'text-ink-3' : 'font-semibold text-ink')}>{n.title}</span>
                  <span className="block text-[11px] text-ink-4">
                    {active === 'all' && present.length > 1 && MOD[n.module] ? `${MOD[n.module].name} · ` : ''}
                    {n.meta}
                  </span>
                </span>
                {!n.read && <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#f26b3a]" />}
              </button>
            );
          })}
        </div>
      </Popover>
    </div>
  );
}
