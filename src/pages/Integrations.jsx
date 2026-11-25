import { ArrowLeft } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import ChannelCard from '../components/channels/ChannelCard';
import ConnectModal from '../components/channels/ConnectModal';
import SlackCard from '../components/channels/SlackCard';
import Webhooks from '../components/channels/Webhooks';
import { useCrm } from '../components/Modals';
import { PageHeader, Reveal } from '../components/ui';
import { CHANNELS, CUSTOMER_CHANNELS } from '../data/channels';
import { demoNow } from '../lib/messaging';
import { API_BASE, messaging } from '../services/messaging';
import { useStore, useUi } from '../store';

const ALL = [...CUSTOMER_CHANNELS, 'slack'];

function SectionHead({ title, text }) {
  return (
    <div className="mb-3 mt-2">
      <h2 className="text-[16px] font-bold tracking-[-0.015em] text-ink">{title}</h2>
      {text && <p className="mt-0.5 text-[12.5px] text-ink-4">{text}</p>}
    </div>
  );
}

export default function Integrations({ onNavigate, params }) {
  const { state } = useStore();
  const { toast } = useUi();
  const { can, deny } = useCrm();
  // without channels:manage the page is view-only: connected channels open read-only details, nothing can be connected
  const canManage = can('channels', 'manage');
  const { connections, conversations } = state;
  const [modal, setModal] = useState({ channel: null, mode: 'connect', n: 0 });
  const [open, setOpen] = useState(false);

  const show = (channel, mode) => {
    if (!canManage && mode === 'connect') {
      toast(deny('channels', 'manage'), { tone: 'error' });
      return;
    }
    setModal((m) => ({ channel, mode, n: m.n + 1 }));
    setOpen(true);
  };
  const forChannel = (ch) => {
    const st = connections[ch]?.status || 'disconnected';
    show(ch, st === 'disconnected' ? 'connect' : 'manage');
  };

  // other pages can deep-link: onNavigate('integrations', { channel: 'telegram' })
  useEffect(() => {
    if (params?.channel && CHANNELS[params.channel]) forChannel(params.channel);
  }, [params]); // eslint-disable-line

  const stats = useMemo(() => {
    const since = demoNow() - 7 * 864e5;
    const connected = ALL.filter((c) => connections[c]?.status && connections[c].status !== 'disconnected').length;
    const openConvs = conversations.filter((c) => c.status === 'open').length;
    const recent = conversations.reduce((n, c) => n + c.messages.filter((m) => m.at >= since).length, 0);
    return { connected, openConvs, recent };
  }, [connections, conversations]);

  const live = messaging.mode === 'live';

  return (
    <div className="space-y-4 px-4 pb-10 pt-[18px] sm:px-5">
      <button onClick={() => onNavigate('preferences')} className="-mb-1 inline-flex items-center gap-1.5 rounded-full py-1 pr-2 text-[12px] font-semibold text-ink-3 transition hover:text-ink">
        <ArrowLeft size={13} strokeWidth={2.4} /> Settings
      </button>
      <PageHeader
        eyebrow="Settings"
        title="Channels"
        subtitle={`Connect the apps your customers already use. Every message lands in Inbox and on the contact’s timeline.${canManage ? '' : ' Your role can view channels; a CRM admin connects and manages them.'}`}
      />

      <Reveal i={1} className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          ['Connected channels', `${stats.connected}/${ALL.length}`],
          ['Open conversations', stats.openConvs],
          ['Messages, last 7 days', stats.recent],
          ['Mode', live ? API_BASE : 'Demo data'],
        ].map(([l, v]) => (
          <div key={l} className="min-w-0 rounded-2xl bg-soft px-4 py-3 ring-1 ring-black/[.035]">
            <p className="text-[11.5px] font-medium text-ink-4">{l}</p>
            <p className="mt-0.5 truncate text-[17px] font-bold tracking-[-0.02em] text-ink tabular-nums" title={String(v)}>
              {v}
            </p>
          </div>
        ))}
      </Reveal>

      <Reveal i={2}>
        <SectionHead title="Customer messaging" text="Two-way channels. Replies go out on the channel the customer used, inside each platform’s rules." />
        <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {CUSTOMER_CHANNELS.map((ch) => (
            <ChannelCard
              key={ch}
              channel={ch}
              conn={connections[ch]}
              conversations={conversations.filter((c) => c.channel === ch)}
              onConnect={() => show(ch, 'connect')}
              onManage={() => show(ch, 'manage')}
              canManage={canManage}
              denyText={deny('channels', 'manage')}
            />
          ))}
        </div>
      </Reveal>

      <Reveal i={3}>
        <SectionHead title="Team notifications" text="Keep the team in the loop without opening Vạn Vật Số." />
        <SlackCard onConnect={() => show('slack', 'connect')} onManage={() => show('slack', 'manage')} canManage={canManage} denyText={deny('channels', 'manage')} />
      </Reveal>

      <Reveal i={4}>
        <SectionHead title="For developers" />
        <Webhooks connections={connections} canManage={canManage} />
      </Reveal>

      <ConnectModal key={`${modal.channel}-${modal.mode}-${modal.n}`} channel={modal.channel} mode={modal.mode} open={open} onClose={() => setOpen(false)} onNavigate={onNavigate} readOnly={!canManage} />
    </div>
  );
}
