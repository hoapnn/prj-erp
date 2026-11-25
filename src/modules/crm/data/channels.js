// Messaging channels: metadata, demo connections, demo conversations.
// Brand marks are NOT reproduced — each channel uses a generic icon on a coloured tile.
import { Bot, Hash, MessageCircle, MessageSquare, Phone, Smartphone } from 'lucide-react';

export const at = (s) => {
  // 'YYYY-MM-DD HH:MM' in local time → epoch ms
  const [d, t = '00:00'] = s.split(' ');
  const [y, m, day] = d.split('-').map(Number);
  const [hh, mm] = t.split(':').map(Number);
  return new Date(y, m - 1, day, hh, mm).getTime();
};

// Reply-window rules (hours). See docs/INTEGRATIONS.md for sources.
export const CHANNELS = {
  zalo: {
    label: 'Zalo OA',
    short: 'Zalo',
    color: '#0a68f5',
    icon: MessageSquare,
    kind: 'customer',
    blurb: 'Reply to customers who message your Official Account and send approved ZBS templates (formerly ZNS).',
    identity: 'Zalo user',
    freeHours: 48, // consultation messages are free within 48h of the user's last interaction
    paidHours: 24 * 7, // OpenAPI allows consultation messages up to 7 days after it, billed
    templateName: 'ZBS template',
    templateHours: [6, 22], // ZBS templates can only be sent 06:00–22:00 (UTC+7)
    canStart: 'template', // can reach a phone number with an approved ZBS template
  },
  sms: {
    label: 'SMS',
    short: 'SMS',
    color: '#5b6573',
    icon: Smartphone,
    kind: 'customer',
    blurb: 'Two-way SMS through your provider, with a registered brandname for customer-care messages.',
    identity: 'Phone',
    canStart: 'free',
    adHours: [7, 22], // advertising SMS only 07:00–22:00
  },
  messenger: {
    label: 'Messenger',
    short: 'Messenger',
    color: '#5b5ff0',
    icon: MessageCircle,
    kind: 'customer',
    blurb: 'Messages sent to your Facebook Pages, answered inside the 24-hour standard window.',
    identity: 'Page-scoped ID',
    freeHours: 24,
    tagHours: 24 * 7, // HUMAN_AGENT tag: manual replies up to 7 days
    canStart: 'no', // the person has to message the Page first
  },
  whatsapp: {
    label: 'WhatsApp',
    short: 'WhatsApp',
    color: '#1f9d57',
    icon: Phone,
    kind: 'customer',
    blurb: 'WhatsApp Business Platform (Cloud API): free-form replies for 24 hours, approved templates after.',
    identity: 'WhatsApp number',
    freeHours: 24,
    templateName: 'message template',
    canStart: 'template',
  },
  telegram: {
    label: 'Telegram',
    short: 'Telegram',
    color: '#2797d3',
    icon: Bot,
    kind: 'customer',
    blurb: 'A Telegram bot for your team. Customers press Start on the bot, then you can reply any time.',
    identity: 'Telegram user',
    canStart: 'no', // bots cannot message a user first
  },
  slack: {
    label: 'Slack',
    short: 'Slack',
    color: '#5a1f5e',
    icon: Hash,
    kind: 'team',
    blurb: 'Post deal wins, new conversations and missed replies to your team’s Slack channels.',
  },
};
export const CUSTOMER_CHANNELS = ['zalo', 'sms', 'messenger', 'whatsapp', 'telegram'];

export const SLACK_CHANNELS = ['#sales-team', '#sales-wins', '#deal-desk', '#general'];
export const SMS_PROVIDERS = ['eSMS', 'SpeedSMS', 'VietGuys', 'Twilio', 'Vonage'];

// status: connected | warning | disconnected
export const CONNECTIONS = {
  zalo: { status: 'connected', account: 'Vạn Vật Số', accountId: 'OA ID •••• 5561', connectedAt: '2026-09-02', settings: { autoLink: true, assign: 'owner', awayReply: false, awayText: 'Cảm ơn anh/chị đã nhắn Vạn Vật Số! Team sẽ phản hồi trong giờ làm việc (8:00–18:00).' } },
  sms: { status: 'connected', account: 'Brandname VANVATSO', provider: 'eSMS', sender: 'VANVATSO', smsType: 'cskh', keyLast4: '9F2A', connectedAt: '2026-08-11', settings: { autoLink: true, assign: 'owner', awayReply: false, awayText: '' } },
  messenger: { status: 'connected', account: 'Vạn Vật Số', pages: ['Vạn Vật Số'], connectedAt: '2026-08-20', settings: { autoLink: true, assign: 'roundrobin', awayReply: true, awayText: 'Thanks for your message! We reply within business hours (8:00–18:00 ICT).' } },
  whatsapp: { status: 'warning', account: '+1 415 555 0100', accountId: 'Phone number ID •••• 8812', note: 'Access token expires in 3 days. Reconnect to keep receiving messages.', connectedAt: '2026-10-05', settings: { autoLink: true, assign: 'owner', awayReply: false, awayText: '' } },
  telegram: { status: 'disconnected', settings: { autoLink: true, assign: 'me', awayReply: false, awayText: '' } },
  slack: { status: 'connected', account: 'vanvatso', connectedAt: '2026-07-14', channel: '#sales-team', rules: { dealWon: true, newConversation: true, slaBreach: true, dailyDigest: false } },
};

export const TEMPLATES = {
  whatsapp: [
    { id: 'wa_follow_up', name: 'follow_up_quote', category: 'Utility', lang: 'en', status: 'approved', body: 'Hi {{1}}, following up on the {{2}} quote we sent. Do you have a few minutes this week to go through it?', vars: ['Customer name', 'Topic'] },
    { id: 'wa_meeting', name: 'meeting_reminder', category: 'Utility', lang: 'en', status: 'approved', body: 'Hi {{1}}, a quick reminder about our call on {{2}}. Reply here if you need to reschedule.', vars: ['Customer name', 'Date and time'] },
    { id: 'wa_year_end', name: 'year_end_offer', category: 'Marketing', lang: 'en', status: 'pending', body: 'Hi {{1}}, our year-end plans are live until Dec 31. Want me to send the details?', vars: ['Customer name'] },
  ],
  zalo: [
    { id: 'zbs_quote', name: 'Gửi báo giá', category: 'Chăm sóc khách hàng', lang: 'vi', status: 'approved', body: 'Xin chào {{1}}, Vạn Vật Số đã gửi báo giá {{2}} cho quý khách. Vui lòng phản hồi tin nhắn này nếu cần hỗ trợ thêm.', vars: ['Tên khách hàng', 'Mã báo giá'] },
    { id: 'zbs_appointment', name: 'Nhắc lịch hẹn', category: 'Giao dịch', lang: 'vi', status: 'approved', body: 'Xin chào {{1}}, Vạn Vật Số xin nhắc lịch hẹn của quý khách lúc {{2}}. Trả lời tin nhắn này để đổi lịch.', vars: ['Tên khách hàng', 'Thời gian'] },
    { id: 'zbs_feedback', name: 'Khảo sát sau demo', category: 'Hậu mãi', lang: 'vi', status: 'rejected', body: 'Cảm ơn {{1}} đã tham gia buổi demo. Quý khách đánh giá buổi demo thế nào?', vars: ['Tên khách hàng'] },
  ],
};

export const SAVED_REPLIES = [
  { id: 'r1', title: 'Got it', text: 'Thanks for reaching out — I’ll get back to you within the hour.' },
  { id: 'r2', title: 'Book a call', text: 'Could we set up a 20-minute call this week? Let me know a time that suits you.' },
  { id: 'r3', title: 'Báo giá', text: 'Cảm ơn anh/chị đã quan tâm Vạn Vật Số. Em sẽ gửi báo giá chi tiết trong hôm nay ạ.' },
  { id: 'r4', title: 'Hẹn demo', text: 'Anh/chị có tiện tham gia buổi demo 30 phút vào tuần này không ạ?' },
];

// One canned customer reply per conversation, used by the mock adapter
export const MOCK_REPLIES = {
  cv1: 'Dạ vâng, em cảm ơn ạ. Bên em cần thêm phần tự động nhắc lịch qua Zalo nữa.',
  cv3: 'Perfect, thanks! Send the updated quote over when it’s ready.',
  cv4: 'Got it, forwarding to legal now.',
  cv5: 'Ok bạn, mình đợi hướng dẫn nhé.',
  cv6: '11:30 works. See you then!',
  cv7: 'Great — see you at 5.',
  default: 'Thanks, got it 👍',
};

const m = (id, dir, text, when, extra = {}) => ({ id, dir, text, at: at(when), status: dir === 'out' ? 'read' : 'received', ...extra });

export const CONVERSATIONS = [
  {
    id: 'cv1', channel: 'zalo', contact: null, name: 'Trần Thu Hà', org: 'Saigon Coffee Roasters', handle: 'Zalo UID •••• 4417', phone: '+84 9•• ••• 142',
    assignee: null, status: 'open', unread: 2, lastUserAt: at('2026-11-23 14:05'),
    messages: [
      m('m1', 'in', 'Chào anh/chị, bên mình là Saigon Coffee Roasters ạ.', '2026-11-23 13:58'),
      m('m2', 'in', 'Mình muốn hỏi báo giá Vạn Vật Số cho team sales 15 người, có kết nối được Zalo OA không ạ?', '2026-11-23 14:05'),
    ],
  },
  {
    id: 'cv2', channel: 'whatsapp', contact: 'c3', name: 'Mateo Silva', org: 'Orbital Freight', handle: '+1 312 555 0119',
    assignee: 'ava', status: 'open', unread: 0, lastUserAt: at('2026-11-22 10:12'),
    messages: [
      m('m1', 'in', 'Hi Ava — can you share pricing for 40 trucks on the fleet tracking suite?', '2026-11-21 16:40'),
      m('m2', 'out', 'Sure Mateo, I’ll send the breakdown tomorrow morning.', '2026-11-21 17:05', { author: 'ava' }),
      m('m3', 'in', 'Thanks. Also need to confirm the GPS hardware is included.', '2026-11-22 10:12'),
    ],
  },
  {
    id: 'cv3', channel: 'messenger', contact: 'c11', name: 'Amara Nwosu', org: 'Brightline Media', handle: 'PSID •••• 2290',
    assignee: 'lena', status: 'open', unread: 2, lastUserAt: at('2026-11-23 13:40'),
    messages: [
      m('m1', 'in', 'Hey! Quick one — can we add 10 more seats to the team plan quote?', '2026-11-23 13:31'),
      m('m2', 'in', 'Ideally before Friday, our budget review is then.', '2026-11-23 13:40'),
    ],
  },
  {
    id: 'cv4', channel: 'sms', contact: 'c5', name: 'Victor Alvarez', org: 'Helios Energy', handle: '+1 713 555 0190',
    assignee: 'marcus', status: 'open', unread: 1, lastUserAt: at('2026-11-23 12:58'),
    messages: [
      m('m1', 'out', 'Hi Victor, the redlines for the Helios renewal are coming today. – Marcus, Vạn Vật Số', '2026-11-23 09:10', { author: 'marcus', status: 'delivered' }),
      m('m2', 'in', 'Thanks. Legal is waiting on them, can you send by 4pm?', '2026-11-23 12:58'),
    ],
  },
  {
    id: 'cv5', channel: 'zalo', contact: null, name: 'Lê Hoàng Nam', org: 'Mekong Freight', handle: 'Zalo UID •••• 9032', phone: '+84 9•• ••• 318',
    assignee: 'diego', status: 'open', unread: 0, lastUserAt: at('2026-11-20 09:15'),
    messages: [
      m('m1', 'in', 'Chào bạn, mình xem demo Vạn Vật Số hôm trước rồi.', '2026-11-20 09:02'),
      m('m2', 'in', 'Bên bạn có hỗ trợ nhập dữ liệu khách hàng từ Excel không?', '2026-11-20 09:15'),
      m('m3', 'out', 'Dạ có ạ, anh nhập được file .xlsx hoặc .csv. Em gửi hướng dẫn chi tiết sau nhé.', '2026-11-20 10:30', { author: 'diego' }),
    ],
  },
  {
    id: 'cv6', channel: 'messenger', contact: 'c7', name: 'Hannah Brooks', org: 'Northwind Studio', handle: 'PSID •••• 7716',
    assignee: 'ava', status: 'open', unread: 0, lastUserAt: at('2026-11-21 15:20'),
    messages: [m('m1', 'in', 'Looking forward to the quarterly review. Could we move it to 11:30?', '2026-11-21 15:20')],
  },
  {
    id: 'cv7', channel: 'whatsapp', contact: 'c6', name: 'Priya Raman', org: 'Lumen Health', handle: '+1 617 555 0107',
    assignee: 'lena', status: 'open', unread: 0, lastUserAt: at('2026-11-23 11:36'),
    messages: [
      m('m1', 'in', 'Hi! Is the demo at 5 still on? I’ll bring two people from our clinics team.', '2026-11-23 11:20'),
      m('m2', 'out', 'Yes, still on! I’ll send the meeting link an hour before. – Lena', '2026-11-23 11:34', { author: 'lena' }),
      m('m3', 'in', 'Great, thanks 🙏', '2026-11-23 11:36'),
    ],
  },
  {
    id: 'cv8', channel: 'sms', contact: 'c16', name: 'Grace Liu', org: 'Maple Insurance', handle: '+1 416 555 0194',
    assignee: 'diego', status: 'closed', unread: 0, lastUserAt: null,
    messages: [m('m1', 'out', 'Hi Grace, Diego from Vạn Vật Số here. Confirming our claims automation call on Tuesday at 10:00.', '2026-11-22 08:00', { author: 'diego', status: 'delivered' })],
  },
];

// Identities on file for CRM contacts (used by "Message" in the contact drawer)
export const CONTACT_CHANNELS = {
  c1: { sms: '+1 415 555 0142', whatsapp: '+1 415 555 0142' },
  c2: { sms: '+1 415 555 0178' },
  c3: { sms: '+1 312 555 0119', whatsapp: '+1 312 555 0119' },
  c4: { sms: '+1 646 555 0163', telegram: '@samuel_cobalt' },
  c5: { sms: '+1 713 555 0190' },
  c6: { sms: '+1 617 555 0107', whatsapp: '+1 617 555 0107' },
  c7: { messenger: 'PSID •••• 7716', sms: '+1 503 555 0125' },
  c11: { messenger: 'PSID •••• 2290', sms: '+1 404 555 0172' },
  c16: { sms: '+1 416 555 0194' },
};
