// CRM module store: contacts, deals, tasks, calendar, conversations and channel connections of the current
// tenant, persisted per tenant. People, roles, notifications and personal preferences come from the platform.
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { publish, useEvent } from '../../platform/events';
import { QUARTER_END, TODAY_ISO, addDays, dayDiff, toDealValue } from '../../platform/format';
import { initialsOf, personById } from '../../platform/people';
import { LEGACY_KEY, useAccess, useAudit, useMasterData, useStore as usePlatform, useUi as usePlatformUi, useWork } from '../../platform/store';
import { CHANNELS, CONNECTIONS, CONVERSATIONS } from './data/channels';
import { CONTACTS, DEALS, REPS } from './data/seed';
import { SEED_QUOTES } from './data/quotes';
import { tenantSeed } from './data/tenantSeed';
import { messaging } from './services/messaging';
import { useServerSync } from '../../platform/sync/useServerSync';
import { errText } from '../../platform/master/kit';

const HOST = 'vvs';
const keyOf = (tenantId) => `vvs-crm-v2:${tenantId}`;
const TYPING_TIMEOUT = 8000; // ms without a fresh typing:true before the indicator clears itself
/** Settings that belong to the person (account level) rather than to the CRM. */
const PERSONAL = ['timeFormat', 'weekStart'];

export const DEFAULT_SETTINGS = {
  theme: 'emerald',
  radius: 18,
  quota: 250,
  workspace: 'Vạn Vật Số',
  widgets: { kpis: true, insights: true, revenue: true, forecast: true, closing: true, agenda: true },
  notify: { dealMoves: true, overdue: true, digest: false, mentions: true },
  customFields: [],
};

const fresh = (tenantId, orgName) =>
  tenantId === HOST
    ? { deals: DEALS, contacts: CONTACTS, connections: CONNECTIONS, conversations: CONVERSATIONS, quotes: SEED_QUOTES, settings: DEFAULT_SETTINGS }
    : (({ tasks, events, ...rest }) => ({ ...rest, quotes: [], settings: { ...DEFAULT_SETTINGS, workspace: orgName || DEFAULT_SETTINGS.workspace } }))(tenantSeed(tenantId));

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const STAGE_IDS = ['lead', 'qualified', 'proposal', 'negotiation', 'won'];

function clean(s, base) {
  // keep only well-formed records so one bad entry from an older version can't crash a page
  const arr = (v, d, ok = isObj) => (Array.isArray(v) ? v.filter(ok) : d);
  const deals = arr(s.deals, base.deals, (d) => isObj(d) && d.id && typeof d.close === 'string').map((d) => ({ ...d, stage: STAGE_IDS.includes(d.stage) ? d.stage : 'lead', value: Number(d.value) || 0 }));
  // receipts that were still in flight when the page closed will never arrive: settle them
  const conversations = arr(s.conversations, base.conversations, (c) => isObj(c) && c.id && CHANNELS[c.channel]).map((c) => ({
    ...c,
    unread: Number(c.unread) || 0,
    messages: arr(c.messages, []).map((m) => (m.dir === 'out' && (m.status === 'sending' || m.status === 'sent') ? { ...m, status: 'delivered' } : m)),
  }));
  const savedConn = isObj(s.connections) ? s.connections : {};
  const savedSettings = isObj(s.settings) ? s.settings : {};
  const settings = { ...base.settings, ...savedSettings, widgets: { ...base.settings.widgets, ...(isObj(savedSettings.widgets) ? savedSettings.widgets : {}) }, notify: { ...base.settings.notify, ...(isObj(savedSettings.notify) ? savedSettings.notify : {}) } };
  PERSONAL.forEach((k) => delete settings[k]);
  return {
    deals,
    contacts: arr(s.contacts, base.contacts, (c) => isObj(c) && c.id && typeof c.name === 'string'),
    quotes: arr(s.quotes, base.quotes, (q) => isObj(q) && q.id && Array.isArray(q.lines)),
    conversations,
    connections: Object.fromEntries(
      Object.entries(base.connections).map(([k, v]) => {
        const c = isObj(savedConn[k]) ? savedConn[k] : {};
        return [k, { ...v, ...c, settings: { ...(v.settings || {}), ...(isObj(c.settings) ? c.settings : {}) }, ...(v.rules ? { rules: { ...v.rules, ...(isObj(c.rules) ? c.rules : {}) } } : {}) }];
      }),
    ),
    settings,
  };
}

function load(tenantId, orgName) {
  const base = fresh(tenantId, orgName);
  try {
    const raw = localStorage.getItem(keyOf(tenantId)) || (tenantId === HOST ? localStorage.getItem(LEGACY_KEY) : null);
    if (!raw) return base;
    const s = JSON.parse(raw);
    return isObj(s) ? clean(s, base) : base;
  } catch {
    return base;
  }
}

let uid = 100;
const nextId = (p) => `${p}${Date.now().toString(36)}${uid++}`;

function reducer(state, a) {
  switch (a.type) {
    case 'deal/move':
      return {
        ...state,
        deals: state.deals.map((d) => {
          if (d.id !== a.id || d.stage === a.stage) return d;
          if (a.stage === 'won') return { ...d, stage: 'won', close: TODAY_ISO, prevClose: d.close };
          if (d.stage === 'won' && d.prevClose) {
            const { prevClose, ...rest } = d;
            return { ...rest, stage: a.stage, close: prevClose };
          }
          return { ...d, stage: a.stage };
        }),
      };
    case 'deal/add': {
      const deal = { id: a.id, ...a.deal };
      // a deal can't have been won in the future: date it today and keep the planned date for a later move out of Won
      if (deal.stage === 'won' && !(deal.close <= TODAY_ISO)) return { ...state, deals: [{ ...deal, close: TODAY_ISO, prevClose: deal.close }, ...state.deals] };
      return { ...state, deals: [deal, ...state.deals] };
    }
    case 'deal/update':
      return { ...state, deals: state.deals.map((d) => (d.id === a.id ? { ...d, ...a.patch } : d)) };
    case 'contact/add':
      return { ...state, contacts: [{ id: a.id, created: TODAY_ISO, lastContact: TODAY_ISO, status: 'lead', ...a.contact }, ...state.contacts] };
    case 'contact/update':
      return { ...state, contacts: state.contacts.map((c) => (c.id === a.id ? { ...c, ...a.patch } : c)) };
    case 'quote/add':
      return { ...state, quotes: [a.quote, ...state.quotes] };
    case 'quote/update':
      return { ...state, quotes: state.quotes.map((q) => (q.id === a.id ? { ...q, ...a.patch } : q)) };
    case 'quote/remove':
      return { ...state, quotes: state.quotes.filter((q) => q.id !== a.id) };
    case 'contact/remove':
      return { ...state, contacts: state.contacts.filter((c) => c.id !== a.id) };
    case 'contact/touch':
      return { ...state, contacts: state.contacts.map((c) => (c.id === a.id ? { ...c, lastContact: TODAY_ISO } : c)) };
    // ---- messaging ----
    case 'conn/set':
      return { ...state, connections: { ...state.connections, [a.channel]: { ...state.connections[a.channel], ...a.patch } } };
    case 'conv/add':
      return state.conversations.some((c) => c.id === a.conversation.id) ? state : { ...state, conversations: [a.conversation, ...state.conversations] };
    case 'conv/update':
      return { ...state, conversations: state.conversations.map((c) => (c.id === a.id ? { ...c, ...a.patch } : c)) };
    case 'conv/read':
      return { ...state, conversations: state.conversations.map((c) => (c.id === a.id && c.unread ? { ...c, unread: 0 } : c)) };
    case 'msg/add':
      return {
        ...state,
        conversations: state.conversations.map((c) => {
          if (c.id !== a.id || c.messages.some((x) => x.id === a.message.id)) return c;
          const inbound = a.message.dir === 'in';
          return { ...c, messages: [...c.messages, a.message], status: 'open', unread: inbound && !a.active ? c.unread + 1 : c.unread, lastUserAt: inbound ? a.message.at : c.lastUserAt };
        }),
      };
    case 'msg/status':
      return {
        ...state,
        conversations: state.conversations.map((c) => (c.id === a.id ? { ...c, messages: c.messages.map((x) => (x.id === a.messageId ? { ...x, status: a.status } : x)) } : c)),
      };
    case 'settings/set':
      return { ...state, settings: { ...state.settings, ...a.patch } };
    // adapter http: a list read from the server (see platform/sync)
    case 'sync/set':
      return { ...state, [a.key]: a.items };
    case 'reset':
      return a.fresh;
    default:
      return state;
  }
}

/**
 * Narrow CRM records to what a role's data scope allows.
 * Unassigned conversations stay visible to anyone who can open the inbox (shared queue).
 * Contacts linked to a visible deal, task or conversation stay visible so those records still make sense.
 */
export function scopeCrm(state, owners) {
  if (!owners) return state;
  const deals = state.deals.filter((d) => owners.has(d.owner));
  const tasks = state.tasks.filter((t) => owners.has(t.owner || 'ava'));
  const conversations = state.conversations.filter((c) => !c.assignee || owners.has(c.assignee));
  const linked = new Set([...deals.map((d) => d.contact), ...tasks.map((t) => t.contact), ...conversations.map((c) => c.contact)].filter(Boolean));
  const contacts = state.contacts.filter((c) => owners.has(c.owner) || linked.has(c.id));
  return { ...state, deals, tasks, conversations, contacts };
}

const NOTIF_PAGE = { deal: 'deals', won: 'deals', lead: 'contacts', task: 'tasks', message: 'inbox' };

/**
 * Background service: other modules (Projects) ask for the deal list to link records to. The CRM screens keep
 * their state in the provider and write it to storage, so the saved copy is what gets sent.
 */
export function CrmDealsService() {
  const platform = usePlatform();
  const tenantId = platform.state.tenant.id;
  const orgName = platform.state.erp.org.name;
  useEvent('crm.deals.request', (e) => {
    if (e.payload.tenantId !== tenantId) return;
    const deals = load(tenantId, orgName).deals || [];
    publish('crm.deals.snapshot', { tenantId, deals: deals.map((d) => ({ id: d.id, name: d.name, company: d.company, stage: d.stage, owner: d.owner, close: d.close, value: d.value })) });
  });
  return null;
}

const CrmCtx = createContext(null);
const CrmUiCtx = createContext(null);

export function CrmProvider({ children }) {
  const platform = usePlatform();
  const access = useAccess();
  const ui = usePlatformUi();
  const audit = useAudit();
  const md = useMasterData();
  const work = useWork('crm');
  const { tenant, prefs, erp, session, notifications } = platform.state;
  const tenantId = tenant.id;
  const [state, rawDispatch] = useReducer(reducer, undefined, () => load(tenantId, erp.org.name));

  const [typing, setTypingState] = useState({});
  // A lost typing:false (dropped connection, the customer closing the app) must not leave "typing…" up forever:
  // every typing:true arms an auto-clear that a newer typing:true re-arms and typing:false / a message cancels.
  const typingTimers = useRef({});
  const setTyping = useCallback((id, on) => {
    clearTimeout(typingTimers.current[id]);
    delete typingTimers.current[id];
    if (on) typingTimers.current[id] = setTimeout(() => setTyping(id, false), TYPING_TIMEOUT);
    setTypingState((t) => (!!t[id] === !!on ? t : { ...t, [id]: !!on }));
  }, []);
  const clearTyping = useCallback(() => {
    Object.values(typingTimers.current).forEach(clearTimeout);
    typingTimers.current = {};
    setTypingState({});
  }, []);
  useEffect(() => () => Object.values(typingTimers.current).forEach(clearTimeout), []);

  const stateRef = useRef(state);
  stateRef.current = state;
  const ctxRef = useRef(null);
  ctxRef.current = { access, platform, audit, md, toast: ui.toast };

  const dispatch = useCallback(
    (a) => {
      if (!a) return;
      const { access: acc, platform: pf, audit: log, md: master, toast } = ctxRef.current;
      const st = stateRef.current;
      // a company becomes an ERP partner once there's business with it (Q52: leads stay in the CRM)
      const ensurePartner = (company, owner) => {
        if (!company || master.partnerByName(company)) return;
        const p = master.addPartner({ name: company, owner, source: 'crm' }, 'crm');
        toast(`${company} added to the partner directory as ${p.code}`);
      };
      switch (a.type) {
        case 'reset':
          // "Reset demo data": the whole demo, every module and the directory, back to the seed
          messaging.reset?.();
          clearTyping();
          pf.dispatch({ type: 'reset' });
          rawDispatch({ type: 'reset', fresh: fresh(tenantId, pf.state.erp.org.name) });
          return;
        case 'notif/add':
          pf.dispatch({ type: 'notif/add', n: { module: 'crm', page: NOTIF_PAGE[a.n.kind], ...a.n } });
          return;
        case 'notif/readAll':
          pf.dispatch({ type: 'notif/readAll', module: 'crm' });
          return;
        case 'settings/set': {
          const personal = Object.fromEntries(Object.entries(a.patch).filter(([k]) => PERSONAL.includes(k)));
          const own = Object.fromEntries(Object.entries(a.patch).filter(([k]) => !PERSONAL.includes(k)));
          if (Object.keys(personal).length) pf.dispatch({ type: 'prefs/set', patch: personal });
          if (Object.keys(own).length) rawDispatch({ type: 'settings/set', patch: own });
          return;
        }
        case 'task/add':
        case 'task/toggle':
        case 'task/update':
        case 'task/delete':
        case 'task/restore':
        case 'task/insert':
        case 'event/add':
          // tasks and calendar are an ERP-wide service; the CRM's are tagged module: 'crm'
          pf.dispatch({ ...a, module: 'crm', actor: acc.me.id });
          return;
        case 'deal/add': {
          const id = nextId('d');
          rawDispatch({ ...a, id });
          log('deal.created', `${a.deal.company} · ${a.deal.name}`, 'crm');
          publish('crm.deal.created', { tenantId, deal: { id, ...a.deal } });
          if (a.deal.stage === 'won') {
            ensurePartner(a.deal.company, a.deal.owner);
            publish('crm.deal.won', { tenantId, deal: { id, ...a.deal } });
          }
          return id;
        }
        case 'deal/move': {
          const d = st.deals.find((x) => x.id === a.id);
          rawDispatch(a);
          if (d && d.stage !== a.stage) {
            log('deal.moved', `${d.company} · ${d.name}`, 'crm', `${d.stage} → ${a.stage}`);
            publish('crm.deal.moved', { tenantId, deal: { ...d, stage: a.stage }, from: d.stage });
            if (a.stage === 'won') {
              ensurePartner(d.company, d.owner);
              publish('crm.deal.won', { tenantId, deal: { ...d, stage: 'won' } });
            }
          }
          return;
        }
        case 'contact/add': {
          const id = nextId('c');
          rawDispatch({ ...a, id });
          log('contact.created', a.contact.name, 'crm');
          publish('crm.contact.created', { tenantId, contact: { id, ...a.contact } });
          if (a.contact.status && a.contact.status !== 'lead') ensurePartner(a.contact.company, a.contact.owner);
          return id;
        }
        case 'contact/update': {
          const c = st.contacts.find((x) => x.id === a.id);
          rawDispatch(a);
          if (c && a.patch.status && a.patch.status !== 'lead' && c.status === 'lead') ensurePartner(a.patch.company || c.company, c.owner);
          return;
        }
        case 'contact/remove': {
          const c = st.contacts.find((x) => x.id === a.id);
          if (!c) return;
          rawDispatch(a);
          log('contact.deleted', c.name, 'crm');
          publish('crm.contact.deleted', { tenantId, contact: { id: c.id, name: c.name, company: c.company } });
          return;
        }
        case 'quote/add': {
          const quote = { id: nextId('q'), number: master.takeCode('quote'), status: 'draft', createdBy: acc.me.id, createdAt: TODAY_ISO, validUntil: addDays(TODAY_ISO, master.business.quoteValidDays || 30), ...a.quote };
          rawDispatch({ type: 'quote/add', quote });
          log('quote.created', `${quote.number} · ${quote.company}`, 'crm');
          return quote;
        }
        case 'quote/update': {
          const q = st.quotes.find((x) => x.id === a.id);
          rawDispatch(a);
          if (q && a.patch.status && a.patch.status !== q.status) {
            log(`quote.${a.patch.status}`, `${q.number} · ${q.company}`, 'crm');
            if (a.patch.status === 'accepted') {
              publish('crm.quote.accepted', { tenantId, quote: { ...q, ...a.patch } });
              const deal = st.deals.find((d) => d.id === q.deal);
              if (deal) rawDispatch({ type: 'deal/update', id: deal.id, patch: { value: toDealValue(a.patch.net ?? q.net, q.currency) } });
            }
          }
          return;
        }
        case 'conn/set': {
          const prev = st.connections[a.channel]?.status;
          const next = a.patch?.status;
          rawDispatch(a);
          if (next && next !== prev) log(next === 'disconnected' ? 'channel.disconnected' : 'channel.connected', CHANNELS[a.channel]?.label || a.channel, 'crm', a.patch.account || '');
          return;
        }
        default:
          // erp/* and session/* actions dispatched from CRM screens (e.g. Exit preview) go to the platform
          if (/^(erp|session|prefs|platform)\//.test(a.type)) pf.dispatch(a);
          else rawDispatch(a);
      }
    },
    [clearTyping, tenantId],
  );

  useEffect(() => {
    try {
      localStorage.setItem(keyOf(tenantId), JSON.stringify(state));
    } catch {
      /* storage unavailable: keep working in memory */
    }
  }, [state, tenantId]);

  // adapter http: contacts, deals and quotes live on the server when the build and organization say so
  const collections = useMemo(
    () => [
      { name: 'contacts', path: '/crm/contacts', items: state.contacts, set: (items) => rawDispatch({ type: 'sync/set', key: 'contacts', items }) },
      { name: 'deals', path: '/crm/deals', items: state.deals, set: (items) => rawDispatch({ type: 'sync/set', key: 'deals', items }) },
      { name: 'quotes', path: '/crm/quotes', items: state.quotes, set: (items) => rawDispatch({ type: 'sync/set', key: 'quotes', items }) },
    ],
    [state.contacts, state.deals, state.quotes],
  );
  useServerSync({ tenantId, gate: ['crm', 'contacts'], who: session.viewAs || session.userId, collections, onError: (e) => ui.toast(errText(e), { tone: 'error' }) });

  // Live messaging events (mock adapter in the demo, SSE from the backend in production).
  // The demo's mock conversations belong to the host tenant only.
  const activeConv = useRef(null); // conversation currently open in Inbox
  const toastRef = useRef(ui.toast);
  toastRef.current = ui.toast;
  useEffect(() => {
    if (tenantId !== HOST && messaging.mode !== 'live') return undefined;
    return messaging.subscribe((e) => {
      if (!e || !e.type) return;
      const st = stateRef.current;
      const short = (ch) => CHANNELS[ch]?.short || ch;
      if (e.type === 'message.created') {
        if (!e.message) return;
        const conv = st.conversations.find((c) => c.id === e.conversationId);
        const active = activeConv.current === e.conversationId;
        rawDispatch({ type: 'msg/add', id: e.conversationId, message: e.message, active });
        if (e.message.dir === 'in' && conv && !conv.messages.some((x) => x.id === e.message.id)) {
          setTyping(e.conversationId, false);
          if (!active) {
            dispatch({ type: 'notif/add', n: { title: `${conv.name} on ${short(conv.channel)}: ${String(e.message.text || '').slice(0, 60)}`, kind: 'message', conversation: conv.id } });
            toastRef.current(`New ${short(conv.channel)} message from ${conv.name}`, { conversation: conv.id });
          }
        }
      } else if (e.type === 'message.status') rawDispatch({ type: 'msg/status', id: e.conversationId, messageId: e.messageId, status: e.status });
      else if (e.type === 'conversation.created') {
        const c = e.conversation;
        if (!c?.id || !CHANNELS[c.channel] || st.conversations.some((x) => x.id === c.id)) return; // unknown channel or a replayed event
        rawDispatch({ type: 'conv/add', conversation: { unread: 0, messages: [], ...c } });
        dispatch({ type: 'notif/add', n: { title: `New ${short(c.channel)} conversation: ${c.name}`, kind: 'message', conversation: c.id } });
        toastRef.current(`New ${short(c.channel)} conversation from ${c.name}`, { conversation: c.id });
      } else if (e.type === 'typing' && e.conversationId) setTyping(e.conversationId, !!e.typing);
    });
  }, [dispatch, setTyping, tenantId]);

  // a manager decided on a discount: the quote can go out (approved) or goes back to its author (rejected)
  useEvent('platform.approval.decided', (e) => {
    const ap = e.payload.approval;
    if (e.payload.tenantId !== tenantId || ap.module !== 'crm' || !ap.payload?.quoteId) return;
    rawDispatch({ type: 'quote/update', id: ap.payload.quoteId, patch: { status: ap.status === 'approved' ? 'approved' : 'draft', approval: { id: ap.id, status: ap.status, note: ap.note, by: ap.decidedBy } } });
  });

  // Marketing announces a qualified lead: it lands in the CRM as a new lead (once per e-mail address)
  useEvent('marketing.lead.qualified', (e) => {
    const x = e.payload;
    if (x.tenantId !== tenantId) return;
    const st = stateRef.current;
    if (x.email && st.contacts.some((c) => (c.email || '').toLowerCase() === x.email.toLowerCase())) return;
    dispatch({ type: 'contact/add', contact: { name: x.name, title: '', company: x.company, email: x.email || '', phone: '', source: 'marketing', owner: st.contacts[0]?.owner || ctxRef.current.access.me.id } });
  });

  const crmNotifs = useMemo(() => notifications.filter((n) => n.module === 'crm'), [notifications]);
  // what CRM screens read as `state`: CRM records + the merged settings, the directory and the CRM notifications
  const full = useMemo(
    () => ({ ...state, tasks: work.tasks, events: work.events, settings: { ...state.settings, timeFormat: prefs.timeFormat, weekStart: prefs.weekStart }, erp, session, notifications: crmNotifs, tenant }),
    [state, work.tasks, work.events, prefs.timeFormat, prefs.weekStart, erp, session, crmNotifs, tenant],
  );
  const view = useMemo(() => scopeCrm(full, access.owners), [full, access.owners]);
  const store = useMemo(() => ({ state: view, fullState: full, dispatch, access }), [view, full, dispatch, access]);
  const crmUi = useMemo(() => ({ ...ui, typing, activeConv }), [ui, typing]);

  return (
    <CrmCtx.Provider value={store}>
      <CrmUiCtx.Provider value={crmUi}>{children}</CrmUiCtx.Provider>
    </CrmCtx.Provider>
  );
}

/** CRM screens: { state (scoped to the role's data), fullState, dispatch, access } */
export const useStore = () => useContext(CrmCtx);
/** Platform UI (toasts, modal) plus the inbox's typing indicators */
export const useUi = () => useContext(CrmUiCtx);
export { useAccess };

/** { id, name, nick, role, initials } for a tenant user id; unknown ids get a neutral placeholder */
export const repById = (id) => {
  const u = personById(id);
  if (u) return { id: u.id, name: u.name, nick: u.nick, role: u.title, initials: initialsOf(u.name), status: u.status };
  const legacy = REPS.find((r) => r.id === id);
  return legacy || { id: id || 'unknown', name: 'Unassigned', role: '', initials: '—' };
};
export const SELLING_ROLES = ['crm-admin', 'sales-manager', 'team-lead', 'sales-rep'];
/** Users who can own CRM records (active, with a selling role), sorted by name */
export function useReps({ includeInactive = false } = {}) {
  const { state } = usePlatform();
  const users = state.erp.users;
  return useMemo(
    () =>
      users
        .filter((u) => SELLING_ROLES.includes(u.access?.crm) && (includeInactive || u.status === 'active'))
        .map((u) => repById(u.id))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [users, includeInactive],
  );
}

const STAGES = ['lead', 'qualified', 'proposal', 'negotiation', 'won'];
export const STAGE_META = {
  lead: { label: 'Lead', prob: 10 },
  qualified: { label: 'Qualified', prob: 30 },
  proposal: { label: 'Proposal', prob: 55 },
  negotiation: { label: 'Negotiation', prob: 80 },
  won: { label: 'Won', prob: 100 },
};
export { STAGES };

const inQuarter = (iso) => iso >= '2026-10-01' && iso <= QUARTER_END;

// All derived numbers in one place, so every page follows the same pipeline.
export function useMetrics() {
  const { state } = useStore();
  return useMemo(() => {
    const { deals, tasks, contacts, settings } = state;
    const q = Number(settings.quota);
    const quota = q > 0 ? q : 250;
    const contactById = Object.fromEntries(contacts.map((c) => [c.id, c]));

    const won = deals.filter((d) => d.stage === 'won' && inQuarter(d.close));
    const open = deals.filter((d) => d.stage !== 'won');
    const sum = (arr) => arr.reduce((s, d) => s + d.value, 0);
    const revenueWon = sum(won);
    const openPipeline = sum(open);
    const commit = revenueWon + sum(open.filter((d) => d.stage === 'negotiation' || d.stage === 'proposal'));
    const bestCase = commit + sum(open.filter((d) => d.stage === 'qualified'));
    const gap = Math.max(0, quota - revenueWon);
    const quotaPct = Math.round((revenueWon / quota) * 100);
    // open pipeline over what's left to close; once quota is met there is nothing left, so measure against the full quota
    const coverage = gap > 0 ? openPipeline / gap : openPipeline / quota;
    const closingSoon = open.filter((d) => {
      const dd = dayDiff(d.close);
      return dd >= 0 && dd <= 7;
    });
    const weeksLeft = Math.ceil(dayDiff(QUARTER_END) / 7);

    const openTasks = tasks.filter((t) => !t.done);
    const overdue = openTasks.filter((t) => dayDiff(t.due) < 0);
    const today = tasks.filter((t) => t.due === TODAY_ISO);
    const todayOpen = today.filter((t) => !t.done);
    const upcoming = openTasks.filter((t) => dayDiff(t.due) > 0);
    const dueNow = overdue.length + todayOpen.length;

    const newLeads = contacts.filter((c) => c.created >= '2026-11-01').length;
    // longest-untouched prospect/customer, but only once it has actually gone quiet (a week or more)
    const stale = contacts
      .filter((c) => c.status !== 'lead' && c.lastContact)
      .map((c) => ({ ...c, days: -dayDiff(c.lastContact) }))
      .filter((c) => c.days >= 7)
      .sort((a, b) => b.days - a.days)[0];

    // funnel: deals that got at least this far. Won deals from earlier quarters are left out, like on the board.
    const funnelDeals = deals.filter((d) => d.stage !== 'won' || inQuarter(d.close));
    const reached = (stage) => {
      const idx = STAGES.indexOf(stage);
      return funnelDeals.filter((d) => STAGES.indexOf(d.stage) >= idx).length;
    };

    const conversations = state.conversations;
    const unreadConversations = conversations.filter((c) => c.unread > 0).length;
    const connectedChannels = Object.entries(state.connections).filter(([, c]) => c.status !== 'disconnected').map(([k]) => k);

    return {
      conversations, unreadConversations, connectedChannels,
      quota, won, open, revenueWon, openPipeline, commit, bestCase, gap, quotaPct, coverage, quotaMet: gap === 0,
      closingSoon, closingSoonValue: sum(closingSoon), weeksLeft,
      openTasks, overdue, today, todayOpen, upcoming, dueNow,
      newLeads, stale, contactById, reached,
    };
  }, [state]);
}
