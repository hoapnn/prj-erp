import { AnimatePresence, motion } from 'framer-motion';
import { Bell, Calendar, Cable, CheckCheck, ChevronRight, CircleCheck, LayoutGrid, Menu, MessageCircle, Plus, Search, SquareCheck, SquareKanban, Trophy, UserCog, UserPlus, Users } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAccess, useStore, useUi } from '../store';
import { useI18n } from '../i18n';
import { AppSwitcherPanel } from './AppSwitcher';
import { CHANNELS } from '../data/channels';
import { stripAccents } from '../lib/messaging';
import { TODAY_ISO, fmtDay, fmtK } from '../lib/format';
import { NAV_BOTTOM, navItems } from './Sidebar';
import { EASE, Popover, cx } from './ui';

const NOTIF_ICON = { deal: SquareKanban, won: Trophy, lead: UserPlus, task: SquareCheck, message: MessageCircle };
const NOTIF_PAGE = { deal: 'deals', won: 'deals', lead: 'contacts', task: 'tasks', message: 'inbox' };

export default function Topbar({ page = 'dashboard', onNavigate, onMenu }) {
  const { state, dispatch } = useStore();
  const { openModal, setPalette } = useUi();
  const { t } = useI18n();
  const [bell, setBell] = useState(false);
  const [plus, setPlus] = useState(false);
  const [apps, setApps] = useState(false);
  const unread = state.notifications.filter((n) => !n.read).length;
  // the triggers are excluded from each popover's outside-click check, so close the other one here
  const toggleApps = () => {
    setPlus(false);
    setBell(false);
    setApps((v) => !v);
  };
  const toggleBell = () => {
    setApps(false);
    setPlus(false);
    setBell((v) => !v);
  };
  const togglePlus = () => {
    setApps(false);
    setBell(false);
    setPlus((v) => !v);
  };

  return (
    <header className="relative z-40 flex h-[66px] shrink-0 items-center gap-2 px-4 pt-1.5 sm:px-5">
      <button onClick={onMenu} className="grid h-9 w-9 place-items-center rounded-full bg-white text-ink shadow-chip md:hidden" aria-label="Open menu">
        <Menu size={17} />
      </button>
      <div className="relative">
        <button data-pop-trigger onClick={toggleApps} aria-label={t('shell.apps.title')} aria-expanded={apps} className="grid h-[34px] w-[34px] place-items-center rounded-full bg-white text-ink-2 shadow-[0_1px_2px_rgba(16,24,20,.05),0_4px_14px_-6px_rgba(16,24,20,.12)] transition hover:text-ink hover:shadow-chip">
          <LayoutGrid size={15} strokeWidth={2.2} />
        </button>
        <Popover open={apps} onClose={() => setApps(false)} align="left" className="max-w-[calc(100vw-24px)]">
          <AppSwitcherPanel page={page} onNavigate={onNavigate} onDone={() => setApps(false)} />
        </Popover>
      </div>
      <button onClick={() => onNavigate('calendar')} className="group flex h-[34px] items-center gap-2 rounded-full bg-white pl-3 pr-2.5 text-[12.5px] font-semibold text-ink shadow-[0_1px_2px_rgba(16,24,20,.05),0_4px_14px_-6px_rgba(16,24,20,.12)] transition hover:shadow-chip">
        <Calendar size={14} strokeWidth={2} className="text-ink-3" />
        <span>{fmtDay(TODAY_ISO)}</span>
        <ChevronRight size={13} className="text-ink-4 transition group-hover:translate-x-0.5" />
      </button>

      <div className="flex-1" />

      <button
        onClick={() => setPalette(true)}
        className="hidden h-[39px] w-[min(400px,36vw)] items-center gap-2.5 rounded-full bg-[#f1f3f2] px-4 text-left text-[12.5px] text-ink-4 ring-1 ring-black/[.03] transition hover:bg-[#ebeeec] sm:flex"
      >
        <Search size={14} strokeWidth={2.2} className="text-ink-3" />
        <span className="flex-1 truncate">Search contacts, deals, actions...</span>
        <kbd className="font-sans text-[10.5px] font-bold text-ink-3">⌘K</kbd>
      </button>
      <button onClick={() => setPalette(true)} className="grid h-9 w-9 place-items-center rounded-full text-ink-2 sm:hidden" aria-label="Search">
        <Search size={17} />
      </button>

      <div className="relative">
        <button data-pop-trigger onClick={toggleBell} aria-expanded={bell} className="relative grid h-10 w-10 place-items-center rounded-full text-ink-2 transition hover:bg-black/[.04]" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
          <Bell size={17} strokeWidth={2} />
          {unread > 0 && <span className="absolute right-[10px] top-[9px] h-[7px] w-[7px] rounded-full bg-[#f26b3a] ring-2 ring-panel" />}
        </button>
        <Popover open={bell} onClose={() => setBell(false)} className="w-[330px] max-w-[calc(100vw-24px)] max-sm:fixed max-sm:left-3 max-sm:right-3 max-sm:top-[64px] max-sm:w-auto">
          <div className="flex items-center justify-between px-2.5 pb-1 pt-1.5">
            <span className="text-[13px] font-bold text-ink">Notifications</span>
            <button onClick={() => dispatch({ type: 'notif/readAll' })} className="flex items-center gap-1 rounded-full px-2 py-1 text-[11.5px] font-semibold text-brand-700 hover:bg-brand-50">
              <CheckCheck size={13} /> Mark all read
            </button>
          </div>
          <div className="max-h-[min(340px,calc(100dvh-140px))] overflow-y-auto">
            {state.notifications.length === 0 && <p className="px-2.5 py-6 text-center text-[12.5px] text-ink-3">You’re all caught up.</p>}
            {state.notifications.map((n) => {
              const I = NOTIF_ICON[n.kind] || Bell;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    setBell(false);
                    onNavigate(NOTIF_PAGE[n.kind] || 'dashboard', n.conversation ? { conversation: n.conversation } : null);
                  }}
                  className="flex w-full gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-soft"
                >
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700">
                    <I size={14} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cx('block break-words text-[12.5px] leading-snug', n.read ? 'text-ink-3' : 'font-semibold text-ink')}>{n.title}</span>
                    <span className="block text-[11px] text-ink-4">{n.meta}</span>
                  </span>
                  {!n.read && <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#f26b3a]" />}
                </button>
              );
            })}
          </div>
        </Popover>
      </div>

      <div className="relative">
        <button
          data-pop-trigger
          onClick={togglePlus}
          aria-expanded={plus}
          className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-b from-brand-600 to-brand-800 text-white shadow-[0_8px_18px_-6px_rgb(var(--b-700)/.7),inset_0_1px_0_rgba(255,255,255,.2)] transition hover:brightness-110"
          aria-label="Create"
        >
          <motion.span animate={{ rotate: plus ? 45 : 0 }} transition={{ duration: 0.2 }}>
            <Plus size={18} strokeWidth={2.4} />
          </motion.span>
        </button>
        <Popover open={plus} onClose={() => setPlus(false)} className="w-[210px]">
          {[
            { label: 'New message', icon: MessageCircle, k: 'message' },
            { label: 'New deal', icon: SquareKanban, k: 'deal' },
            { label: 'New task', icon: SquareCheck, k: 'task' },
            { label: 'New contact', icon: UserPlus, k: 'contact' },
          ].map((a) => (
            <button
              key={a.k}
              onClick={() => {
                setPlus(false);
                openModal(a.k);
              }}
              className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-semibold text-ink hover:bg-soft"
            >
              <a.icon size={15} className="text-brand-700" />
              {a.label}
            </button>
          ))}
        </Popover>
      </div>
    </header>
  );
}

/* ⌘K command palette */
export function CommandPalette({ onNavigate }) {
  const { state, fullState } = useStore();
  const access = useAccess();
  const { t } = useI18n();
  const { palette, setPalette, openModal } = useUi();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setPalette]);

  useEffect(() => {
    if (!palette) return;
    setQ('');
    setSel(0);
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    // Escape also works when focus has left the input (e.g. after a click on the list)
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setPalette(false);
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [palette, setPalette]);

  const results = useMemo(() => {
    // accent-insensitive, so "tran thu ha" finds "Trần Thu Hà"
    const s = stripAccents(q.trim().toLowerCase());
    const has = (t) => !s || stripAccents(String(t).toLowerCase()).includes(s);
    const navs = [...navItems('crm', access, t), ...navItems('admin', access, t).map((n) => ({ ...n, label: `${t('shell.appNames.admin')} · ${n.label}` })), ...NAV_BOTTOM.map((n) => ({ ...n, label: t(`shell.nav.${n.key}`) }))];
    const pages = navs.filter((n) => has(n.label)).map((n) => ({ group: 'Go to', label: n.label, icon: n.icon, run: () => onNavigate(n.id) }));
    const people = s && access.can('admin', 'users', 'view')
      ? fullState.erp.users.filter((u) => has(`${u.name} ${u.email} ${u.title}`)).slice(0, 5).map((u) => ({ group: 'People', label: u.name, meta: u.title, icon: UserCog, run: () => onNavigate('admin-users', { user: u.id }) }))
      : [];
    const actions = [
      { label: 'Send a message', icon: MessageCircle, run: () => openModal('message') },
      { label: 'Manage channels', icon: Cable, run: () => onNavigate('integrations') },
      { label: 'Create a deal', icon: SquareKanban, run: () => openModal('deal') },
      { label: 'Add a task', icon: SquareCheck, run: () => openModal('task') },
      { label: 'Add a contact', icon: UserPlus, run: () => openModal('contact') },
    ]
      .filter((a) => has(a.label))
      .map((a) => ({ ...a, group: 'Actions' }));
    const contacts = s
      ? state.contacts.filter((c) => has(`${c.name} ${c.company} ${c.email}`)).slice(0, 5).map((c) => ({ group: 'Contacts', label: c.name, meta: c.company, icon: Users, run: () => onNavigate('contacts', { contact: c.id }) }))
      : [];
    const deals = s
      ? state.deals.filter((d) => has(`${d.name} ${d.company}`)).slice(0, 5).map((d) => ({ group: 'Deals', label: `${d.company} · ${d.name}`, meta: fmtK(d.value, 1), icon: SquareKanban, run: () => onNavigate('deals') }))
      : [];
    const tasks = s
      ? state.tasks.filter((t) => has(t.title)).slice(0, 4).map((t) => ({ group: 'Tasks', label: t.title, meta: t.done ? 'Done' : '', icon: CircleCheck, run: () => onNavigate('tasks') }))
      : [];
    const conversations = s
      ? state.conversations
          .filter((cv) => has(`${cv.name} ${cv.org || ''} ${cv.messages.map((x) => x.text).join(' ')}`))
          .slice(0, 5)
          .map((cv) => ({ group: 'Conversations', label: `${cv.name}${cv.org ? ` · ${cv.org}` : ''}`, meta: CHANNELS[cv.channel].short, icon: CHANNELS[cv.channel].icon, run: () => onNavigate('inbox', { conversation: cv.id }) }))
      : [];
    return [...contacts, ...conversations, ...deals, ...tasks, ...people, ...actions, ...pages];
  }, [q, state, fullState, access, t, onNavigate, openModal]);

  const run = (r) => {
    if (!r) return;
    setPalette(false);
    r.run();
  };

  // keep the highlighted row visible while moving with the arrow keys
  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${sel}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  let lastGroup = null;
  return (
    <AnimatePresence>
      {palette && (
        <motion.div className="fixed inset-0 z-[90] flex items-start justify-center p-3 pt-[12vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-[#0b1410]/40 backdrop-blur-[2px]" onClick={() => setPalette(false)} />
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.2, ease: EASE }}
            role="dialog"
            aria-modal="true"
            aria-label="Search and commands"
            className="relative w-full max-w-[560px] overflow-hidden rounded-[22px] bg-panel shadow-pop"
          >
            <div className="flex items-center gap-3 border-b border-black/[.06] px-4">
              <Search size={17} className="text-ink-3" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setSel(0);
                }}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return; // Vietnamese IME (Telex/VNI) still composing
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setSel((v) => Math.max(0, Math.min(results.length - 1, v + 1)));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setSel((v) => Math.max(0, v - 1));
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    run(results[Math.max(0, Math.min(sel, results.length - 1))]);
                  }
                }}
                placeholder="Search contacts, deals, actions..."
                aria-label="Search contacts, deals and actions"
                className="h-14 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink-4 focus-visible:outline-none sm:text-[14.5px]"
              />
              <kbd className="rounded-md bg-soft px-1.5 py-0.5 font-sans text-[10.5px] font-bold text-ink-3">ESC</kbd>
            </div>
            <div ref={listRef} className="max-h-[52vh] overflow-y-auto p-2">
              {results.length === 0 && <p className="px-3 py-8 text-center text-[13px] text-ink-3">Nothing matches “{q}”.</p>}
              {results.map((r, i) => {
                const head = r.group !== lastGroup;
                lastGroup = r.group;
                return (
                  <div key={`${r.group}-${r.label}-${i}`}>
                    {head && <div className="px-3 pb-1 pt-2.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-ink-4">{r.group}</div>}
                    <button
                      data-idx={i}
                      onMouseEnter={() => setSel(i)}
                      onClick={() => run(r)}
                      className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px]', sel === i ? 'bg-brand-50 text-ink' : 'text-ink-2')}
                    >
                      <r.icon size={15} className={sel === i ? 'text-brand-700' : 'text-ink-4'} />
                      <span className="flex-1 truncate font-semibold">{r.label}</span>
                      {r.meta && <span className="shrink-0 text-[11.5px] text-ink-4">{r.meta}</span>}
                    </button>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
