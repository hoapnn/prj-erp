import { motion } from 'framer-motion';
import { ArrowLeft, Check, CheckCheck, CircleAlert, Clock, Hash, Inbox as InboxIcon, MessageCircle, PanelRight, RotateCcw, Tag } from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CHANNELS } from '../../data/channels';
import { dayLabel, demoNow, fmtClock, replyWindow } from '../../lib/messaging';
import { messaging } from '../../services/messaging';
import { repById, useStore, useUi } from '../../store';
import { ChannelTile } from '../ChannelIcon';
import { useCrm } from '../Modals';
import { Avatar, EASE, Empty, cx } from '../../../../ui/ui';
import Composer, { WindowBanner } from './Composer';
import TemplateModal, { templateHoursOk } from './TemplateModal';

function Status({ status }) {
  if (status === 'sending') return <Clock size={11} className="text-ink-4" aria-label="Sending" />;
  if (status === 'sent') return <Check size={12} strokeWidth={2.6} className="text-ink-4" aria-label="Sent" />;
  if (status === 'delivered') return <CheckCheck size={12} strokeWidth={2.6} className="text-ink-4" aria-label="Delivered" />;
  if (status === 'read') return <CheckCheck size={12} strokeWidth={2.6} className="text-brand-500" aria-label="Read" />;
  if (status === 'failed') return <CircleAlert size={12} strokeWidth={2.6} className="text-[#d24545]" aria-label="Failed" />;
  return null;
}

function Bubble({ m, tf, onRetry, busy, canRetry = true }) {
  const out = m.dir === 'out';
  const author = out && m.author && m.author !== 'ava' ? repById(m.author) : null;
  // no `layout` here: inside a scrolling log it animated bubbles from stale offsets whenever the composer resized
  return (
    <motion.div initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.25, ease: EASE }} className={cx('flex items-end gap-2', out ? 'justify-end' : 'justify-start')}>
      <div className={cx('flex max-w-[min(78%,520px)] flex-col', out ? 'items-end' : 'items-start')}>
        <div
          className={cx(
            'whitespace-pre-wrap px-3.5 py-2.5 text-[13.5px] leading-relaxed [overflow-wrap:anywhere]',
            out ? 'rounded-2xl rounded-br-md bg-brand-600 text-white shadow-[0_6px_16px_-10px_rgb(var(--b-700)/.8)]' : 'rounded-2xl rounded-bl-md bg-white text-ink shadow-chip',
            m.template && 'bg-brand-700',
            (m.status === 'failed' || m.status === 'retried') && 'opacity-60',
          )}
        >
          {m.template && <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.08em] text-white/65">Template · {m.template}</span>}
          {m.tag && (
            <span className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.08em] text-white/65">
              <Tag size={10} strokeWidth={2.6} /> Human agent tag
            </span>
          )}
          {m.text}
        </div>
        <div className="mt-1 flex items-center gap-1.5 px-1 text-[10.5px] font-medium text-ink-4">
          {author && <span className="font-semibold text-ink-3">{author.initials}</span>}
          <span>{fmtClock(m.at, tf)}</span>
          {out && <Status status={m.status} />}
          {m.status === 'retried' && <span className="font-semibold">Resent</span>}
          {m.status === 'failed' && canRetry && (
            <button
              onClick={() => onRetry(m)}
              disabled={busy}
              className="relative flex items-center gap-0.5 font-bold text-[#d24545] before:absolute before:-inset-x-2 before:-inset-y-3 before:content-[''] hover:underline disabled:opacity-50"
            >
              <RotateCcw size={10} strokeWidth={2.6} /> Retry
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function Typing() {
  return (
    <div className="flex justify-start" aria-live="polite" aria-label="Customer is typing">
      <div className="flex items-center gap-1 rounded-2xl rounded-bl-md bg-white px-3.5 py-3 shadow-chip">
        {[0, 1, 2].map((i) => (
          <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-ink-4" animate={{ y: [0, -3, 0], opacity: [0.4, 1, 0.4] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />
        ))}
      </div>
    </div>
  );
}

/** Assignee picker: ERP people this user may hand the conversation to (the current assignee always stays listed) */
export function AssigneeSelect({ conv, className }) {
  const { dispatch } = useStore();
  const { can, deny, assignees } = useCrm();
  const ok = can('inbox', 'assign');
  const options = !conv.assignee || assignees.some((r) => r.id === conv.assignee) ? assignees : [...assignees, repById(conv.assignee)];
  return (
    <select
      value={conv.assignee || ''}
      onChange={(e) => ok && dispatch({ type: 'conv/update', id: conv.id, patch: { assignee: e.target.value || null } })}
      disabled={!ok}
      title={ok ? undefined : deny('inbox', 'assign')}
      aria-label="Assignee"
      className={cx(className, 'disabled:cursor-not-allowed disabled:opacity-70')}
    >
      <option value="">Unassigned</option>
      {options.map((r) => (
        <option key={r.id} value={r.id}>
          {r.name}
        </option>
      ))}
    </select>
  );
}

export default function Thread({ conv, rule, now, onBack, showBack = true, onToggleContext, contextOpen, onNavigate, none = false }) {
  const { state, dispatch } = useStore();
  const { toast, typing } = useUi();
  const { me, can, deny } = useCrm();
  const canReply = can('inbox', 'reply');
  const canClose = can('inbox', 'close');
  const tf = state.settings.timeFormat;
  const scroller = useRef(null);
  const atBottom = useRef(true);
  const [tplOpen, setTplOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const busy = useRef(false); // sync guard against double sends / double retries
  const ch = conv ? CHANNELS[conv.channel] : null;
  const connection = conv ? state.connections[conv.channel] : null;
  const slack = state.connections.slack;
  const isTyping = !!(conv && typing[conv.id]);

  const shownId = useRef(null);
  const seenLen = useRef(0);
  const len = conv?.messages.length || 0;
  const lastMsg = conv?.messages[len - 1];
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (shownId.current !== conv?.id) {
      // (re)opened a conversation: jump straight to the latest message
      shownId.current = conv?.id;
      seenLen.current = len;
      atBottom.current = true;
      el.scrollTop = el.scrollHeight;
      return;
    }
    // follow new messages / the typing bubble only if the agent is near the bottom, or has just sent a message
    const justSent = len > seenLen.current && lastMsg?.dir === 'out';
    seenLen.current = len;
    if (atBottom.current || justSent) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [conv?.id, len, isTyping]); // eslint-disable-line

  // keep the latest message in view when the log shrinks (composer grows, banner changes, mobile keyboard)
  const hasConv = !!conv;
  useEffect(() => {
    const el = scroller.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (atBottom.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasConv]);

  if (!conv)
    return none ? (
      <Empty icon={InboxIcon} title="No conversations yet" text="Conversations assigned to you, and new ones waiting in the shared queue, show up here." />
    ) : (
      <Empty icon={MessageCircle} title="Pick a conversation" text="Messages from every connected channel land here." />
    );

  const send = async ({ text, template }) => {
    if (busy.current) return false;
    if (!canReply) {
      toast(deny('inbox', 'reply'), { tone: 'error' });
      return false;
    }
    // the window may have closed since this screen last re-rendered: check again against the live clock
    if (!connection || connection.status === 'disconnected') {
      toast(`${ch.label} is disconnected. Reconnect it to send messages.`);
      return false;
    }
    const live = replyWindow(conv, demoNow());
    if (template) {
      if (!templateHoursOk(conv.channel)) {
        toast('ZBS templates can only be sent between 06:00 and 22:00 (UTC+7).');
        return false;
      }
    } else if (!live.canText) {
      toast(live.needsTemplate ? 'The reply window has closed. Send an approved template instead.' : 'You can’t reply to this conversation until the customer writes again.');
      return false;
    }
    const tag = !template && live.kind === 'tag' ? live.tag : undefined;
    busy.current = true;
    setSending(true);
    try {
      const msg = await messaging.sendMessage({ conversation: conv, text, template, tag });
      dispatch({ type: 'msg/add', id: conv.id, message: msg, active: true });
      // whoever answers an unassigned conversation takes it
      if (!conv.assignee) dispatch({ type: 'conv/update', id: conv.id, patch: { assignee: me.id } });
      return true;
    } catch (e) {
      toast(e.message || 'Message could not be sent');
      return false;
    } finally {
      busy.current = false;
      setSending(false);
    }
  };

  const retry = async (x) => {
    const ok = await send({ text: x.text, template: x.template });
    if (ok) dispatch({ type: 'msg/status', id: conv.id, messageId: x.id, status: 'retried' });
  };

  const shareSlack = async () => {
    const lastIn = [...conv.messages].reverse().find((m) => m.dir === 'in');
    try {
      const r = await messaging.notifySlack({ channel: slack.channel, text: `${conv.name} on ${ch.short}: “${lastIn?.text || ''}”` });
      toast(`Shared to ${r.channel || slack.channel} in Slack`);
    } catch (e) {
      toast(e.message || 'Slack is unavailable');
    }
  };

  let lastDay = null;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2.5 border-b border-black/[.05] px-3 py-2.5 sm:px-4">
        {showBack && (
          <button onClick={onBack} className="-ml-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-white lg:hidden" aria-label="Back to conversations">
            <ArrowLeft size={18} />
          </button>
        )}
        <Avatar name={conv.name} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-bold tracking-[-0.01em] text-ink">{conv.name}</p>
          <p className="flex min-w-0 items-center gap-1.5 text-[11.5px] text-ink-4">
            <ChannelTile channel={conv.channel} size={14} rounded="rounded-[4px]" />
            <span className="truncate">{[ch.label, conv.handle].filter(Boolean).join(' · ')}</span>
          </p>
        </div>
        {/* fixed width: the people list comes from the ERP directory and must not resize the header as it grows */}
        <AssigneeSelect conv={conv} className="hidden h-9 w-[120px] rounded-full bg-white px-3 text-[12px] font-semibold text-ink-2 shadow-chip outline-none sm:block" />
        {slack && slack.status !== 'disconnected' && canReply && (
          <button onClick={shareSlack} className="hidden h-9 min-w-9 items-center justify-center gap-1.5 rounded-full bg-white px-2.5 text-[12px] font-semibold text-ink-2 shadow-chip hover:bg-soft md:flex" title={`Share to ${slack.channel} in Slack`} aria-label="Share to Slack">
            <Hash size={13} /> <span className="hidden 2xl:inline">Share to Slack</span>
          </button>
        )}
        <button
          onClick={() => {
            if (!canClose) return;
            dispatch({ type: 'conv/update', id: conv.id, patch: { status: conv.status === 'closed' ? 'open' : 'closed' } });
            toast(conv.status === 'closed' ? 'Conversation reopened' : 'Conversation closed');
          }}
          disabled={!canClose}
          title={canClose ? undefined : deny('inbox', 'close')}
          aria-label={conv.status === 'closed' ? 'Reopen conversation' : 'Close conversation'}
          className={cx(
            'flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 sm:h-9 sm:min-w-9',
            conv.status === 'closed' ? 'bg-white text-ink-2 shadow-chip enabled:hover:bg-soft' : 'bg-ink text-white enabled:hover:bg-ink-2',
          )}
        >
          {conv.status === 'closed' ? <RotateCcw size={13} /> : <Check size={13} strokeWidth={2.6} />}
          <span className="hidden sm:inline">{conv.status === 'closed' ? 'Reopen' : 'Close'}</span>
        </button>
        <button onClick={onToggleContext} className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-full transition sm:h-9 sm:w-9 xl:hidden', contextOpen ? 'bg-ink text-white' : 'text-ink-2 hover:bg-white')} aria-label="Contact details" aria-pressed={contextOpen}>
          <PanelRight size={16} />
        </button>
      </div>

      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
        }}
        className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 py-4 sm:px-5"
        role="log"
        aria-label={`Messages with ${conv.name}`}
      >
        {conv.messages.length === 0 && <p className="py-10 text-center text-[12.5px] text-ink-4">No messages yet. {!canReply ? '' : rule.canText ? 'Say hello below.' : rule.needsTemplate ? 'Start with an approved template below.' : ''}</p>}
        {conv.messages.map((m) => {
          const d = dayLabel(m.at);
          const sep = d !== lastDay;
          lastDay = d;
          return (
            <Fragment key={m.id}>
              {sep && (
                <div className="flex items-center gap-3 py-1.5">
                  <span className="h-px flex-1 bg-black/[.06]" />
                  <span className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-ink-4">{d}</span>
                  <span className="h-px flex-1 bg-black/[.06]" />
                </div>
              )}
              <Bubble m={m} tf={tf} onRetry={retry} busy={sending} canRetry={canReply} />
            </Fragment>
          );
        })}
        {isTyping && <Typing />}
      </div>

      <div className="space-y-2 px-3 pb-3 sm:px-4">
        <WindowBanner rule={rule} />
        <Composer conv={conv} rule={rule} now={now} connection={connection} onSend={send} onTemplate={() => setTplOpen(true)} onNavigate={onNavigate} sending={sending} canReply={canReply} canManageChannels={can('channels', 'manage')} />
      </div>
      <TemplateModal open={tplOpen && canReply} onClose={() => setTplOpen(false)} conv={conv} onSend={send} now={now} />
    </div>
  );
}
