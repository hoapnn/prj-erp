import { Copy, ShieldCheck } from 'lucide-react';
import { CHANNELS, CUSTOMER_CHANNELS } from '../../data/channels';
import { ChannelTile } from '../ChannelIcon';
import { Card, CardTitle } from '../../../../ui/ui';
import { API_ROOT, CopyField, VERIFY_TOKEN, isDemo, useCopy, webhookUrl } from './shared';

export default function Webhooks({ connections, canManage = true }) {
  const copy = useCopy();
  return (
    <Card className="p-5">
      <CardTitle title="Webhooks & API" subtitle={isDemo ? 'Point each platform at your backend. Shown with a placeholder domain while the app runs on demo data.' : `Backend: ${API_ROOT}`} />
      <div className="mt-4 divide-y divide-black/[.05] overflow-hidden rounded-2xl bg-white shadow-chip">
        {CUSTOMER_CHANNELS.map((ch) => {
          const url = webhookUrl(ch);
          const on = connections[ch]?.status && connections[ch].status !== 'disconnected';
          return (
            <div key={ch} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3.5 py-2.5 sm:flex-nowrap">
              <ChannelTile channel={ch} size={24} rounded="rounded-[7px]" />
              <span className="w-[92px] shrink-0 text-[12.5px] font-semibold text-ink">{CHANNELS[ch].short}</span>
              <code className="order-3 w-full min-w-0 truncate font-mono text-[12px] text-ink-3 sm:order-none sm:w-auto sm:flex-1" title={url}>
                {url}
              </code>
              <span className={on ? 'ml-auto text-[11px] font-semibold text-brand-700 sm:ml-0' : 'ml-auto text-[11px] font-semibold text-ink-4 sm:ml-0'}>{on ? 'Receiving' : 'Idle'}</span>
              <button onClick={() => copy(url, `${CHANNELS[ch].short} webhook URL`)} className="flex h-8 shrink-0 items-center gap-1 rounded-lg px-2.5 text-[12px] font-semibold text-brand-700 hover:bg-brand-50" aria-label={`Copy ${CHANNELS[ch].short} webhook URL`}>
                <Copy size={13} /> Copy
              </button>
            </div>
          );
        })}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* the verify token is a shared secret: only people who manage channels see it */}
        {canManage && <CopyField label="Verify token (Meta webhooks)" value={VERIFY_TOKEN} secret />}
        <CopyField label="API base URL" value={API_ROOT} />
      </div>
      <p className="mt-4 flex items-start gap-2 text-[12px] leading-relaxed text-ink-3">
        <ShieldCheck size={15} className="mt-[1px] shrink-0 text-brand-600" />
        <span>
          Webhooks must be HTTPS. Access tokens, API keys and app secrets are stored on your server; the browser only ever sees their last 4 characters. The verify token is a shared string you paste into Meta’s webhook settings. The endpoints, payloads and events the frontend expects are in <code className="rounded bg-soft px-1 py-0.5 font-mono text-[11.5px] text-ink-2">docs/INTEGRATIONS.md</code>.
        </span>
      </p>
    </Card>
  );
}
