import { AnimatePresence, motion } from 'framer-motion';
import { Component, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Modals, Toasts } from './components/Modals';
import Sidebar from './components/Sidebar';
import Topbar, { CommandPalette } from './components/Topbar';
import { PageSkeleton } from './components/ui';
import Calendar from './pages/Calendar';
import Contacts from './pages/Contacts';
import Dashboard from './pages/Dashboard';
import Deals from './pages/Deals';
import Help from './pages/Help';
import Inbox from './pages/Inbox';
import Integrations from './pages/Integrations';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import Tasks from './pages/Tasks';
import AdminAudit from './pages/admin/Audit';
import AdminModules from './pages/admin/Modules';
import AdminOrg from './pages/admin/Org';
import AdminOverview from './pages/admin/Overview';
import AdminRoles from './pages/admin/Roles';
import AdminSecurity from './pages/admin/Security';
import AdminUsers from './pages/admin/Users';
import { NoAccess, PreviewBanner } from './components/ShellExtras';
import { useAccess } from './store';

const PAGES = {
  dashboard: Dashboard, inbox: Inbox, contacts: Contacts, deals: Deals, tasks: Tasks, calendar: Calendar, reports: Reports, preferences: Settings, integrations: Integrations, help: Help,
  admin: AdminOverview, 'admin-users': AdminUsers, 'admin-org': AdminOrg, 'admin-roles': AdminRoles, 'admin-modules': AdminModules, 'admin-security': AdminSecurity, 'admin-audit': AdminAudit,
};
// [module, resource] that must allow 'view' to open the page (Settings and Help are personal and always open)
const PAGE_PERM = {
  dashboard: ['crm', 'dashboard'], inbox: ['crm', 'inbox'], contacts: ['crm', 'contacts'], deals: ['crm', 'deals'], tasks: ['crm', 'tasks'], calendar: ['crm', 'calendar'], reports: ['crm', 'reports'], integrations: ['crm', 'channels'],
  admin: ['admin', 'users'], 'admin-users': ['admin', 'users'], 'admin-org': ['admin', 'org'], 'admin-roles': ['admin', 'roles'], 'admin-modules': ['admin', 'modules'], 'admin-security': ['admin', 'security'], 'admin-audit': ['admin', 'audit'],
};
const FULL_HEIGHT = new Set(['inbox']);
const fromHash = () => {
  const h = window.location.hash.replace('#', '');
  return PAGES[h] ? h : 'dashboard';
};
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

export default function App() {
  const [page, setPageState] = useState(fromHash);
  const [params, setParams] = useState(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpandedState] = useState(() => readPref('vvs-sidebar', window.innerWidth >= 1180));
  const [drawer, setDrawer] = useState(false);
  const isMobile = useMedia('(max-width: 767px)');
  const scroller = useRef(null);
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

  // switching pages: brief skeleton, new page starts at the top (also for Back/Forward and typed URLs)
  const setPage = (id) => {
    if (pageRef.current === id) return false;
    pageRef.current = id;
    setPageState(id);
    showSkeleton();
    return true;
  };
  useLayoutEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [page]);

  useEffect(() => {
    showSkeleton();
    const onHash = () => {
      // a hash change (back/forward, typed URL) carries no params
      if (setPage(fromHash())) setParams(null);
    };
    window.addEventListener('hashchange', onHash);
    return () => {
      window.removeEventListener('hashchange', onHash);
      clearTimeout(timer.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const navigate = useCallback((target, p = null) => {
    const id = PAGES[target] ? target : 'dashboard';
    setParams(p); // same page with new params (e.g. inbox → another conversation) still re-renders with them
    setPage(id);
    try {
      // assigning the hash keeps Back/Forward working; onHash ignores it because the page already matches
      if (window.location.hash !== `#${id}`) window.location.hash = id;
    } catch {
      /* sandboxed frame */
    }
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

  // other parts of the app (toasts, store) can ask to navigate
  useEffect(() => {
    const on = (e) => navigate(e.detail?.page, e.detail?.params || null);
    window.addEventListener('vvs:navigate', on);
    return () => window.removeEventListener('vvs:navigate', on);
  }, [navigate]);

  const access = useAccess();
  const perm = PAGE_PERM[page];
  const allowed = !perm || access.can(perm[0], perm[1], 'view');
  const Page = allowed ? PAGES[page] : null;

  return (
    <div className="app-bg fixed inset-0 p-0 md:p-[10px]">
      <div className="app-frame relative flex h-full overflow-hidden md:rounded-[30px]">
        {!isMobile && <Sidebar page={page} onNavigate={navigate} expanded={expanded} setExpanded={setExpanded} />}

        <main className="relative z-20 m-[6px] flex min-w-0 flex-1 flex-col overflow-hidden rounded-[22px] bg-panel shadow-[0_0_0_1px_rgba(255,255,255,.06),0_20px_50px_-20px_rgba(0,0,0,.6)] md:my-[8px] md:ml-0 md:mr-[8px]">
          <PreviewBanner />
          <Topbar page={page} onNavigate={navigate} onMenu={() => setDrawer(true)} />
          <div ref={scroller} className="relative flex-1 overflow-y-auto overflow-x-hidden" style={{ scrollbarGutter: 'stable' }}>
            {loading ? (
              <PageSkeleton key="sk" />
            ) : (
              <div key={page} className={FULL_HEIGHT.has(page) ? 'h-full' : 'min-h-full'}>
                <PageBoundary>{Page ? <Page onNavigate={navigate} params={params} /> : <NoAccess page={page} module={perm[0]} onNavigate={navigate} />}</PageBoundary>
              </div>
            )}
          </div>
        </main>

        <AnimatePresence>
          {isMobile && drawer && (
            <motion.div className="fixed inset-0 z-[60]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} />
              <motion.div className="app-frame no-scrollbar absolute bottom-0 left-0 top-0 overflow-y-auto overscroll-contain rounded-r-[26px]" initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: 'spring', stiffness: 320, damping: 34 }}>
                <Sidebar page={page} onNavigate={navigate} expanded setExpanded={() => {}} mobile onClose={() => setDrawer(false)} />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <CommandPalette onNavigate={navigate} />
      <Modals />
      <Toasts />
    </div>
  );
}
