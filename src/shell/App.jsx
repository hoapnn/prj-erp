// ERP shell: sign-in, routing between modules, the layout every module shares (sidebar, top bar, page area),
// module providers and overlays, banners, toasts. Modules are known only through their manifests.
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, House, ServerCog, UserRound } from 'lucide-react';
import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { serverLogout } from '../platform/api';
import '../platform/auth/messages';
import { useI18n } from '../platform/i18n';
import { findPage, getModules } from '../platform/registry';
import { SHELL_PAGES, hrefFor, parseHash } from '../platform/router';
import BillingJobs from '../platform/BillingJobs';
import { useAccess, useStore, useUi } from '../platform/store';
import { useColorScheme } from '../platform/scheme';
import { applyTheme } from '../platform/themes';
import Toasts from '../ui/Toasts';
import { PageSkeleton } from '../ui/ui';
import Account from './Account';
import Notifications from './Notifications';
import { Waffle } from './AppSwitcher';
import Console from './Console';
import DefaultTopbar, { AccountMenu } from './DefaultTopbar';
import Home from './Home';
import Login from './Login';
import UiEventReporter from '../platform/events/UiEventReporter';
import NotificationBell from './NotificationBell';
import { ModuleOff, NoAccess, NotFound, OperatorBanner, PreviewBanner, SuspendedBanner } from './ShellExtras';
import Sidebar from './Sidebar';

const SHELL_COMPONENTS = { home: Home, account: Account, notifications: Notifications, console: Console, notfound: NotFound };

/** The shell's own "module": Home, Account and (for Vạn Vật Số operators) Console */
const shellModule = (operator) => ({
  id: 'shell',
  name: 'ERP',
  theme: 'indigo',
  nav: [
    { id: 'home', label: 'shell.page.home', icon: House },
    { id: 'notifications', label: 'shell.page.notifications', icon: Bell },
    { id: 'account', label: 'shell.page.account', icon: UserRound },
    ...(operator ? [{ id: 'console', label: 'shell.appNames.console', icon: ServerCog }] : []),
  ],
  navBottom: [],
});

const readPref = (k, d) => {
  try {
    const v = localStorage.getItem(k);
    return v === null ? d : JSON.parse(v);
  } catch {
    return d;
  }
};
const writePref = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* ignore */
  }
};

// One page throwing shouldn't blank the whole app (sidebar and top bar included); keyed by page so navigating away recovers.
class PageBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error }; // React already logs the error itself
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid min-h-full place-items-center px-6 py-16 text-center">
        <div>
          <p className="text-[15px] font-bold text-ink">This page hit a snag</p>
          <p className="mt-1 text-[13px] text-ink-3">Your data is safe. Try again, or pick another page.</p>
          <button onClick={() => this.setState({ error: null })} className="mt-4 h-9 rounded-full bg-ink px-4 text-[12.5px] font-semibold text-white">
            Try again
          </button>
        </div>
      </div>
    );
  }
}

function useMedia(q) {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
}

/** Applies the active module's sidebar theme (CRM: the person's chosen accent). Keyed by module, so hooks stay stable. */
function ThemeSync({ module }) {
  const custom = module.useTheme ? module.useTheme() : null; // eslint-disable-line react-hooks/rules-of-hooks
  const theme = custom?.theme || module.theme || 'indigo';
  const radius = custom?.radius ?? 18;
  const { scheme } = useColorScheme();
  useEffect(() => applyTheme(theme, radius), [theme, radius, scheme]);
  return null;
}

/** Module stores and live connections, for every module the person can use in this organization */
function ModuleProviders({ children }) {
  const access = useAccess();
  const { state } = useStore();
  const ids = access.modules.map((m) => m.id).join(',');
  const mounted = useMemo(() => getModules().filter((m) => m.Provider && ids.split(',').includes(m.id)), [ids]);
  // background services run for every module the organization has switched on, whoever is signed in, so
  // events between modules (an order delivered → an invoice to issue) are never missed. Server-side handlers
  // do this job in production.
  const on = state.erp.modules.filter((m) => m.licensed && m.enabled).map((m) => m.id).join(',');
  const services = useMemo(() => getModules().flatMap((m) => (on.split(',').includes(m.id) ? (m.services || []).map((S, i) => ({ S, key: `${m.id}-${i}` })) : [])), [on]);
  return (
    <>
      {services.map(({ S, key }) => (
        <S key={key} />
      ))}
      {mounted.reduceRight((acc, m) => <m.Provider key={m.id}>{acc}</m.Provider>, children)}
    </>
  );
}

export default function App() {
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const { t } = useI18n();
  // real sign-in: a session the server no longer accepts (expired, revoked) sends the person back to the sign-in screen
  useEffect(() => {
    const on = () => {
      dispatch({ type: 'session/logout' });
      toast(t('auth.expired'), { tone: 'error' });
    };
    window.addEventListener('erp:session-expired', on);
    return () => window.removeEventListener('erp:session-expired', on);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // signing out also ends the server session
  const lastTenant = useRef(state.session.tenantId);
  useEffect(() => {
    if (state.session.signedIn) lastTenant.current = state.session.tenantId;
    else serverLogout(lastTenant.current);
  }, [state.session.signedIn, state.session.tenantId]);
  // billing jobs run whoever is signed in (or nobody), like the server's scheduler
  if (!state.session.signedIn)
    return (
      <>
        <BillingJobs />
        <Login />
      </>
    );
  // a different organization (operator console) means different module data: remount the providers
  return (
    <>
      <BillingJobs />
      <UiEventReporter />
      <ModuleProviders key={state.tenant.id}>
        <Shell />
      </ModuleProviders>
    </>
  );
}

function Shell() {
  const { t } = useI18n();
  const { state } = useStore();
  const access = useAccess();
  const startPage = () => {
    const m = state.prefs.startModule && getModules().find((x) => x.id === state.prefs.startModule && access.role(x.id));
    return m ? m.home : 'home';
  };
  const initial = () => {
    const r = parseHash();
    return { page: r.page || startPage(), id: r.id || null };
  };
  const [route, setRoute] = useState(initial);
  const page = route.page;
  const [params, setParams] = useState(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpandedState] = useState(() => readPref('vvs-sidebar', window.innerWidth >= 1180));
  const [drawer, setDrawer] = useState(false);
  const isMobile = useMedia('(max-width: 767px)');
  const scroller = useRef(null);
  // WCAG 2.1.1: a region that scrolls must be reachable by keyboard. Tables and strips that overflow get a tab stop
  // (unless they already hold something focusable), whichever component rendered them.
  useEffect(() => {
    const root = scroller.current;
    if (!root) return undefined;
    const FOCUSABLE = 'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])';
    let raf = 0;
    const mark = () => {
      raf = 0;
      root.querySelectorAll('[class*="overflow-x-auto"],[class*="overflow-y-auto"],[class*="overflow-auto"],.scroll-x').forEach((el) => {
        if (el === root || el.hasAttribute('tabindex') || el.dataset.scrollFocus) return;
        if (el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1) return;
        if (el.querySelector(FOCUSABLE)) return;
        el.tabIndex = 0;
        el.dataset.scrollFocus = '1';
      });
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(mark); };
    const mo = new MutationObserver(schedule);
    mo.observe(root, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
    schedule();
    return () => { mo.disconnect(); window.removeEventListener('resize', schedule); if (raf) cancelAnimationFrame(raf); };
  }, []);
  const timer = useRef(null);
  const pageRef = useRef(page);

  const setExpanded = (v) => {
    setExpandedState(v);
    writePref('vvs-sidebar', v);
  };
  const showSkeleton = () => {
    clearTimeout(timer.current);
    setLoading(true);
    timer.current = setTimeout(() => setLoading(false), 380);
  };
  const writeHash = (h, replace = false) => {
    try {
      if (window.location.hash === h) return;
      if (replace) window.history.replaceState(null, '', h);
      else window.location.hash = h;
    } catch {
      /* sandboxed frame */
    }
  };

  // switching pages: brief skeleton, new page starts at the top (also for Back/Forward and typed URLs)
  const setPage = (id, recordId = null) => {
    if (pageRef.current === id) {
      setRoute((r) => (r.id === recordId ? r : { page: id, id: recordId }));
      return false;
    }
    pageRef.current = id;
    setRoute({ page: id, id: recordId });
    showSkeleton();
    return true;
  };
  useLayoutEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [page]);

  useEffect(() => {
    showSkeleton();
    writeHash(hrefFor(page, route.id), true); // canonical URL (old #deals links become #/crm/deals)
    const onHash = () => {
      const r = parseHash();
      // a hash change (back/forward, typed URL) carries no params
      if (setPage(r.page || startPage(), r.id || null)) setParams(null);
      if (r.legacy) writeHash(hrefFor(r.page), true);
    };
    window.addEventListener('hashchange', onHash);
    return () => {
      window.removeEventListener('hashchange', onHash);
      clearTimeout(timer.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const navigate = useCallback((target, p = null) => {
    const id = findPage(target) || SHELL_PAGES.includes(target) ? target : 'home';
    setParams(p); // same page with new params (e.g. inbox → another conversation) still re-renders with them
    setPage(id);
    writeHash(hrefFor(id));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // the drawer only exists on phones: don't leave it "open" for the next time the window gets narrow
  useEffect(() => {
    if (!isMobile) setDrawer(false);
  }, [isMobile]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e) => e.key === 'Escape' && setDrawer(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawer]);

  // other parts of the app (toasts, stores, other modules) can ask to navigate
  useEffect(() => {
    const on = (e) => navigate(e.detail?.page, e.detail?.params || null);
    window.addEventListener('vvs:navigate', on);
    return () => window.removeEventListener('vvs:navigate', on);
  }, [navigate]);

  // which module owns the page, and may this person open it?
  const found = findPage(page);
  const shell = useMemo(() => shellModule(!!access.operator), [access.operator]);
  const module = found ? found.module : shell;
  const moduleOk = !found || access.modules.some((m) => m.id === module.id);
  const perm = found?.page.perm;
  const allowed = moduleOk && (!perm || access.can(module.id, perm[0], perm[1] || 'view')) && (page !== 'console' || access.operator);
  const Page = !allowed ? null : found ? found.page.component : SHELL_COMPONENTS[page];
  const fullHeight = !!found?.page.fullHeight;
  const mountedOverlays = getModules().filter((m) => m.Overlay && m.Provider && access.modules.some((x) => x.id === m.id));

  const slots = {
    waffle: <Waffle page={page} onNavigate={navigate} />,
    bell: <NotificationBell module={module.id} onNavigate={navigate} />,
    account: <AccountMenu onNavigate={navigate} />,
  };
  const ModTopbar = found && moduleOk ? module.Topbar : null;
  const title = found ? null : t(`shell.page.${page}`);

  return (
    <div className="app-bg fixed inset-0 p-0 md:p-[10px]">
      <ThemeSync key={module.id} module={module} />
      <div className="app-frame relative flex h-full overflow-hidden md:rounded-[30px]">
        {!isMobile && <Sidebar key={module.id} module={module} page={page} onNavigate={navigate} expanded={expanded} setExpanded={setExpanded} />}

        <main className="relative z-20 m-[6px] flex min-w-0 flex-1 flex-col overflow-hidden rounded-[22px] bg-panel shadow-[0_0_0_1px_rgba(255,255,255,.06),0_20px_50px_-20px_rgba(0,0,0,.6)] md:my-[8px] md:ml-0 md:mr-[8px]">
          <OperatorBanner onNavigate={navigate} />
          <SuspendedBanner onNavigate={navigate} />
          <PreviewBanner module={module.id} />
          {ModTopbar ? <ModTopbar page={page} onNavigate={navigate} onMenu={() => setDrawer(true)} slots={slots} /> : <DefaultTopbar title={title} onMenu={() => setDrawer(true)} slots={slots} />}
          <div ref={scroller} tabIndex={0} className="relative flex-1 overflow-y-auto overflow-x-hidden outline-none focus-visible:shadow-[inset_0_0_0_2px_rgb(var(--b-400)/.6)]" style={{ scrollbarGutter: 'stable' }}>
            {loading ? (
              <PageSkeleton key="sk" />
            ) : (
              <div key={page} className={fullHeight ? 'h-full' : 'min-h-full'}>
                <PageBoundary>{Page ? <Page onNavigate={navigate} params={params} recordId={route.id} /> : (moduleOk ? <NoAccess page={page} module={module.id} onNavigate={navigate} /> : <ModuleOff module={module.id} page={page} onNavigate={navigate} />)}</PageBoundary>
              </div>
            )}
          </div>
        </main>

        <AnimatePresence>
          {isMobile && drawer && (
            <motion.div className="fixed inset-0 z-[60]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} />
              <motion.div className="app-frame no-scrollbar absolute bottom-0 left-0 top-0 overflow-y-auto overscroll-contain rounded-r-[26px]" initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: 'spring', stiffness: 320, damping: 34 }}>
                <Sidebar key={module.id} module={module} page={page} onNavigate={navigate} expanded setExpanded={() => {}} mobile onClose={() => setDrawer(false)} />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {mountedOverlays.map((m) => (
        <m.Overlay key={m.id} onNavigate={navigate} active={module.id === m.id} />
      ))}
      <Toasts />
    </div>
  );
}
