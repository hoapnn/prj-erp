import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { Boxes, CalendarDays, ChartPie, ChevronDown, ChevronLeft, CircleHelp, Inbox, KeyRound, LayoutDashboard, LayoutGrid, LogOut, Moon, Network, PanelLeftOpen, ScrollText, ShieldCheck, SlidersHorizontal, SquareCheck, SquareKanban, Sun, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import logoUrl from '../assets/brand/logo-128.webp';
import { useI18n } from '../platform/i18n';
import { useColorScheme } from '../platform/scheme';
import { apiEnabled } from '../platform/api';
import { useAccess, useStore } from '../platform/store';
import { AppSwitcherPanel } from './AppSwitcher';
import { Avatar, Popover, cx } from '../ui/ui';

/** Nav items of a module that the current access allows, with translated labels. perm = [resource, action?] of that module. */
export function navItems(module, access, t, tenantId) {
  if (!module) return [];
  const label = (n) => (n.label?.includes('.') ? t(n.label) : n.label);
  return (module.nav || []).filter((n) => (!n.server || apiEnabled(tenantId)) && (!n.perm || access.can(n.perm.module || module.id, n.perm[0], n.perm[1] || 'view'))).map((n) => ({ ...n, label: label(n) }));
}
export const bottomItems = (module, t) => (module?.navBottom || []).map((n) => ({ ...n, label: n.label?.includes('.') ? t(n.label) : n.label }));

const W_COLLAPSED = 84;
const W_EXPANDED = 244;
const LEFT = 23; // left edge of every pill
const FILLET = 15;
// Pill geometry. Short windows (≤ 720px tall) get a compact rhythm so 7 nav items + the bottom group fit.
const DIMS = { regular: { h: 42, gap: 11, pad: 13 }, compact: { h: 38, gap: 6, pad: 11 } };

// Modules with a long nav (more than 9 items) switch to the compact rhythm on taller windows too, so the list still fits.
function useShortScreen(navCount = 0) {
  const q = `(max-height: ${navCount > 9 ? 345 + navCount * 53 : 720}px)`;
  const [short, setShort] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setShort(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return short;
}
const SPRING = { type: 'spring', stiffness: 260, damping: 32 };

function Tip({ show, children }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.span
          initial={{ opacity: 0, x: -4 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -4 }}
          transition={{ duration: 0.14 }}
          className="pointer-events-none absolute left-[calc(100%+10px)] top-1/2 z-[60] -translate-y-1/2 whitespace-nowrap rounded-lg bg-[#3a3f3d]/95 px-2.5 py-1.5 text-[11.5px] font-semibold text-white shadow-lg"
        >
          {children}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

/* One pill. `tone` = 'base' (on the dark sidebar) or 'ink' (dark text drawn on the white indicator). */
function NavPill({ item, expanded, tone, active, counts = {}, onClick, plain, dims = DIMS.regular }) {
  const count = item.badge ? counts[item.badge] || 0 : 0;
  const [hover, setHover] = useState(false);
  const Icon = item.icon;
  const ink = tone === 'ink';
  return (
    <button
      type="button"
      tabIndex={ink ? -1 : 0}
      aria-hidden={ink || undefined}
      aria-current={!ink && active ? 'page' : undefined}
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      style={{ height: dims.h, paddingLeft: dims.pad, ...(expanded ? {} : { paddingRight: dims.pad }) }}
      className={cx(
        'group relative flex items-center rounded-full text-[13.5px] font-semibold outline-none transition-[background-color,box-shadow,padding,gap] duration-300',
        expanded ? 'gap-3 pr-4' : 'gap-0',
        ink
          ? 'text-ink'
          : plain && active
            ? 'bg-panel text-ink shadow-[0_6px_18px_-6px_rgba(0,0,0,.45)]'
            : 'bg-white/[.065] text-white/[.88] shadow-[inset_0_1px_0_rgba(255,255,255,.07),0_1px_2px_rgba(0,0,0,.25)] hover:bg-white/[.12] focus-visible:ring-2 focus-visible:ring-white/50',
      )}
    >
      <span className="relative">
        <Icon size={16} strokeWidth={2.1} />
        {item.badge && count > 0 && !expanded && !ink && <span className="absolute -right-[3px] -top-[3px] h-[7px] w-[7px] rounded-full bg-[#f3a23c] ring-2 ring-[var(--side-2)]" />}
      </span>
      <span className={cx('flex items-center gap-2 overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-300', expanded ? 'max-w-[150px] opacity-100' : 'max-w-0 opacity-0')}>
        {item.label}
        {item.badge && count > 0 && (
          <span className={cx('grid h-[17px] min-w-[17px] place-items-center rounded-full px-1 text-[9.5px] font-bold', ink || (plain && active) ? 'bg-ink text-white' : 'bg-[#f3a23c] text-white')}>{count}</span>
        )}
      </span>
      {!ink && <Tip show={hover && !expanded}>{item.label}</Tip>}
    </button>
  );
}

// Keyed by module id in the shell: each module's useBadges hook runs in its own Sidebar instance.
export default function Sidebar({ module, page, onNavigate, expanded, setExpanded, mobile = false, onClose }) {
  const { state, dispatch } = useStore();
  const { t } = useI18n();
  const { scheme, toggle: toggleScheme } = useColorScheme();
  const access = useAccess();
  const NAV = navItems(module, access, t, state.session.tenantId);
  const bottomNav = bottomItems(module, t);
  const badgeCounts = module.useBadges ? module.useBadges() : {}; // eslint-disable-line react-hooks/rules-of-hooks
  const Card = module.SidebarCard;
  const appName = t(`shell.appNames.${module.id}`) !== `shell.appNames.${module.id}` ? t(`shell.appNames.${module.id}`) : module.name;
  const [switcher, setSwitcher] = useState(false);
  const me = access.me;
  const [logoHover, setLogoHover] = useState(false);
  const docked = !mobile;
  const short = useShortScreen(NAV.length);
  const dims = short ? DIMS.compact : DIMS.regular;
  const ITEM_H = dims.h;
  const GAP = dims.gap;
  const PITCH = ITEM_H + GAP;
  const activeIdx = NAV.findIndex((n) => n.id === page || n.children?.includes(page));
  const showIndicator = activeIdx >= 0;
  const navH = NAV.length * PITCH - GAP;

  // Stretchy indicator: leading edge springs fast, trailing edge lags behind.
  const top = useMotionValue(Math.max(0, activeIdx) * PITCH);
  const bottom = useMotionValue(Math.max(0, activeIdx) * PITCH + ITEM_H);
  const navHRef = useRef(navH);
  navHRef.current = navH;
  const height = useTransform([top, bottom], ([t, b]) => b - t);
  const clip = useTransform([top, bottom], ([t, b]) => `inset(${t}px 0px ${navHRef.current - b}px 0px)`);
  const prev = useRef(activeIdx);
  const lastPitch = useRef(PITCH);
  const reduceMotion = useReducedMotion(); // imperative animate() doesn't follow <MotionConfig reducedMotion>
  useEffect(() => {
    if (activeIdx < 0) return;
    const nt = activeIdx * PITCH;
    const nb = nt + ITEM_H;
    const down = activeIdx > prev.current;
    const fast = { type: 'spring', stiffness: 520, damping: 42 };
    const slow = { type: 'spring', stiffness: 170, damping: 26, delay: 0.04 };
    if (prev.current < 0 || lastPitch.current !== PITCH || reduceMotion) {
      // first placement, the window switched between regular/compact, or reduced motion: jump, don't animate
      top.stop();
      bottom.stop();
      top.set(nt);
      bottom.set(nb);
      lastPitch.current = PITCH;
    } else {
      animate(top, nt, down ? slow : fast);
      animate(bottom, nb, down ? fast : slow);
    }
    prev.current = activeIdx;
  }, [activeIdx, top, bottom, PITCH, ITEM_H, reduceMotion]);

  const width = mobile ? 262 : expanded ? W_EXPANDED : W_COLLAPSED;
  const isOpen = mobile ? true : expanded;
  const indicatorW = !isOpen ? ITEM_H : docked ? W_EXPANDED - LEFT : 262 - LEFT - 16;

  const go = (id) => {
    onNavigate(id);
    if (mobile) onClose?.();
  };

  return (
    <motion.aside
      initial={false}
      animate={{ width }}
      transition={SPRING}
      className={cx('relative z-30 flex shrink-0 select-none flex-col', mobile ? 'min-h-full' : 'no-scrollbar h-full overscroll-contain [@media(max-height:560px)]:overflow-y-auto', short ? 'pb-3 pt-3.5' : 'pb-6 pt-[22px]')}
      aria-label="Main navigation"
    >
      {/* Brand */}
      <div className="relative flex h-12 shrink-0 items-center">
        <button
          type="button"
          onClick={() => (mobile ? onClose?.() : setExpanded(!expanded))}
          onMouseEnter={() => setLogoHover(true)}
          onMouseLeave={() => setLogoHover(false)}
          aria-label={expanded ? t('shell.brand.name') : t('shell.sidebar.expand')}
          className="absolute left-[21px] grid h-12 w-12 place-items-center overflow-hidden rounded-full shadow-[inset_0_1px_0_rgba(255,255,255,.9),inset_0_-6px_12px_rgba(16,40,30,.12),0_6px_16px_-6px_rgba(0,0,0,.55)]"
          style={{ background: 'radial-gradient(circle at 32% 24%, #ffffff, #eef3f1 60%, #dfe7e3)' }}
        >
          <AnimatePresence mode="wait" initial={false}>
            {!isOpen && logoHover ? (
              <motion.span key="p" className="text-ink-2" initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.7 }} transition={{ duration: 0.12 }}>
                <PanelLeftOpen size={18} strokeWidth={2} />
              </motion.span>
            ) : (
              <motion.img key="l" src={logoUrl} alt="" width={34} height={34} draggable={false} className="h-[34px] w-[34px] object-contain" initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.7 }} transition={{ duration: 0.12 }} />
            )}
          </AnimatePresence>
          <Tip show={logoHover && !isOpen}>{t('shell.sidebar.expand')}</Tip>
        </button>
        <div className={cx('absolute left-[80px] leading-tight transition-opacity duration-300', isOpen ? 'opacity-100' : 'pointer-events-none opacity-0')}>
          <div className="text-[15px] font-bold tracking-[-0.01em] text-white">{t('shell.brand.name')}</div>
          <button
            type="button"
            data-pop-trigger
            onClick={() => setSwitcher((v) => !v)}
            aria-label={t('shell.sidebar.switchApp')}
            aria-expanded={switcher}
            className="-ml-1 flex items-center gap-0.5 rounded-md px-1 text-[10.5px] font-medium text-white/55 transition hover:bg-white/10 hover:text-white"
          >
            {appName} <ChevronDown size={11} strokeWidth={2.4} />
          </button>
          <Popover open={switcher} onClose={() => setSwitcher(false)} align="left" className="!top-[calc(100%+10px)]">
            <AppSwitcherPanel page={page} onNavigate={go} onDone={() => setSwitcher(false)} />
          </Popover>
        </div>
        <button
          type="button"
          onClick={() => (mobile ? onClose?.() : setExpanded(false))}
          aria-label={t('shell.sidebar.collapse')}
          className={cx(
            'absolute left-[200px] grid h-[26px] w-[26px] place-items-center rounded-full bg-white/[.1] text-white/70 shadow-[inset_0_1px_0_rgba(255,255,255,.1)] transition-opacity duration-300 hover:bg-white/20 hover:text-white',
            isOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
            mobile && '!left-[220px]',
          )}
        >
          <ChevronLeft size={14} strokeWidth={2.4} />
        </button>
      </div>

      {/* Main nav */}
      <nav className={cx('relative shrink-0', short ? 'mt-4' : 'mt-[30px]')} style={{ height: navH }}>
        <div className="absolute inset-0 flex flex-col" style={{ gap: GAP, paddingLeft: LEFT }}>
          {NAV.map((n) => (
            <div key={n.id} className="flex">
              <NavPill item={n} expanded={isOpen} tone="base" active={n.id === page || n.children?.includes(page)} counts={badgeCounts} dims={dims} onClick={() => go(n.id)} />
            </div>
          ))}
        </div>

        {/* White indicator that docks into the content panel */}
        <motion.div
          aria-hidden
          className="pointer-events-none absolute"
          style={{ top, height, left: LEFT }}
          initial={false}
          animate={{ width: indicatorW, opacity: showIndicator ? 1 : 0, scale: showIndicator ? 1 : 0.92 }}
          transition={SPRING}
        >
          <motion.div
            className="absolute inset-0 bg-panel"
            initial={false}
            animate={{ borderTopRightRadius: isOpen && docked ? 0 : ITEM_H / 2, borderBottomRightRadius: isOpen && docked ? 0 : ITEM_H / 2 }}
            style={{ borderTopLeftRadius: ITEM_H / 2, borderBottomLeftRadius: ITEM_H / 2, boxShadow: isOpen && docked ? 'none' : '0 8px 20px -8px rgba(0,0,0,.5)' }}
            transition={SPRING}
          />
          {docked && (
            <>
              <motion.span
                className="absolute right-0"
                style={{ top: -FILLET, width: FILLET, height: FILLET, background: `radial-gradient(circle at 0 0, transparent ${FILLET - 0.5}px, #fcfcfc ${FILLET}px)` }}
                initial={false}
                animate={{ opacity: isOpen ? 1 : 0 }}
                transition={{ duration: 0.2, delay: isOpen ? 0.18 : 0 }}
              />
              <motion.span
                className="absolute right-0"
                style={{ bottom: -FILLET, width: FILLET, height: FILLET, background: `radial-gradient(circle at 0 100%, transparent ${FILLET - 0.5}px, #fcfcfc ${FILLET}px)` }}
                initial={false}
                animate={{ opacity: isOpen ? 1 : 0 }}
                transition={{ duration: 0.2, delay: isOpen ? 0.18 : 0 }}
              />
            </>
          )}
        </motion.div>

        {/* Dark-text copy of the nav, clipped to the indicator */}
        <motion.div className="pointer-events-none absolute inset-0 flex flex-col" style={{ gap: GAP, paddingLeft: LEFT, clipPath: clip, opacity: showIndicator ? 1 : 0 }}>
          {NAV.map((n) => (
            <div key={n.id} className="flex">
              <NavPill item={n} expanded={isOpen} tone="ink" counts={badgeCounts} dims={dims} />
            </div>
          ))}
        </motion.div>
      </nav>

      <div className="flex-1" />

      {/* Module card (CRM: quota ring) */}
      {Card && <Card expanded={isOpen} onNavigate={go} />}

      <div className={cx('flex shrink-0 flex-col', short ? 'mt-2 gap-1.5' : 'mt-[14px] gap-2')} style={{ paddingLeft: LEFT }}>
        {bottomNav.map((n) => (
          <div key={n.id} className="flex">
            <NavPill item={n} expanded={isOpen} tone="base" plain active={n.id === page || n.children?.includes(page)} dims={dims} onClick={() => go(n.id)} />
          </div>
        ))}
      </div>

      {/* User */}
      <div className={cx('relative h-[45px] shrink-0', short ? 'mt-3' : 'mt-[26px]')}>
        <button type="button" onClick={() => go('account')} aria-label={t('shell.sidebar.account')} className="absolute left-[22px] rounded-full">
          <Avatar name={me.name} size={45} me={!access.previewing} className="text-[14px] shadow-[0_4px_12px_-4px_rgba(0,0,0,.5)]" />
          <span className="absolute bottom-[1px] right-[1px] h-[11px] w-[11px] rounded-full border-2 border-[var(--side-4)] bg-[#3ed37f]" />
        </button>
        <div className={cx('absolute left-[78px] top-1/2 -translate-y-1/2 whitespace-nowrap leading-tight transition-opacity duration-300', isOpen ? 'opacity-100' : 'pointer-events-none opacity-0')}>
          <button type="button" onClick={() => go('account')} className="block max-w-[84px] truncate text-left text-[13px] font-semibold text-white hover:underline">{me.name}</button>
          <div className="max-w-[84px] truncate text-[10.5px] font-medium text-white/45">{me.title}</div>
        </div>
        <button
          type="button"
          onClick={toggleScheme}
          data-testid="scheme-toggle"
          aria-label={scheme === 'dark' ? t('shell.account.lightOn') : t('shell.account.darkOn')}
          title={scheme === 'dark' ? t('shell.account.lightOn') : t('shell.account.darkOn')}
          className={cx('absolute left-[166px] top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-white/[.09] text-white/70 transition-opacity duration-300 hover:bg-white/20 hover:text-white', isOpen ? 'opacity-100' : 'pointer-events-none opacity-0')}
        >
          {scheme === 'dark' ? <Sun size={13} strokeWidth={2.2} /> : <Moon size={13} strokeWidth={2.2} />}
        </button>
        <button
          type="button"
          onClick={() => dispatch({ type: 'session/logout' })}
          aria-label={t('shell.sidebar.signOut')}
          className={cx('absolute left-[198px] top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-white/[.09] text-white/70 transition-opacity duration-300 hover:bg-white/20 hover:text-white', isOpen ? 'opacity-100' : 'pointer-events-none opacity-0')}
        >
          <LogOut size={13} strokeWidth={2.2} />
        </button>
      </div>
    </motion.aside>
  );
}
