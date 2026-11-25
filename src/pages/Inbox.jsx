import { AnimatePresence, motion } from 'framer-motion';
import { PenSquare, Plug } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import ContextPanel from '../components/inbox/ContextPanel';
import ConversationList, { lastAt } from '../components/inbox/ConversationList';
import Thread from '../components/inbox/Thread';
import { useCrm } from '../components/Modals';
import { Btn, EASE, PageHeader, Reveal, cx } from '../components/ui';
import { CUSTOMER_CHANNELS } from '../data/channels';
import { demoNow, replyWindow } from '../lib/messaging';
import { useMetrics, useStore, useUi } from '../store';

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

export default function Inbox({ onNavigate, params }) {
  const { state, dispatch } = useStore();
  const { openModal, activeConv } = useUi();
  const { me, can } = useCrm();
  const m = useMetrics();
  const tf = state.settings.timeFormat;
  const wide = useMedia('(min-width: 1024px)'); // lg: list + thread side by side
  const xl = useMedia('(min-width: 1280px)'); // xl: context panel docked

  const [query, setQuery] = useState('');
  const [channel, setChannel] = useState('all');
  const [view, setViewState] = useState('open');
  const [selected, setSelected] = useState(params?.conversation || null);
  // the open conversation stays listed in Unread / Mine after it stops matching (it is marked read as soon as it opens)
  const [sticky, setSticky] = useState(params?.conversation || null);
  const [pane, setPane] = useState(params?.conversation ? 'thread' : 'list');
  const [contextOpen, setContextOpen] = useState(false);
  const [now, setNow] = useState(demoNow);
  const target = useRef(params?.conversation || null); // conversation we were asked to open

  const setView = (v) => {
    setViewState(v);
    setSticky(null);
  };

  // re-evaluate reply windows every 30s and whenever messages change
  useEffect(() => {
    const t = setInterval(() => setNow(demoNow()), 30000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => setNow(demoNow()), [state.conversations]);

  useEffect(() => {
    if (!params?.conversation) return;
    const c = state.conversations.find((x) => x.id === params.conversation);
    if (!c) {
      // unknown / deleted conversation: don't block the default selection
      target.current = null;
      return;
    }
    target.current = c.id;
    setSelected(c.id);
    setPane('thread');
    // make sure the conversation is visible in the list
    setQuery('');
    setChannel('all');
    setViewState(c.status === 'closed' ? 'closed' : 'open');
    setSticky(c.id);
    if (!c.messages.length && !c.createdAt) dispatch({ type: 'conv/update', id: c.id, patch: { createdAt: demoNow() } });
  }, [params]); // eslint-disable-line

  const convs = state.conversations;
  const channels = CUSTOMER_CHANNELS.filter((ch) => m.connectedChannels.includes(ch) || convs.some((c) => c.channel === ch));

  const inView = (c) =>
    view === 'closed'
      ? c.status === 'closed'
      : c.status !== 'closed' && (view === 'open' || c.id === sticky || (view === 'unread' && c.unread > 0) || (view === 'mine' && c.assignee === me.id));

  const { items, counts } = useMemo(() => {
    const s = query.trim().toLowerCase();
    const matches = (c) => !s || `${c.name} ${c.org || ''} ${c.handle || ''} ${c.messages.map((x) => x.text).join(' ')}`.toLowerCase().includes(s);
    const base = convs.filter((c) => inView(c) && matches(c));
    const cnt = { all: base.length };
    base.forEach((c) => (cnt[c.channel] = (cnt[c.channel] || 0) + 1));
    return { items: base.filter((c) => channel === 'all' || c.channel === channel).sort((a, b) => lastAt(b) - lastAt(a)), counts: cnt };
  }, [convs, query, channel, view, sticky, me.id]); // eslint-disable-line

  const conv = convs.find((c) => c.id === selected) || null;

  // reopened (button, reply, or a new inbound message) while looking at Closed: follow it to Open
  const seenStatus = useRef(null);
  useEffect(() => {
    const prev = seenStatus.current;
    seenStatus.current = conv ? { id: conv.id, status: conv.status } : null;
    if (conv && prev?.id === conv.id && prev.status === 'closed' && conv.status !== 'closed' && view === 'closed') {
      target.current = conv.id;
      setViewState('open');
      setSticky(conv.id);
    }
  }, [conv?.id, conv?.status]); // eslint-disable-line

  // desktop: keep something selected
  useEffect(() => {
    if (target.current) {
      // wait until the filters have been reset and the requested conversation is listed
      if (selected === target.current && items.some((c) => c.id === target.current)) target.current = null;
      return;
    }
    if (wide && items[0] && !items.some((c) => c.id === selected)) {
      setSelected(items[0].id);
      setSticky(items[0].id);
    }
  }, [wide, items, selected]);

  const threadVisible = wide || (pane === 'thread' && !!conv);
  const listVisible = wide || !threadVisible;
  const compact = !wide && threadVisible; // phone/tablet thread view uses the full height

  // tell the store which conversation is on screen, and mark it read
  useEffect(() => {
    activeConv.current = threadVisible && conv ? conv.id : null;
    return () => {
      activeConv.current = null;
    };
  }, [threadVisible, conv?.id]); // eslint-disable-line
  useEffect(() => {
    if (threadVisible && conv?.unread) dispatch({ type: 'conv/read', id: conv.id });
  }, [threadVisible, conv?.id, conv?.unread]); // eslint-disable-line

  // Esc closes the sliding details panel (but leaves an open dialog to handle its own Esc)
  const overlay = !xl && contextOpen;
  useEffect(() => {
    if (!overlay) return;
    const onKey = (e) => e.key === 'Escape' && !document.querySelector('[role=dialog]') && setContextOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [overlay]);

  const rule = conv ? replyWindow(conv, now) : null;
  const openCount = convs.filter((c) => c.status !== 'closed').length;
  const liveChannels = m.connectedChannels.filter((c) => c !== 'slack').length;

  const select = (id) => {
    setSelected(id);
    setSticky(id);
    setPane('thread');
  };
  const back = () => {
    setPane('list');
    setContextOpen(false);
  };

  return (
    <div className={cx('flex h-full min-h-0 flex-col px-4 sm:px-5', compact ? 'pb-2 pt-1' : 'pb-4 pt-[26px]')}>
      {!compact && (
      <PageHeader
        eyebrow="Conversations"
        title="Inbox"
        subtitle={`${openCount} open conversation${openCount === 1 ? '' : 's'} across ${liveChannels} channel${liveChannels === 1 ? '' : 's'}. Replies go out on the channel the customer used.`}
        actions={
          (can('channels') || can('inbox', 'reply')) && (
            <>
              {can('channels') && (
                <Btn variant="soft" icon={Plug} onClick={() => onNavigate('integrations')}>
                  Channels
                </Btn>
              )}
              {can('inbox', 'reply') && (
                <Btn icon={PenSquare} onClick={() => openModal('message')}>
                  New message
                </Btn>
              )}
            </>
          )
        }
      />
      )}

      <Reveal i={1} className={cx('flex min-h-0 flex-1 gap-3', compact ? 'mt-0' : 'mt-4', wide && 'min-h-[460px]')}>
        {listVisible && (
          <section aria-label="Conversation list" className="flex min-h-0 w-full flex-col overflow-hidden rounded-card bg-soft ring-1 ring-black/[.035] lg:w-[318px] lg:shrink-0">
            <ConversationList
              items={items}
              channels={channels}
              counts={counts}
              activeId={wide ? selected : null}
              onSelect={select}
              query={query}
              setQuery={setQuery}
              channel={channel}
              setChannel={setChannel}
              view={view}
              setView={setView}
              now={now}
              tf={tf}
            />
          </section>
        )}

        {threadVisible && (
          <section aria-label="Conversation" className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-card bg-soft ring-1 ring-black/[.035]">
            {/* keyed per conversation: scroll position, template modal, sending state and message nodes never leak between threads */}
            <Thread key={conv?.id || 'none'} conv={conv} rule={rule} now={now} onBack={back} showBack={!wide} onToggleContext={() => setContextOpen((v) => !v)} contextOpen={contextOpen} onNavigate={onNavigate} none={convs.length === 0} />

            {/* below xl the contact panel slides over the thread */}
            <AnimatePresence>
              {!xl && contextOpen && conv && (
                <motion.div
                  initial={{ x: 24, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ x: 24, opacity: 0 }}
                  transition={{ duration: 0.25, ease: EASE }}
                  className="absolute inset-y-2 right-2 z-20 w-[min(300px,calc(100%-16px))] overflow-hidden rounded-[20px] bg-soft shadow-pop ring-1 ring-black/[.05] max-sm:left-2 max-sm:w-auto"
                >
                  <ContextPanel conv={conv} onNavigate={onNavigate} onClose={() => setContextOpen(false)} />
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        )}

        {xl && conv && (
          <aside aria-label="Contact details" className={cx('flex min-h-0 w-[284px] shrink-0 flex-col overflow-hidden rounded-card bg-soft ring-1 ring-black/[.035]')}>
            <ContextPanel conv={conv} onNavigate={onNavigate} />
          </aside>
        )}
      </Reveal>
    </div>
  );
}
