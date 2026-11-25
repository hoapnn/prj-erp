import { CHANNELS } from '../data/channels';
import { cx } from '../../../ui/ui';

/** Coloured tile with a generic icon for a messaging channel (no brand marks). */
export function ChannelTile({ channel, size = 28, className, rounded = 'rounded-[9px]' }) {
  const meta = CHANNELS[channel];
  if (!meta) return null;
  const Icon = meta.icon;
  return (
    <span className={cx('inline-grid shrink-0 place-items-center text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25)]', rounded, className)} style={{ width: size, height: size, background: `linear-gradient(160deg, ${meta.color}, color-mix(in srgb, ${meta.color} 78%, black))` }} title={meta.label}>
      <Icon size={Math.round(size * 0.52)} strokeWidth={2.3} />
    </span>
  );
}

/** Small badge to pin on an avatar's corner */
export function ChannelDot({ channel, size = 16, className }) {
  return <ChannelTile channel={channel} size={size} rounded="rounded-[5px]" className={cx('ring-2 ring-panel', className)} />;
}

/** Status pill for a connection */
export function ConnectionStatus({ status }) {
  const map = {
    connected: ['Connected', 'bg-brand-50 text-brand-700', 'bg-brand-500'],
    warning: ['Needs attention', 'bg-[#fdf3dc] text-[#a66d06]', 'bg-[#e3a13b]'],
    disconnected: ['Not connected', 'bg-[#eef0ef] text-ink-3', 'bg-[#b6bcb9]'],
  };
  const [label, cls, dot] = map[status] || map.disconnected;
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-[3px] text-[11px] font-semibold', cls)}>
      <span className={cx('h-1.5 w-1.5 rounded-full', dot)} />
      {label}
    </span>
  );
}
