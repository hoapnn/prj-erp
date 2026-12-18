import { CHANNELS } from '../data/channels';

import { H, dayLabel, demoNow, fmtClock, fmtDayTime, fmtDur, listTime, resetDemoClock, stripAccents } from '../../../platform/clock';

// time helpers live in the platform; re-exported so CRM code keeps one import
export { dayLabel, demoNow, fmtClock, fmtDayTime, listTime, resetDemoClock, stripAccents };
/**
 * What the agent may send right now on this conversation.
 * kind:
 *   open      – free-form reply allowed (window running)
 *   tag       – Messenger: outside 24h, manual reply with HUMAN_AGENT tag (≤ 7 days)
 *   paid      – Zalo: outside the 48h free window, consultation message is billed (≤ 7 days)
 *   template  – only an approved template can be sent (WhatsApp / Zalo ZBS)
 *   blocked   – nothing can be sent until the customer writes again
 *   always    – no window on this channel (SMS, Telegram after /start)
 */
export function replyWindow(conv, now = demoNow()) {
  const ch = CHANNELS[conv.channel];
  const last = conv.lastUserAt;
  const since = last ? now - last : Infinity;
  if (conv.channel === 'sms') return { kind: 'always', canText: true, tone: 'grey', label: 'SMS has no reply window. Advertising SMS can only go out 07:00–22:00.' };
  if (conv.channel === 'telegram') {
    if (!last) return { kind: 'blocked', canText: false, tone: 'red', label: 'Bots can’t message first. Ask the customer to press Start on your bot.' };
    return { kind: 'always', canText: true, tone: 'grey', label: 'The customer started your bot, so you can reply any time.' };
  }
  if (conv.channel === 'whatsapp') {
    if (since < ch.freeHours * H) return { kind: 'open', canText: true, tone: 'green', endsAt: last + ch.freeHours * H, left: fmtDur(last + ch.freeHours * H - now), label: `Customer service window · ${fmtDur(last + ch.freeHours * H - now)} left` };
    return { kind: 'template', canText: false, needsTemplate: true, tone: 'amber', label: last ? 'The 24-hour window has closed. Send an approved template — their reply reopens the conversation.' : 'Start the conversation with an approved template.' };
  }
  if (conv.channel === 'messenger') {
    if (!last) return { kind: 'blocked', canText: false, tone: 'red', label: 'People have to message your Page first. Share your m.me link or wait for them to write.' };
    if (since < ch.freeHours * H) return { kind: 'open', canText: true, tone: 'green', endsAt: last + ch.freeHours * H, left: fmtDur(last + ch.freeHours * H - now), label: `Standard messaging window · ${fmtDur(last + ch.freeHours * H - now)} left` };
    if (since < ch.tagHours * H) return { kind: 'tag', canText: true, tag: 'HUMAN_AGENT', tone: 'amber', endsAt: last + ch.tagHours * H, label: `Outside the 24-hour window. Manual replies go out with the Human agent tag until ${fmtDayTime(last + ch.tagHours * H)}.` };
    return { kind: 'blocked', canText: false, tone: 'red', label: 'More than 7 days since their last message. You can reply once they write again.' };
  }
  if (conv.channel === 'zalo') {
    if (since < ch.freeHours * H) return { kind: 'open', canText: true, tone: 'green', endsAt: last + ch.freeHours * H, left: fmtDur(last + ch.freeHours * H - now), label: `Free consultation window · ${fmtDur(last + ch.freeHours * H - now)} left` };
    if (since < ch.paidHours * H) return { kind: 'paid', canText: true, tone: 'amber', endsAt: last + ch.paidHours * H, label: `Outside the 48-hour free window — this reply is billed as a consultation message. Allowed until ${fmtDayTime(last + ch.paidHours * H)}.` };
    // ZBS sending hours are Vietnam time (UTC+7, no DST), not the browser's time zone
    const hr = new Date(now + 7 * H).getUTCHours();
    const inHours = hr >= ch.templateHours[0] && hr < ch.templateHours[1];
    return { kind: 'template', canText: false, needsTemplate: true, tone: 'amber', templateOpen: inHours, label: `${last ? 'More than 7 days since their last message.' : 'No conversation yet.'} Send an approved ZBS template${inHours ? '' : ' — templates can only go out 06:00–22:00'}.` };
  }
  return { kind: 'always', canText: true, tone: 'grey', label: '' };
}

/** Can this channel open a brand-new conversation with a contact? */
export function canStart(channel) {
  return CHANNELS[channel]?.canStart || 'no';
}

// ---- SMS helpers ----
const GSM = '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà';
const GSM_EXT = '^{}\\[~]|€';
// Segments are packed the way carriers do it: a character is never split across two parts, so a GSM-7
// extension character (2 units) or a UTF-16 surrogate pair (emoji, 2 units) moves whole to the next part.
const packSegments = (units, perPart) => {
  let parts = 1;
  let used = 0;
  for (const u of units) {
    if (used + u > perPart) {
      parts++;
      used = 0;
    }
    used += u;
  }
  return parts;
};
export function smsSegments(text = '') {
  const str = String(text ?? '');
  const chars = [...str]; // code points
  const gsm = chars.every((ch) => GSM.includes(ch) || GSM_EXT.includes(ch));
  if (!gsm) {
    // UCS-2: limits count UTF-16 code units, so an emoji takes 2 of the 70 (or 67 per part)
    const units = chars.map((ch) => ch.length);
    const len = str.length;
    return { encoding: 'Unicode', chars: len, segments: !len ? 0 : len <= 70 ? 1 : packSegments(units, 67), perSegment: len <= 70 ? 70 : 67 };
  }
  const units = chars.map((ch) => (GSM_EXT.includes(ch) ? 2 : 1));
  const total = units.reduce((a, b) => a + b, 0);
  return { encoding: 'GSM-7', chars: total, segments: !total ? 0 : total <= 160 ? 1 : packSegments(units, 153), perSegment: total <= 160 ? 160 : 153 };
}
/** Fill {{1}}, {{2}} … in a template body */
export const fillTemplate = (body, values = []) => body.replace(/\{\{(\d+)\}\}/g, (_, n) => values[Number(n) - 1] || `{{${n}}}`);
