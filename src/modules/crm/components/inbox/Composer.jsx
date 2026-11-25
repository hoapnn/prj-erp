import { CircleAlert, Eye, FileText, Languages, MessageSquareText, Paperclip, PlugZap, SendHorizontal, Tag } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CHANNELS, SAVED_REPLIES, TEMPLATES } from '../../data/channels';
import { demoNow, smsSegments, stripAccents } from '../../lib/messaging';
import { useUi } from '../../store';
import { Btn, Popover, cx } from '../../../../ui/ui';
import { templateHoursOk } from './TemplateModal';

/** Hour of day in Vietnam (UTC+7), where the ZBS / advertising-SMS sending hours apply */
const vnHour = (ms) => new Date(ms + 7 * 3600e3).getUTCHours();

/** UCS-2 counts UTF-16 code units, so an emoji or other astral character takes two of the 70 / 67 characters */
function smsCount(text) {
  const s = smsSegments(text);
  if (s.encoding !== 'Unicode') return s;
  const len = text.length;
  return { encoding: 'Unicode', chars: len, segments: !len ? 0 : len <= 70 ? 1 : Math.ceil(len / 67), perSegment: len <= 70 ? 70 : 67 };
}

const TONE = {
  green: 'bg-brand-50 text-brand-800 ring-brand-100',
  amber: 'bg-[#fdf3e1] text-[#94600e] ring-[#f6e2bd]',
  red: 'bg-[#fdecec] text-[#b83a3a] ring-[#f6d3d3]',
  grey: 'bg-[#f1f3f2] text-ink-3 ring-black/[.04]',
};

export function WindowBanner({ rule }) {
  if (!rule?.label) return null;
  return (
    <div className={cx('flex items-start gap-2 rounded-xl px-3 py-2 text-[11.5px] font-semibold leading-snug ring-1', TONE[rule.tone] || TONE.grey)} role="status">
      <span className={cx('mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full', rule.tone === 'green' ? 'bg-brand-500' : rule.tone === 'amber' ? 'bg-[#e3a13b]' : rule.tone === 'red' ? 'bg-[#e25a4b]' : 'bg-ink-4')} />
      <span>{rule.label}</span>
    </div>
  );
}

function Disabled({ icon: Icon = CircleAlert, text, action }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[18px] bg-white px-4 py-3.5 shadow-chip">
      <Icon size={16} className="shrink-0 text-ink-4" />
      <p className="min-w-0 flex-1 text-[12.5px] text-ink-3">{text}</p>
      {action}
    </div>
  );
}

// unsent text per conversation, kept while the app is open
const drafts = new Map();

export default function Composer({ conv, rule, now = demoNow(), connection, onSend, onTemplate, onNavigate, sending, canReply = true, canManageChannels = true }) {
  const { toast } = useUi();
  const [text, setTextState] = useState(() => drafts.get(conv.id) || '');
  const setText = (v) =>
    setTextState((prev) => {
      const next = typeof v === 'function' ? v(prev) : v;
      if (next) drafts.set(conv.id, next);
      else drafts.delete(conv.id);
      return next;
    });
  const [saved, setSaved] = useState(false);
  const ref = useRef(null);
  const ch = CHANNELS[conv.channel];
  const hasTemplates = !!TEMPLATES[conv.channel];

  useEffect(() => setTextState(drafts.get(conv.id) || ''), [conv.id]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 148)}px`;
  }, [text]);

  // read-only roles (e.g. Viewer) see the thread but get no composer
  if (!canReply) return <Disabled icon={Eye} text="You can read this conversation, but your role can’t reply to it." />;
  if (!connection || connection.status === 'disconnected')
    return (
      <Disabled
        icon={PlugZap}
        text={`${ch.label} is disconnected, so replies can’t be sent from here.${canManageChannels ? '' : ' Ask a CRM admin to reconnect it.'}`}
        action={
          canManageChannels && (
            <Btn variant="soft" className="max-sm:h-11" onClick={() => onNavigate('integrations', { channel: conv.channel })}>
              Reconnect {ch.label}
            </Btn>
          )
        }
      />
    );
  // the banner above already explains the rule; say what unblocks it instead of repeating it
  if (rule.kind === 'blocked')
    return (
      <Disabled
        text={
          conv.channel === 'telegram'
            ? 'You can reply as soon as they press Start on your bot.'
            : conv.channel === 'messenger' && !conv.lastUserAt
              ? 'You can reply as soon as they message your Page.'
              : 'You can reply as soon as they write again.'
        }
      />
    );
  if (!rule.canText && rule.needsTemplate) {
    const brandNew = !conv.lastUserAt && !conv.messages.length;
    const why =
      conv.channel === 'zalo'
        ? templateHoursOk('zalo', now)
          ? 'Free-form replies aren’t allowed right now. An approved ZBS template can still reach this customer.'
          : 'Free-form replies aren’t allowed right now, and ZBS templates can only go out 06:00–22:00 (UTC+7).'
        : brandNew
          ? 'WhatsApp conversations start with an approved template. Free-form replies open once the customer answers.'
          : 'Free-form replies aren’t allowed right now. Send an approved template to restart the conversation.';
    return (
      <Disabled
        icon={FileText}
        text={why}
        action={
          <Btn onClick={onTemplate} icon={FileText} className="!h-11 sm:!h-9">
            Choose template
          </Btn>
        }
      />
    );
  }

  const isSms = conv.channel === 'sms';
  const seg = isSms ? smsCount(text) : null;
  const canStrip = isSms && seg.encoding === 'Unicode' && stripAccents(text) !== text;
  const adHours = CHANNELS.sms.adHours || [7, 22];
  const adClosed = (ms) => isSms && connection.smsType === 'qc' && (vnHour(ms) < adHours[0] || vnHour(ms) >= adHours[1]);
  const adBlocked = adClosed(now);

  const submit = async () => {
    const t = text.trim();
    if (!t || sending) return;
    if (adClosed(demoNow())) {
      toast('Advertising SMS can only be sent between 07:00 and 22:00.');
      return;
    }
    const ok = await onSend({ text: t });
    // keep anything typed while the message was on its way
    if (ok !== false) setText((cur) => (cur.trim() === t ? '' : cur));
    ref.current?.focus();
  };

  return (
    <div className="rounded-[18px] bg-white shadow-[0_1px_2px_rgba(16,24,20,.05),0_8px_24px_-14px_rgba(16,24,20,.22)] ring-1 ring-black/[.04] focus-within:ring-brand-300">
      {(isSms || rule.kind === 'tag' || rule.kind === 'paid') && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-black/[.05] px-3.5 py-2 text-[11px] font-semibold text-ink-3">
          {isSms && (
            <span>
              From <b className="text-ink-2">{connection.sender || 'VANVATSO'}</b> · {connection.smsType === 'qc' ? 'Advertising (07:00–22:00 only)' : 'Brandname · customer care'}
            </span>
          )}
          {adBlocked && <span className="text-[#b83a3a]">Outside advertising hours — sending reopens at 07:00</span>}
          {rule.kind === 'tag' && (
            <span className="flex items-center gap-1 text-[#94600e]">
              <Tag size={11} strokeWidth={2.6} /> Sends with the HUMAN_AGENT tag
            </span>
          )}
          {rule.kind === 'paid' && <span className="text-[#94600e]">Billed consultation message</span>}
        </div>
      )}
      <textarea
        ref={ref}
        rows={1}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          // don't send while an IME (e.g. Vietnamese Telex) is still composing
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder={`Reply on ${ch.label}…`}
        aria-label={`Reply on ${ch.label}`}
        className="block max-h-[148px] w-full resize-none bg-transparent focus-visible:outline-none px-4 pb-1 pt-3 text-[16px] leading-relaxed text-ink outline-none placeholder:text-ink-4 sm:text-[13.5px]"
      />
      <div className="flex flex-wrap items-center gap-0.5 px-2 pb-2 pt-1">
        <div className="relative">
          <button data-pop-trigger onClick={() => setSaved((v) => !v)} aria-expanded={saved} className="grid h-11 w-11 place-items-center rounded-full text-ink-3 transition hover:bg-soft hover:text-ink sm:h-9 sm:w-9" aria-label="Saved replies" title="Saved replies">
            <MessageSquareText size={16} />
          </button>
          <Popover open={saved} onClose={() => setSaved(false)} align="left" className="!bottom-[calc(100%+8px)] !top-auto w-[300px] max-w-[calc(100vw-48px)] origin-bottom-left">
            <p className="px-2.5 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-ink-4">Saved replies</p>
            {SAVED_REPLIES.map((r) => (
              <button
                key={r.id}
                onClick={() => {
                  setText((t) => (t ? `${t} ${r.text}` : r.text));
                  setSaved(false);
                  ref.current?.focus();
                }}
                className="block w-full rounded-xl px-2.5 py-2 text-left hover:bg-soft"
              >
                <span className="block text-[12.5px] font-semibold text-ink">{r.title}</span>
                <span className="line-clamp-2 text-[11.5px] text-ink-3">{r.text}</span>
              </button>
            ))}
          </Popover>
        </div>
        {hasTemplates && (
          <button onClick={onTemplate} className="grid h-11 w-11 place-items-center rounded-full text-ink-3 transition hover:bg-soft hover:text-ink sm:h-9 sm:w-9" aria-label="Send a template" title="Templates">
            <FileText size={16} />
          </button>
        )}
        <button onClick={() => toast('Attachments need the backend — see docs/INTEGRATIONS.md')} className="grid h-11 w-11 place-items-center rounded-full text-ink-3 transition hover:bg-soft hover:text-ink sm:h-9 sm:w-9" aria-label="Attach a file" title="Attach">
          <Paperclip size={16} />
        </button>
        {canStrip && (
          <button
            onClick={() => setText((t) => stripAccents(t))}
            className="relative ml-0.5 flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-soft px-2.5 text-[11.5px] font-semibold text-ink-2 before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-[''] hover:bg-[#eceeed] sm:before:hidden"
            title="Remove Vietnamese accents so the SMS fits 160-character segments"
          >
            <Languages size={13} /> Strip accents
          </button>
        )}
        <div className="flex-1" />
        {isSms && text && (
          // phones: the counter takes its own line above the buttons so nothing gets squeezed
          <span className={cx('order-first basis-full whitespace-nowrap px-2 pb-0.5 text-right text-[11px] font-semibold tabular-nums sm:order-none sm:mr-2 sm:basis-auto sm:p-0', seg.segments > 2 ? 'text-[#c0521f]' : 'text-ink-4')}>
            {seg.segments} segment{seg.segments === 1 ? '' : 's'} · {seg.encoding} · {seg.chars}/{seg.perSegment * Math.max(1, seg.segments)}
          </span>
        )}
        <button
          onClick={submit}
          disabled={!text.trim() || sending || adBlocked}
          aria-label="Send"
          className="flex h-11 items-center gap-1.5 rounded-full bg-gradient-to-b from-brand-600 to-brand-700 pl-3.5 pr-4 text-[12.5px] font-semibold text-white shadow-[0_8px_18px_-8px_rgb(var(--b-700)/.7)] transition enabled:hover:brightness-110 disabled:from-brand-300 disabled:to-brand-300 disabled:shadow-none sm:h-9"
        >
          <SendHorizontal size={14} strokeWidth={2.4} />
          Send
        </button>
      </div>
    </div>
  );
}
