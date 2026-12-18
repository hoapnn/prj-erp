import { ArrowLeft, Check, CircleAlert, Inbox, Unplug } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CHANNELS, SLACK_CHANNELS, SMS_PROVIDERS } from '../../data/channels';
import { messaging } from '../../services/messaging';
import { useStore, useUi } from '../../store';
import { ChannelTile, ConnectionStatus } from '../ChannelIcon';
import { Btn, Field, Modal, cx, inputCls } from '../../../../ui/ui';
import { AccountPicker, Choice, CopyField, ErrorNote, Note, OAuthButton, REPLY_RULES, RoutingFields, SecretInput, Spinner, Stepper, Switch, TemplateList, TestSms, VERIFY_TOKEN, isDemo, webhookUrl } from './shared';

/*
 * Requests keep running after the modal is closed (Escape, X, backdrop) or replaced by another
 * channel's modal. `alive` tells a late result whether this view is still on screen, so it only
 * updates the store (the server did act) and never touches a view that is gone.
 */
function useAlive() {
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return alive;
}

const STEPS = {
  zalo: ['Sign in', 'Official Account', 'Routing'],
  messenger: ['Sign in', 'Pages', 'Routing'],
  whatsapp: ['Number', 'Routing'],
  telegram: ['Bot token', 'Routing'],
  sms: ['Provider', 'Routing'],
  slack: ['Workspace', 'Channel'],
};
const OAUTH_LABEL = { zalo: 'Sign in with Zalo', messenger: 'Continue with Facebook', whatsapp: 'Continue with Facebook', slack: 'Add to Slack' };

function Section({ title, children, className }) {
  return (
    <div className={cx('mt-5 first:mt-0', className)}>
      {title && <p className="mb-2 text-[12.5px] font-bold text-ink">{title}</p>}
      {children}
    </div>
  );
}

function DetailRows({ rows }) {
  return (
    <div className="divide-y divide-black/[.05] rounded-xl bg-white px-3.5 shadow-chip">
      {rows
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-4 py-2.5 text-[12.5px]">
            <span className="shrink-0 text-ink-4">{k}</span>
            <span className="min-w-0 truncate text-right font-semibold text-ink-2">{v}</span>
          </div>
        ))}
    </div>
  );
}

/* ---------------- Connect flow ---------------- */
function ConnectFlow({ channel, onClose, onCancel, onNavigate, onConnected }) {
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const conn = state.connections[channel] || {};
  const meta = CHANNELS[channel];
  const steps = STEPS[channel];
  const alive = useAlive();
  const pending = useRef(false); // synchronous double-submit guard (state updates land a render later)
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(null); // 'oauth' | 'connect'
  const [error, setError] = useState('');
  const [accounts, setAccounts] = useState(null);
  const [result, setResult] = useState(null);
  const [f, setF] = useState({
    accountId: '',
    pages: [],
    mode: 'embedded',
    phoneNumberId: '',
    wabaId: '',
    accessToken: '',
    botToken: '',
    provider: conn.provider || SMS_PROVIDERS[0],
    apiKey: '',
    apiSecret: '',
    sender: conn.sender || '',
    smsType: conn.smsType || 'cskh',
    slackChannel: conn.channel || SLACK_CHANNELS[0],
    routing: { autoLink: conn.settings?.autoLink ?? true, assign: conn.settings?.assign || 'owner' },
  });
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e?.target ? e.target.value : e }));

  const oauth = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy('oauth');
    setError('');
    try {
      const list = await messaging.startOAuth(channel);
      if (!alive.current) return;
      if (!list.length) throw new Error(`No ${meta.short} accounts were shared with Vạn Vật Số. Sign in again and allow access.`);
      setAccounts(list);
      if (list.length === 1) setF((s) => ({ ...s, accountId: list[0].id, pages: [list[0].id] }));
      if (channel === 'zalo' || channel === 'messenger') setStep(1);
    } catch (e) {
      if (alive.current) setError(e.message);
    } finally {
      pending.current = false;
      if (alive.current) setBusy(null);
    }
  };

  const config = () => {
    switch (channel) {
      case 'messenger': {
        const names = (accounts || []).filter((a) => f.pages.includes(a.id)).map((a) => a.name);
        return { accountId: f.pages[0], pages: names, ...f.routing };
      }
      case 'whatsapp':
        return f.mode === 'manual' ? { mode: 'manual', phoneNumberId: f.phoneNumberId.trim(), wabaId: f.wabaId.trim(), accessToken: f.accessToken.trim(), ...f.routing } : { mode: 'embedded', accountId: f.accountId, ...f.routing };
      case 'telegram':
        return { botToken: f.botToken.trim(), ...f.routing };
      case 'sms':
        return { provider: f.provider, apiKey: f.apiKey.trim(), apiSecret: f.apiSecret.trim(), sender: f.sender.trim(), smsType: f.smsType, ...f.routing };
      case 'slack':
        return { accountId: f.accountId, slackChannel: f.slackChannel };
      default:
        return { accountId: f.accountId, ...f.routing };
    }
  };

  const connect = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy('connect');
    setError('');
    try {
      const r = await messaging.connect(channel, config());
      const patch = { ...r, note: undefined };
      if (channel !== 'slack') patch.settings = { ...(conn.settings || {}), ...f.routing };
      else patch.rules = conn.rules || { dealWon: true, newConversation: true, slaBreach: true, dailyDigest: false };
      // the backend connected the channel even if the modal was closed meanwhile: record it
      dispatch({ type: 'conn/set', channel, patch });
      toast(`${meta.label} connected · ${r.account}`);
      if (!alive.current) return;
      setResult(r);
      onConnected?.();
    } catch (e) {
      if (!alive.current) {
        toast(`${meta.label} didn’t connect: ${e.message}`, { tone: 'error' });
        return;
      }
      setError(e.message);
      // a bad credential sends you back to the step that holds it
      if (['whatsapp', 'telegram', 'sms'].includes(channel)) setStep(0);
    } finally {
      pending.current = false;
      if (alive.current) setBusy(null);
    }
  };

  // can we move on from the current step?
  const ready = (() => {
    if (channel === 'zalo') return step === 0 ? false : step === 1 ? !!f.accountId : true;
    if (channel === 'messenger') return step === 0 ? false : step === 1 ? f.pages.length > 0 : true;
    if (channel === 'whatsapp') return step === 0 ? (f.mode === 'manual' ? f.phoneNumberId && f.accessToken : !!f.accountId) : true;
    if (channel === 'telegram') return step === 0 ? f.botToken.trim().length > 0 : true;
    if (channel === 'sms') return step === 0 ? f.apiKey.trim() && f.sender.trim() : true;
    if (channel === 'slack') return step === 0 ? !!f.accountId : true;
    return true;
  })();
  const last = step === steps.length - 1;

  if (result) return <ConnectedView channel={channel} result={result} onClose={onClose} onNavigate={onNavigate} />;

  const body = (() => {
    // ----- step 0 -----
    if (step === 0) {
      if (channel === 'zalo' || channel === 'messenger') {
        return (
          <>
            <OAuthButton channel={channel} label={OAUTH_LABEL[channel]} busy={busy === 'oauth'} onClick={oauth} />
            <Note className="mt-4">
              {channel === 'zalo'
                ? 'You’ll need admin access to a verified Official Account. Vạn Vật Số asks for permission to read and send OA messages and to manage ZBS templates.'
                : 'Pick the Facebook Pages whose inbox you want in Vạn Vật Số. You need a Page role with permission to send messages.'}
            </Note>
          </>
        );
      }
      if (channel === 'slack') {
        return accounts ? (
          <Section title="Workspace">
            <AccountPicker accounts={accounts} value={f.accountId} onChange={set('accountId')} />
          </Section>
        ) : (
          <>
            <OAuthButton channel="slack" label={OAUTH_LABEL.slack} busy={busy === 'oauth'} onClick={oauth} />
            <Note className="mt-4">Vạn Vật Số only posts to channels you choose. It never reads your team’s messages.</Note>
          </>
        );
      }
      if (channel === 'whatsapp') {
        return (
          <>
            <Choice
              className="mb-4"
              value={f.mode}
              onChange={(v) => {
                setError('');
                setF((s) => ({ ...s, mode: v }));
              }}
              options={[
                { value: 'embedded', label: 'Embedded signup' },
                { value: 'manual', label: 'Manual' },
              ]}
            />
            {f.mode === 'embedded' ? (
              accounts ? (
                <Section title="Business phone number">
                  <AccountPicker accounts={accounts} value={f.accountId} onChange={set('accountId')} />
                </Section>
              ) : (
                <OAuthButton channel="whatsapp" label={OAUTH_LABEL.whatsapp} busy={busy === 'oauth'} onClick={oauth} />
              )
            ) : (
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field label="Phone number ID">
                  <input className={cx(inputCls, 'font-mono')} inputMode="numeric" value={f.phoneNumberId} onChange={set('phoneNumberId')} placeholder="106540352242922" />
                </Field>
                <Field label="WhatsApp Business Account ID">
                  <input className={cx(inputCls, 'font-mono')} inputMode="numeric" value={f.wabaId} onChange={set('wabaId')} placeholder="102290129340398" />
                </Field>
                <div className="sm:col-span-2">
                  <Field label="Permanent access token" hint="Create a system user token in Business Settings with whatsapp_business_messaging access.">
                    <SecretInput value={f.accessToken} onChange={set('accessToken')} placeholder="EAAG…" ariaLabel="Permanent access token" />
                  </Field>
                </div>
              </div>
            )}
            <Note className="mt-4">You can only message people who opted in to hear from you on WhatsApp.</Note>
          </>
        );
      }
      if (channel === 'telegram') {
        return (
          <>
            <ol className="mb-4 space-y-2 text-[12.5px] text-ink-2">
              {[
                ['Open Telegram and message ', '@BotFather', '.'],
                ['Send ', '/newbot', ', then choose a name and a username ending in “bot”.'],
                ['Copy the token BotFather gives you and paste it below.', '', ''],
              ].map(([a, code, b], i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-50 text-[11px] font-bold text-brand-700">{i + 1}</span>
                  <span>
                    {a}
                    {code && <code className="rounded bg-soft px-1 py-0.5 font-mono text-[12px] text-ink">{code}</code>}
                    {b}
                  </span>
                </li>
              ))}
            </ol>
            <Field label="Bot token" hint="We register the webhook for you over HTTPS. The token stays on the server.">
              <SecretInput autoFocus value={f.botToken} onChange={set('botToken')} placeholder="123456789:AA…" ariaLabel="Bot token" />
            </Field>
          </>
        );
      }
      if (channel === 'sms') {
        return (
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="Provider">
              <select className={inputCls} value={f.provider} onChange={set('provider')}>
                {SMS_PROVIDERS.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </Field>
            <Field label="Sender ID / brandname">
              <input className={cx(inputCls, 'uppercase')} maxLength={11} value={f.sender} onChange={(e) => setF((s) => ({ ...s, sender: e.target.value.toUpperCase().replace(/[^A-Z0-9 .&_-]/g, '') }))} placeholder="VANVATSO" aria-label="Sender ID or brandname" />
            </Field>
            <Field label="API key">
              <SecretInput value={f.apiKey} onChange={set('apiKey')} placeholder="Key from your provider" ariaLabel="API key" />
            </Field>
            <Field label="API secret">
              <SecretInput value={f.apiSecret} onChange={set('apiSecret')} placeholder="Secret" ariaLabel="API secret" />
            </Field>
            {/* not a Field (<label>): a label around the radio buttons makes clicks on its caption select the first one */}
            <div className="sm:col-span-2">
              <span id="sms-type-label" className="mb-1.5 block text-[12px] font-semibold text-ink-2">
                Message type
              </span>
              <Choice
                ariaLabelledby="sms-type-label"
                value={f.smsType}
                onChange={(v) => setF((s) => ({ ...s, smsType: v }))}
                options={[
                  { value: 'cskh', label: 'Customer care (CSKH)' },
                  { value: 'qc', label: 'Advertising (QC)' },
                ]}
              />
              <Note tone={f.smsType === 'qc' ? 'amber' : 'grey'} className="mt-2.5">
                {f.smsType === 'qc'
                  ? 'Advertising SMS can only be sent 07:00–22:00 and must end with the carrier’s opt-out instruction. Schedule advertising sends inside that window.'
                  : 'The 07:00–22:00 limit applies to advertising. Customer-care templates still have to be registered with the carriers before you send.'}
              </Note>
            </div>
          </div>
        );
      }
    }
    // ----- account pick (zalo / messenger step 1) -----
    if (step === 1 && (channel === 'zalo' || channel === 'messenger')) {
      return (
        <Section title={channel === 'zalo' ? 'Choose an Official Account' : 'Choose Pages'}>
          <AccountPicker accounts={accounts || []} value={channel === 'zalo' ? f.accountId : f.pages} onChange={channel === 'zalo' ? set('accountId') : set('pages')} multi={channel === 'messenger'} />
        </Section>
      );
    }
    // ----- slack channel -----
    if (channel === 'slack') {
      return (
        <Field label="Post notifications to" hint="Invite the Vạn Vật Số app to private channels first.">
          <select className={inputCls} value={f.slackChannel} onChange={set('slackChannel')}>
            {SLACK_CHANNELS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
      );
    }
    // ----- routing (last step for customer channels) -----
    return (
      <>
        <RoutingFields value={f.routing} onChange={(v) => setF((s) => ({ ...s, routing: v }))} />
        {channel === 'zalo' && (
          <Section title="Webhook">
            <CopyField label="Paste this URL in your Zalo developer app" value={webhookUrl('zalo')} />
            <p className="mt-2 text-[11.5px] text-ink-4">Subscribe it to the user-message events so new messages reach Inbox.</p>
          </Section>
        )}
        <Note className="mt-4">{REPLY_RULES[channel]}</Note>
      </>
    );
  })();

  const back = step > 0;
  // step 0 of the OAuth channels is the sign-in button itself: no Next until accounts come back
  const showPrimary = !(step === 0 && (channel === 'zalo' || channel === 'messenger')) && !(step === 0 && channel === 'slack' && !accounts) && !(channel === 'whatsapp' && step === 0 && f.mode === 'embedded' && !accounts);
  const primary = () => {
    if (!ready || busy) return;
    if (last) connect();
    else {
      setError('');
      setStep((s) => s + 1);
    }
  };
  // Enter in a text field moves on, like a form
  const onKeyDown = (e) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.target.tagName !== 'INPUT' || !showPrimary) return;
    if (e.target.closest('form')) return; // the test-SMS form handles its own Enter
    e.preventDefault();
    primary();
  };
  return (
    <>
      <style>{'@keyframes cnpy-step-in{from{opacity:0;transform:translateX(10px)}to{opacity:1;transform:none}}'}</style>
      <Stepper steps={steps} current={step} />
      <div key={step} className="animate-[cnpy-step-in_.22s_ease-out]" onKeyDown={onKeyDown}>
        {body}
      </div>
      <ErrorNote>{error}</ErrorNote>
      <div className="-mx-5 -mb-4 mt-5 flex items-center justify-end gap-2 border-t border-black/[.05] px-5 py-3.5">
        {back && (
          <Btn variant="ghost" icon={ArrowLeft} className="mr-auto" onClick={() => { setError(''); setStep((s) => s - 1); }} disabled={!!busy}>
            Back
          </Btn>
        )}
        <Btn variant="ghost" onClick={onCancel || onClose} disabled={busy === 'connect'}>
          Cancel
        </Btn>
        {showPrimary && (
          <Btn onClick={primary} disabled={!ready || !!busy}>
            {busy === 'connect' && <Spinner size={14} />}
            {last ? (busy === 'connect' ? 'Connecting…' : 'Connect') : 'Next'}
          </Btn>
        )}
      </div>
    </>
  );
}

/* ---------------- Success ---------------- */
function ConnectedView({ channel, result, onClose, onNavigate }) {
  const meta = CHANNELS[channel];
  return (
    <>
      <div className="flex items-center gap-3.5 rounded-2xl bg-brand-50 p-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-600 text-white">
          <Check size={20} strokeWidth={3} />
        </span>
        <div className="min-w-0">
          <p className="text-[14px] font-bold text-ink">{meta.label} is connected</p>
          <p className="truncate text-[12.5px] text-ink-3">
            {result.account}
            {result.accountId ? ` · ${result.accountId}` : ''}
          </p>
        </div>
      </div>
      {channel === 'telegram' && (
        <Note tone="green" className="mt-4">
          <b>{result.account}</b> is live and its webhook is registered. When a customer presses Start on the bot, the conversation shows up in Inbox
          {isDemo ? ' — in this demo, one arrives in a few seconds.' : '.'}
        </Note>
      )}
      {['zalo', 'messenger', 'whatsapp', 'sms'].includes(channel) && (
        <Section title="Webhook">
          <CopyField label={channel === 'sms' ? 'Delivery-report and inbound URL for your provider' : 'Callback URL'} value={webhookUrl(channel)} />
          {(channel === 'messenger' || channel === 'whatsapp') && (
            <div className="mt-2.5">
              <CopyField label="Verify token" value={VERIFY_TOKEN} secret />
            </div>
          )}
        </Section>
      )}
      {channel === 'whatsapp' && (
        <Section title="Message templates synced">
          <TemplateList channel="whatsapp" />
        </Section>
      )}
      {channel === 'sms' && (
        <Section>
          <TestSms />
        </Section>
      )}
      {channel === 'slack' && <Note className="mt-4">Posting to {result.channel}. Choose which events to post on the Slack card.</Note>}
      <div className="-mx-5 -mb-4 mt-5 flex items-center justify-end gap-2 border-t border-black/[.05] px-5 py-3.5">
        {meta.kind === 'customer' && (
          <Btn
            variant="ghost"
            icon={Inbox}
            onClick={() => {
              onClose();
              onNavigate?.('inbox');
            }}
          >
            Open Inbox
          </Btn>
        )}
        <Btn onClick={onClose}>Done</Btn>
      </div>
    </>
  );
}

/* ---------------- Manage ---------------- */
function ManageView({ channel, onClose, onReconnect, readOnly = false }) {
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const conn = state.connections[channel] || {};
  const meta = CHANNELS[channel];
  const settings = conn.settings || {};
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const alive = useAlive();
  const pending = useRef(false);
  const setSettings = (patch) => !readOnly && dispatch({ type: 'conn/set', channel, patch: { settings: { ...settings, ...patch } } });
  const convs = state.conversations.filter((c) => c.channel === channel);

  const test = async () => {
    if (pending.current || readOnly) return;
    pending.current = true;
    setBusy('test');
    setError('');
    try {
      const r = await messaging.test(channel, channel === 'slack' ? { channel: conn.channel } : {});
      toast(r.detail);
    } catch (e) {
      if (alive.current) setError(e.message);
      else toast(e.message, { tone: 'error' });
    } finally {
      pending.current = false;
      if (alive.current) setBusy(null);
    }
  };
  const disconnect = async () => {
    if (pending.current || readOnly) return;
    pending.current = true;
    setBusy('disconnect');
    setError('');
    try {
      await messaging.disconnect(channel);
      dispatch({ type: 'conn/set', channel, patch: { status: 'disconnected', note: undefined } });
      toast(`${meta.label} disconnected`);
      // closed meanwhile (or another channel's modal is open now): don't close anything else
      if (alive.current) onClose();
    } catch (e) {
      if (alive.current) {
        setError(e.message);
        setBusy(null);
      } else toast(`${meta.label} is still connected: ${e.message}`, { tone: 'error' });
    } finally {
      pending.current = false;
    }
  };

  const rows = [
    ['Account', conn.account],
    [channel === 'sms' ? 'Provider' : 'ID', channel === 'sms' ? conn.provider : conn.accountId],
    channel === 'sms' ? ['Sender', `${conn.sender} · ${conn.smsType === 'qc' ? 'Advertising (QC)' : 'Customer care (CSKH)'}`] : null,
    channel === 'sms' && conn.keyLast4 ? ['API key', `•••• ${conn.keyLast4}`] : null,
    channel === 'telegram' && conn.tokenLast4 ? ['Bot token', `•••• ${conn.tokenLast4}`] : null,
    channel === 'messenger' && conn.pages ? ['Pages', conn.pages.join(', ')] : null,
    channel === 'slack' ? ['Posting to', conn.channel] : null,
    ['Connected since', conn.connectedAt],
    meta.kind === 'customer' ? ['Conversations', String(convs.length)] : null,
  ].filter(Boolean);

  return (
    <>
      {conn.status === 'warning' && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl bg-[#fdf3dc] px-3 py-2.5 text-[12.5px] text-[#8a5a06]">
          <CircleAlert size={15} className="mt-0.5 shrink-0" />
          <span className="flex-1">{conn.note}</span>
          {!readOnly && (
            <button onClick={onReconnect} className="shrink-0 font-bold text-[#7a4d00] underline-offset-2 hover:underline">
              Reconnect
            </button>
          )}
        </div>
      )}
      <Section title="Account">
        <DetailRows rows={rows} />
      </Section>

      {readOnly && <Note className="mb-4">You can see how this channel is set up. A CRM admin connects, configures and disconnects channels.</Note>}

      {meta.kind === 'customer' && (
        <Section title="Routing">
          {/* view-only roles see the settings as they are, not operable */}
          <div className={cx(readOnly && 'pointer-events-none opacity-60')} {...(readOnly ? { inert: '', 'aria-disabled': true } : {})}>
          <RoutingFields value={settings} onChange={(v) => setSettings(v)} />
          <div className="mt-4 flex items-start justify-between gap-4">
            <div>
              <p className="text-[13px] font-semibold text-ink">Away auto-reply</p>
              <p className="mt-0.5 text-[12px] text-ink-4">Sent once per conversation outside business hours.</p>
            </div>
            <Switch checked={!!settings.awayReply} onChange={(v) => setSettings({ awayReply: v })} label="Away auto-reply" />
          </div>
          {settings.awayReply && (
            <textarea
              rows={3}
              value={settings.awayText || ''}
              onChange={(e) => setSettings({ awayText: e.target.value })}
              placeholder="Thanks for your message! We’ll reply during business hours."
              className="mt-2.5 w-full resize-none rounded-xl bg-white px-3.5 py-2.5 text-[16px] text-ink shadow-chip outline-none placeholder:text-ink-4 focus:shadow-[0_0_0_2px_rgb(var(--b-400)/.55)] sm:text-[13px]"
              aria-label="Away auto-reply text"
            />
          )}
          </div>
        </Section>
      )}

      {(channel === 'whatsapp' || channel === 'zalo') && (
        <Section title={channel === 'zalo' ? 'ZBS templates (formerly ZNS)' : 'Message templates'}>
          <TemplateList channel={channel} />
        </Section>
      )}

      {channel === 'slack' && (
        <Section title="Channel">
          <select className={inputCls} value={conn.channel} onChange={(e) => !readOnly && dispatch({ type: 'conn/set', channel, patch: { channel: e.target.value } })} disabled={readOnly} aria-label="Slack channel">
            {SLACK_CHANNELS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Section>
      )}

      {meta.kind === 'customer' && (
        <Section title="Webhook">
          <CopyField label="Callback URL" value={webhookUrl(channel)} />
        </Section>
      )}

      {channel === 'sms' && !readOnly ? (
        <Section>
          <TestSms />
        </Section>
      ) : null}

      {meta.kind === 'customer' && <Note className="mt-5">{REPLY_RULES[channel]}</Note>}
      <ErrorNote>{error}</ErrorNote>

      {confirm && (
        <div className="mt-4 rounded-xl bg-[#fdecec] p-3.5">
          <p className="text-[13px] font-bold text-[#a8302f]">Disconnect {meta.label}?</p>
          <p className="mt-0.5 text-[12px] text-[#a8302f]/80">{meta.kind === 'customer' ? 'New messages stop arriving in Inbox. Existing conversations stay where they are.' : 'Vạn Vật Số stops posting to Slack.'}</p>
          <div className="mt-3 flex justify-end gap-2">
            <Btn variant="ghost" className="h-9" onClick={() => setConfirm(false)} disabled={busy === 'disconnect'}>
              Keep it
            </Btn>
            <button onClick={disconnect} disabled={busy === 'disconnect'} className="inline-flex h-9 items-center gap-2 rounded-full bg-[#c43d3d] px-4 text-[13px] font-semibold text-white hover:bg-[#ad3232] disabled:opacity-70">
              {busy === 'disconnect' ? <Spinner size={14} /> : <Unplug size={14} />}
              Disconnect
            </button>
          </div>
        </div>
      )}

      <div className="-mx-5 -mb-4 mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-black/[.05] px-5 py-3.5">
        {!confirm && !readOnly && (
          <button onClick={() => setConfirm(true)} className="mr-auto inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-[#c43d3d] hover:bg-[#fdecec]">
            <Unplug size={14} /> Disconnect
          </button>
        )}
        {channel !== 'sms' && !readOnly && (
          <Btn variant="soft" onClick={test} disabled={!!busy}>
            {busy === 'test' && <Spinner size={14} />}
            Send test
          </Btn>
        )}
        <Btn onClick={onClose}>Done</Btn>
      </div>
    </>
  );
}

/** Connect or manage one channel. mode: 'connect' | 'manage' */
export default function ConnectModal({ channel, mode: requestedMode, open, onClose, onNavigate, readOnly = false }) {
  const { state } = useStore();
  // a view-only role never reaches the connect flow
  const initialMode = readOnly ? 'manage' : requestedMode;
  const [mode, setMode] = useState(initialMode);
  const [nonce, setNonce] = useState(0);
  const [connected, setConnected] = useState(false); // the connect flow finished: title stops saying "Connect …"
  if (!channel) return <Modal open={false} onClose={onClose} />;
  const meta = CHANNELS[channel];
  const conn = state.connections[channel] || {};
  const title = (
    <span className="flex items-center gap-2.5">
      <ChannelTile channel={channel} size={30} />
      {mode === 'manage' || connected ? meta.label : conn.status === 'warning' ? `Reconnect ${meta.label}` : `Connect ${meta.label}`}
      {(mode === 'manage' || connected) && <ConnectionStatus status={conn.status} />}
    </span>
  );
  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={meta.blurb} width={580}>
      {mode === 'manage' ? (
        <ManageView
          key={`m${nonce}`}
          channel={channel}
          readOnly={readOnly}
          onClose={onClose}
          onReconnect={() => {
            setMode('connect');
            setConnected(false);
            setNonce((n) => n + 1);
          }}
        />
      ) : (
        <ConnectFlow
          key={`c${nonce}`}
          channel={channel}
          onClose={onClose}
          onCancel={initialMode === 'manage' ? () => setMode('manage') : undefined /* a reconnect started from Manage goes back there */}
          onNavigate={onNavigate}
          onConnected={() => setConnected(true)}
        />
      )}
    </Modal>
  );
}
