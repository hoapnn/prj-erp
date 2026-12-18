import { CircleAlert, Eye, MessagesSquare, Plug, Settings2 } from 'lucide-react';
import { Locked } from '../Modals';
import { CHANNELS } from '../../data/channels';
import { ChannelTile, ConnectionStatus } from '../ChannelIcon';
import { Btn, Card, cx } from '../../../../ui/ui';
import { REPLY_RULES } from './shared';

export function accountLine(channel, conn) {
  if (!conn || conn.status === 'disconnected') return 'Not connected yet';
  if (channel === 'sms') return [conn.account, conn.provider].filter(Boolean).join(' · ');
  if (channel === 'messenger' && conn.pages?.length > 1) return `${conn.pages.length} Pages · ${conn.pages.join(', ')}`;
  return [conn.account, conn.accountId].filter(Boolean).join(' · ');
}

export default function ChannelCard({ channel, conn, conversations, onConnect, onManage, canManage = true, denyText }) {
  const meta = CHANNELS[channel];
  const status = conn?.status || 'disconnected';
  const off = status === 'disconnected';
  const open = conversations.filter((c) => c.status === 'open').length;
  const unread = conversations.filter((c) => c.unread > 0).length;
  return (
    <Card className={cx('flex flex-col p-5 transition-shadow hover:shadow-card', off && 'bg-[#f7f8f7]')}>
      <div className="flex items-start gap-3">
        <ChannelTile channel={channel} size={40} rounded="rounded-[12px]" className={off ? 'opacity-80 saturate-[.85]' : ''} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-[15px] font-bold tracking-[-0.01em] text-ink">{meta.label}</h3>
            <ConnectionStatus status={status} />
          </div>
          <p className={cx('mt-0.5 truncate text-[12px]', off ? 'text-ink-4' : 'font-medium text-ink-3')} title={accountLine(channel, conn)}>
            {accountLine(channel, conn)}
          </p>
        </div>
      </div>

      <p className="mt-3 text-[12.5px] leading-relaxed text-ink-3">{meta.blurb}</p>

      <div className="mt-3 rounded-xl bg-white/80 px-3 py-2.5 ring-1 ring-black/[.04]">
        <p className="text-[11.5px] font-bold text-ink-2">How replies work</p>
        <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-3">{REPLY_RULES[channel]}</p>
      </div>

      {status === 'warning' && conn?.note && (
        <div className="mt-3 flex items-start gap-2 rounded-xl bg-[#fdf3dc] px-3 py-2.5 text-[12px] leading-snug text-[#8a5a06]">
          <CircleAlert size={14} className="mt-[1px] shrink-0" />
          <span>{conn.note}</span>
        </div>
      )}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
        <span className="flex items-center gap-1.5 text-[12px] font-medium text-ink-4">
          <MessagesSquare size={13} />
          {off ? 'No conversations yet' : `${open} open${unread ? ` · ${unread} unread` : ''}`}
        </span>
        <div className="flex gap-2">
          {status === 'warning' && canManage && (
            <Btn variant="soft" className="h-9" onClick={onConnect}>
              Reconnect
            </Btn>
          )}
          {off ? (
            <Locked ok={canManage} why={denyText}>
              <Btn icon={Plug} className="h-9 px-4" onClick={onConnect}>
                Connect
              </Btn>
            </Locked>
          ) : canManage ? (
            <Btn variant="soft" icon={Settings2} className="h-9" onClick={onManage}>
              Manage
            </Btn>
          ) : (
            <Btn variant="soft" icon={Eye} className="h-9" onClick={onManage}>
              Details
            </Btn>
          )}
        </div>
      </div>
    </Card>
  );
}
