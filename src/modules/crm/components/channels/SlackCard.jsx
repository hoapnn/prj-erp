import { Eye, Plug, Send, Settings2 } from 'lucide-react';
import { Locked } from '../Modals';
import { useState } from 'react';
import { CHANNELS, SLACK_CHANNELS } from '../../data/channels';
import { messaging } from '../../services/messaging';
import { useStore, useUi } from '../../store';
import { ChannelTile, ConnectionStatus } from '../ChannelIcon';
import { Btn, Card, Toggle, cx, inputCls } from '../../../../ui/ui';
import { Spinner } from './shared';

const RULES = [
  ['dealWon', 'Deal moved to Won', 'Celebrate the win with deal value and owner.'],
  ['newConversation', 'New unassigned conversation', 'Someone wrote in on any channel and nobody owns it yet.'],
  ['slaBreach', 'Customer waiting more than 1 hour', 'An open conversation has no reply after 60 minutes.'],
  ['dailyDigest', 'Daily pipeline digest at 8:30', 'Closing this week, overdue tasks and new leads.'],
];

export default function SlackCard({ onConnect, onManage, canManage = true, denyText }) {
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const conn = state.connections.slack || { status: 'disconnected' };
  const off = conn.status === 'disconnected';
  const rules = conn.rules || {};
  const [busy, setBusy] = useState(false);
  const set = (patch) => canManage && dispatch({ type: 'conn/set', channel: 'slack', patch });
  const locked = off || !canManage; // rules are shown but not editable while Slack is off or the role can't manage channels

  const test = async () => {
    if (busy || !canManage) return;
    setBusy(true);
    try {
      const r = await messaging.test('slack', { channel: conn.channel });
      toast(r.detail);
    } catch (e) {
      toast(e.message, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start gap-3">
        <ChannelTile channel="slack" size={40} rounded="rounded-[12px]" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-[15px] font-bold tracking-[-0.01em] text-ink">Slack</h3>
            <ConnectionStatus status={conn.status} />
          </div>
          <p className="mt-0.5 text-[12px] font-medium text-ink-3">{off ? 'Not connected yet' : `Workspace ${conn.account} · posting to ${conn.channel}`}</p>
        </div>
        <div className="flex gap-2">
          {off ? (
            <Locked ok={canManage} why={denyText}>
              <Btn icon={Plug} className="h-9 px-4" onClick={onConnect}>
                Add to Slack
              </Btn>
            </Locked>
          ) : !canManage ? (
            <Btn variant="soft" icon={Eye} className="h-9" onClick={onManage}>
              Details
            </Btn>
          ) : (
            <>
              <Btn variant="soft" className="h-9" onClick={test} disabled={busy}>
                {busy ? <Spinner size={14} /> : <Send size={14} />}
                Send test
              </Btn>
              <Btn variant="soft" icon={Settings2} className="h-9" onClick={onManage}>
                Manage
              </Btn>
            </>
          )}
        </div>
      </div>
      <p className="mt-3 max-w-[640px] text-[12.5px] leading-relaxed text-ink-3">{CHANNELS.slack.blurb}</p>

      {/* inert: the dimmed controls must not be reachable with Tab/Space either while Slack is off */}
      <div title={!off && !canManage ? denyText : undefined} className={cx(!off && !canManage && 'cursor-not-allowed')}>
      <div className={cx('mt-4 grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]', locked && 'pointer-events-none', off && 'opacity-50', !off && !canManage && 'opacity-70')} aria-disabled={locked} {...(locked ? { inert: '' } : {})}>
        <label className="block">
          <span className="mb-1.5 block text-[12px] font-semibold text-ink-2">Channel</span>
          <select className={inputCls} value={conn.channel || SLACK_CHANNELS[0]} onChange={(e) => set({ channel: e.target.value })} disabled={locked}>
            {SLACK_CHANNELS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <div className="grid gap-2 sm:grid-cols-2">
          {RULES.map(([k, title, text]) => (
            <div key={k} className="flex items-start justify-between gap-3 rounded-xl bg-white px-3.5 py-3 shadow-chip">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-ink">{title}</p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-ink-4">{text}</p>
              </div>
              <Toggle checked={!!rules[k]} onChange={(v) => set({ rules: { ...rules, [k]: v } })} label={title} />
            </div>
          ))}
        </div>
      </div>
      </div>
    </Card>
  );
}
