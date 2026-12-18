// In-browser stand-in for the messaging backend. Same interface as http.js.
// It fakes OAuth, credential checks, delivery receipts and customer replies.
import { MOCK_REPLIES } from '../../data/channels';
import { demoNow } from '../../lib/messaging';
import { toISO } from '../../../../platform/format';

const listeners = new Set();
const emit = (e) => listeners.forEach((fn) => fn(e));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const replied = new Set();
// every fake receipt / reply / new conversation is tracked so "Reset demo data" can cancel what's still pending
const pending = new Set();
let epoch = 0; // bumped by reset(); work that started before a reset doesn't schedule follow-ups
const later = (fn, ms) => {
  const t = setTimeout(() => {
    pending.delete(t);
    fn();
  }, ms);
  pending.add(t);
  return t;
};
let seq = 0;
const mid = () => `mm${Date.now().toString(36)}${(seq++).toString(36)}`;

const OAUTH_ACCOUNTS = {
  zalo: [
    { id: 'oa-sales', name: 'Vạn Vật Số', meta: 'Verified OA · 2,418 followers' },
    { id: 'oa-support', name: 'Vạn Vật Số CSKH', meta: 'Verified OA · 912 followers' },
  ],
  messenger: [
    { id: 'pg-crm', name: 'Vạn Vật Số', meta: 'Page · 5.1K followers' },
    { id: 'pg-vn', name: 'Vạn Vật Số Tuyển dụng', meta: 'Page · 1.3K followers' },
  ],
  whatsapp: [{ id: 'waba-main', name: '+1 415 555 0100', meta: 'Vạn Vật Số · display name approved' }],
  slack: [{ id: 'T-vanvatso', name: 'vanvatso', meta: '42 members' }],
};

function fail(message) {
  const e = new Error(message);
  e.code = 'invalid_config';
  throw e;
}

function validate(channel, c) {
  if (channel === 'telegram' && !/^\d{6,12}:[A-Za-z0-9_-]{30,}$/.test(c.botToken || '')) fail('That doesn’t look like a bot token. Copy it from @BotFather — it looks like 123456789:AA…');
  if (channel === 'sms') {
    if (!c.provider) fail('Choose your SMS provider.');
    if ((c.apiKey || '').length < 8) fail('The API key looks too short.');
    if (!c.sender) fail('Enter the sender ID or brandname registered with your provider.');
  }
  if (channel === 'whatsapp' && c.mode === 'manual') {
    if (!/^\d{10,20}$/.test(c.phoneNumberId || '')) fail('Phone number ID is a 10–20 digit number from WhatsApp Manager.');
    if ((c.accessToken || '').length < 20) fail('Paste a permanent (system user) access token.');
  }
  if ((channel === 'zalo' || channel === 'messenger' || channel === 'slack') && !c.accountId) fail('Pick an account to connect.');
}

let trafficStarted = false;
// a fresh inbound message shortly after the app opens (and again after a reset)
const scheduleIntro = () =>
  later(() => {
    const t = demoNow();
    emit({ type: 'message.created', conversationId: 'cv3', message: { id: mid(), dir: 'in', text: 'Also — does the team plan include the Zalo and WhatsApp inbox?', at: t, status: 'received' } });
  }, 40000);

export const mockAdapter = {
  mode: 'demo',

  subscribe(fn) {
    listeners.add(fn);
    if (!trafficStarted) {
      trafficStarted = true;
      scheduleIntro();
    }
    return () => listeners.delete(fn);
  },

  /** Demo only: forget scheduled receipts/replies (called when the demo data is reset). */
  reset() {
    epoch++;
    pending.forEach(clearTimeout);
    pending.clear();
    replied.clear();
    if (trafficStarted) scheduleIntro();
  },

  /** Simulates the provider's consent screen. Resolves with the accounts the user can pick. */
  async startOAuth(channel) {
    await wait(1100);
    return OAUTH_ACCOUNTS[channel] || [];
  },

  async connect(channel, config) {
    const ep = epoch;
    await wait(900 + Math.random() * 500);
    validate(channel, config);
    const today = toISO(new Date(demoNow())); // local date, like the rest of the demo (toISOString is UTC)
    const base = { status: 'connected', connectedAt: today };
    let result;
    if (channel === 'telegram') result = { ...base, account: '@vanvatso_bot', accountId: `Bot ID ${config.botToken.split(':')[0]}`, tokenLast4: config.botToken.slice(-4) };
    else if (channel === 'sms') result = { ...base, account: `${config.smsType === 'qc' ? 'Advertising' : 'Brandname'} ${config.sender}`, provider: config.provider, sender: config.sender, smsType: config.smsType, keyLast4: config.apiKey.slice(-4) };
    else if (channel === 'whatsapp') result = { ...base, account: config.mode === 'manual' ? `Phone number ID ${config.phoneNumberId.slice(0, 4)}…` : '+1 415 555 0100', accountId: config.mode === 'manual' ? `WABA •••• ${(config.wabaId || '0000').slice(-4)}` : 'Phone number ID •••• 8812', note: undefined };
    else {
      const acc = (OAUTH_ACCOUNTS[channel] || []).find((a) => a.id === config.accountId) || { name: config.accountId };
      result = { ...base, account: acc.name, accountId: acc.meta, ...(channel === 'messenger' ? { pages: config.pages || [acc.name] } : {}), ...(channel === 'slack' ? { channel: config.slackChannel || '#sales-team' } : {}) };
    }
    if (channel === 'telegram' && ep === epoch) {
      // someone presses Start on the bot a few seconds later
      later(() => {
        const t = demoNow();
        emit({
          type: 'conversation.created',
          conversation: {
            id: `cv-tg-${Date.now().toString(36)}`, channel: 'telegram', contact: null, name: 'Dmitri Volkov', org: 'Volkov Studio', handle: '@dvolkov',
            assignee: null, status: 'open', unread: 2, lastUserAt: t,
            messages: [
              { id: mid(), dir: 'in', text: '/start', at: t - 40e3, status: 'received' },
              { id: mid(), dir: 'in', text: 'Hi! Can your CRM post leads from our Telegram channel into the pipeline?', at: t, status: 'received' },
            ],
          },
        });
      }, 6000);
    }
    return result;
  },

  async disconnect() {
    await wait(500);
    return { status: 'disconnected' };
  },

  async test(channel, payload = {}) {
    await wait(800);
    if (channel === 'sms' && payload.to && !/^\+?[\d\s()-]{8,}$/.test(payload.to)) fail('Enter a phone number in international format, e.g. +84 90 000 0000.');
    return { ok: true, detail: channel === 'slack' ? `Test message posted to ${payload.channel || '#sales-team'}` : 'Test message accepted by the provider' };
  },

  /** Returns the outgoing message right away; receipts and replies arrive as events. */
  async sendMessage({ conversation, text, template, tag, author = 'ava' }) {
    const ep = epoch;
    await wait(250);
    const id = mid();
    const message = { id, dir: 'out', text, at: demoNow(), status: 'sent', author, ...(template ? { template } : {}), ...(tag ? { tag } : {}) };
    const cid = conversation.id;
    if (ep !== epoch) return message;
    later(() => emit({ type: 'message.status', conversationId: cid, messageId: id, status: 'delivered' }), 1200);
    if (conversation.channel !== 'sms') later(() => emit({ type: 'message.status', conversationId: cid, messageId: id, status: 'read' }), 2600);
    if (!replied.has(cid)) {
      replied.add(cid);
      later(() => emit({ type: 'typing', conversationId: cid, typing: true }), 3200);
      later(() => {
        emit({ type: 'typing', conversationId: cid, typing: false });
        emit({ type: 'message.created', conversationId: cid, message: { id: mid(), dir: 'in', text: MOCK_REPLIES[cid] || MOCK_REPLIES.default, at: demoNow(), status: 'received' } });
      }, 6200);
    }
    return message;
  },

  async notifySlack({ channel = '#sales-team' }) {
    await wait(600);
    return { ok: true, channel };
  },
};

