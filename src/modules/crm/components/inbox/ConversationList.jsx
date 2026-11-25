import { Clock, Inbox as InboxIcon, Search } from 'lucide-react';
import { CHANNELS } from '../../data/channels';
import { listTime, replyWindow } from '../../lib/messaging';
import { ChannelDot, ChannelTile } from '../ChannelIcon';
import { Avatar, Empty, Segmented, cx } from '../../../../ui/ui';

const H = 3600e3;
// phones only: stretch a 36px chip's tap target to 44px without changing how it looks
const CHIP_HIT = "relative before:absolute before:inset-x-0 before:-inset-y-1 before:content-[''] sm:before:hidden";

export const lastMessage = (c) => c.messages[c.messages.length - 1];
export const lastAt = (c) => lastMessage(c)?.at || c.createdAt || 0;

/** true when the reply window needs attention (template-only, blocked, or < 2h left) */
export function windowWarning(c, now) {
  if (c.status === 'closed') return null;
  const r = replyWindow(c, now);
  if (r.kind === 'blocked') return c.channel === 'telegram' ? 'Waiting for them to press Start' : 'Can’t reply until they write again';
  if (r.kind === 'template') return 'Template required';
  if (r.kind === 'open' && r.endsAt - now < 2 * H) return `Window closes in ${r.left}`;
  return null;
}

export default function ConversationList({ items, channels, counts, activeId, onSelect, query, setQuery, channel, setChannel, view, setView, now, tf }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-2.5 p-3 pb-2">
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people, companies, messages"
            aria-label="Search conversations"
            className="h-11 w-full rounded-full bg-white pl-9 pr-4 text-[16px] text-ink shadow-chip outline-none placeholder:text-ink-4 focus:shadow-[0_0_0_2px_rgb(var(--b-400)/.55)] sm:h-10 sm:text-[12.5px]"
          />
        </div>
        {/* chips stay 36px tall on phones; an invisible ::before stretches each tap target to 44px (the row's -my/py makes room for it) */}
        <div className="scroll-x -mx-3 -mb-1 flex gap-1.5 overflow-x-auto px-3 py-1 pb-1.5 [mask-image:linear-gradient(90deg,transparent,#000_12px,#000_calc(100%-28px),transparent)] max-sm:!mt-1.5 sm:mb-0 sm:py-0 sm:pb-0.5">
          <button
            onClick={() => setChannel('all')}
            aria-pressed={channel === 'all'}
            className={cx(CHIP_HIT, 'flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition sm:h-8', channel === 'all' ? 'bg-ink text-white' : 'bg-white text-ink-2 shadow-chip hover:bg-white/70')}
          >
            All <span className={channel === 'all' ? 'text-white/60' : 'text-ink-4'}>{counts.all}</span>
          </button>
          {channels.map((ch) => (
            <button
              key={ch}
              onClick={() => setChannel(channel === ch ? 'all' : ch)}
              aria-pressed={channel === ch}
              className={cx(CHIP_HIT, 'flex h-9 shrink-0 items-center gap-1.5 rounded-full pl-1.5 pr-3 text-[12px] font-semibold transition sm:h-8', channel === ch ? 'bg-ink text-white' : 'bg-white text-ink-2 shadow-chip hover:bg-white/70')}
            >
              <ChannelTile channel={ch} size={20} rounded="rounded-full" />
              {CHANNELS[ch].short}
              <span className={channel === ch ? 'text-white/60' : 'text-ink-4'}>{counts[ch] || 0}</span>
            </button>
          ))}
        </div>
        <Segmented
          size="sm"
          value={view}
          onChange={setView}
          className="flex w-full bg-[#eceeed] [&>button]:flex-1 max-sm:py-0 max-sm:[&>button]:h-11"
          options={[
            { value: 'open', label: 'Open' },
            { value: 'unread', label: 'Unread' },
            { value: 'mine', label: 'Mine' },
            { value: 'closed', label: 'Closed' },
          ]}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2" role="listbox" aria-label="Conversations">
        {items.length === 0 && <Empty icon={InboxIcon} title="Nothing here" text={query ? `No conversations match “${query.trim().length > 32 ? `${query.trim().slice(0, 32)}…` : query.trim()}”.` : 'No conversations in this view.'} />}
        {items.map((c) => {
          const last = lastMessage(c);
          const when = lastAt(c);
          const warn = windowWarning(c, now);
          const active = c.id === activeId;
          const unread = c.unread > 0;
          return (
            <button
              key={c.id}
              role="option"
              aria-selected={active}
              onClick={() => onSelect(c.id)}
              className={cx(
                'group mb-0.5 flex w-full items-start gap-3 rounded-2xl px-2.5 py-2.5 text-left transition',
                active ? 'bg-white shadow-[0_1px_2px_rgba(16,24,20,.05),0_6px_16px_-10px_rgba(16,24,20,.22)] ring-1 ring-black/[.04]' : 'hover:bg-white/70',
              )}
            >
              <span className="relative mt-0.5">
                <Avatar name={c.name} size={38} />
                <ChannelDot channel={c.channel} size={17} className="absolute -bottom-1 -right-1" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className={cx('truncate text-[13px]', unread ? 'font-bold text-ink' : 'font-semibold text-ink')}>{c.name}</span>
                  <span className={cx('shrink-0 text-[10.5px] font-semibold', unread ? 'text-brand-700' : 'text-ink-4')}>{when ? listTime(when, tf, now) : ''}</span>
                </span>
                <span className="block truncate text-[11px] font-medium text-ink-4">{c.org || CHANNELS[c.channel].label}</span>
                <span className="mt-1 flex items-center gap-2">
                  <span className={cx('line-clamp-1 min-w-0 flex-1 text-[12px] leading-snug [overflow-wrap:anywhere]', unread ? 'font-semibold text-ink-2' : 'text-ink-3')}>
                    {last ? `${last.dir === 'out' ? 'You: ' : ''}${last.template ? `[${last.template}] ` : ''}${last.text}` : 'No messages yet'}
                  </span>
                  {warn && (
                    // `relative` keeps the sr-only text inside the list's clipping box (it used to stretch the page scroll)
                    <span title={warn} className="relative shrink-0 text-[#d9922b]">
                      <Clock size={13} strokeWidth={2.4} />
                      <span className="sr-only">{warn}</span>
                    </span>
                  )}
                  {unread && <span className="grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full bg-brand-600 px-1.5 text-[10px] font-bold text-white">{c.unread}</span>}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
