# Kết nối kênh liên lạc — hợp đồng frontend ↔ backend

Tài liệu này mô tả phần **Inbox + Channels** của Vạn Vật Số: frontend cần backend làm gì, dữ liệu trao đổi có dạng nào, và quy định riêng của từng nền tảng (Zalo OA, SMS, Messenger, WhatsApp, Telegram, Slack).

> Bản demo chạy hoàn toàn trong trình duyệt bằng `src/services/messaging/mock.js` (giả lập OAuth, kiểm tra thông tin, trạng thái gửi và tin trả lời). Khi có backend thật, chỉ cần đặt `VITE_API_URL` — giao diện giữ nguyên.

---

## 1. Kiến trúc

```
                ┌──────────────────────── your backend ────────────────────────┐
 Browser        │                                                               │      Providers
 (Vạn Vật Số UI)    │  REST  /channels, /conversations, /slack, /oauth              │
   │  fetch ───►│──────────────────────────────────────────────────────────────►│──► Zalo OpenAPI
   │            │                                                               │──► Graph API (Messenger, WhatsApp)
   │◄── SSE ────│  /events  (message.created, message.status, ...)              │──► Telegram Bot API
   │            │                                                               │──► SMS provider API
   │            │  /webhooks/{zalo|messenger|whatsapp|telegram|sms}  ◄──────────│◄── webhooks (tin đến, receipt)
   │            │  /slack/... (OAuth callback, chat.postMessage)                │──► Slack Web API
   │            │                                                               │
   │            │  DB: connections (token mã hoá), conversations, messages      │
                └───────────────────────────────────────────────────────────────┘
```

- **Webhook đi vào backend**, không bao giờ vào trình duyệt. Backend xác minh chữ ký, lưu tin, rồi đẩy sự kiện xuống trình duyệt qua SSE.
- **Gửi tin đi** luôn qua backend (`POST /conversations/:id/messages`). Backend kiểm tra lại khung trả lời của kênh trước khi gọi API nhà cung cấp — quy tắc trong `src/lib/messaging.js` chỉ để hiển thị, không thay thế kiểm tra phía server.
- **Token/secret chỉ nằm ở server.** Trình duyệt chỉ thấy 4 ký tự cuối (`keyLast4`, `tokenLast4`).

## 2. Chọn adapter

```bash
# demo (mặc định): không đặt biến → mock adapter
npm run dev

# backend thật
VITE_API_URL=https://api.example.com/api npm run dev
```

`src/services/messaging/index.js` chọn `createHttpAdapter(VITE_API_URL)` khi biến có giá trị, ngược lại dùng `mockAdapter`. Hai adapter có cùng interface:

| Hàm | Ý nghĩa |
|---|---|
| `subscribe(fn)` → `unsubscribe` | Nhận sự kiện realtime |
| `startOAuth(channel)` → `accounts[]` | Mở màn hình đồng ý của nhà cung cấp, trả danh sách tài khoản (OA, Page, số WhatsApp, workspace Slack) |
| `connect(channel, config)` → `connection` | Lưu thông tin kết nối |
| `disconnect(channel)` | Ngắt kết nối |
| `test(channel, payload)` → `{ ok, detail }` | Gửi thử (SMS test, Slack test…) |
| `sendMessage({ conversation, text, template, tag })` → `message` | Gửi tin |
| `notifySlack(payload)` → `{ ok, channel }` | Đăng lên Slack |

## 3. REST + SSE (khớp `src/services/messaging/http.js`)

Mọi request gửi kèm cookie (`credentials: 'include'`) và `Content-Type: application/json`. Lỗi trả về status ≠ 2xx với body `{ "message": "…", "code": "…" }` — `message` được hiển thị nguyên văn cho người dùng.

| Method | Path | Body | Trả về |
|---|---|---|---|
| `GET` | `/events` | — | Server-Sent Events (xem dưới) |
| `GET` | `/oauth/:channel/start` | — | Redirect tới trang đồng ý của nhà cung cấp (mở trong popup) |
| `POST` | `/channels/:channel/connect` | `config` (tuỳ kênh, mục 5) | Đối tượng `Connection` (mục 4) |
| `DELETE` | `/channels/:channel` | — | `204` hoặc `{ "status": "disconnected" }` |
| `POST` | `/channels/:channel/test` | ví dụ `{ "to": "+84…" }` hoặc `{ "channel": "#sales-team" }` | `{ "ok": true, "detail": "…" }` |
| `POST` | `/conversations/:id/messages` | `{ "text", "template"?, "tag"? }` | Đối tượng `Message` với `status: "sent"` |
| `POST` | `/slack/notify` | ví dụ `{ "channel": "#sales-team", "text": "…", "conversationId"? }` | `{ "ok": true, "channel": "#sales-team" }` |

`:channel` ∈ `zalo | sms | messenger | whatsapp | telegram | slack`.

### Sự kiện SSE

`GET /events` gửi các event có tên sau, `data` là JSON:

| `event:` | `data` | Store xử lý |
|---|---|---|
| `message.created` | `{ "conversationId", "message": Message }` | thêm tin; tin `dir: "in"` cập nhật `lastUserAt`, tăng `unread`, tạo thông báo |
| `message.status` | `{ "conversationId", "messageId", "status" }` | đổi trạng thái `sent → delivered → read` (hoặc `failed`) |
| `conversation.created` | `{ "conversation": Conversation }` | thêm hội thoại mới (ví dụ người dùng bấm Start trên bot Telegram) |
| `typing` | `{ "conversationId", "typing": true \| false }` | hiện "đang nhập…" |

Ví dụ:

```
event: message.created
data: {"conversationId":"cv3","message":{"id":"wamid.HBg…","dir":"in","text":"Hi!","at":1795480000000,"status":"received"}}
```

### Luồng OAuth (popup)

1. Frontend mở `GET {base}/oauth/:channel/start` trong popup `vvs-oauth`.
2. Backend chuyển tới nhà cung cấp, nhận `code` ở callback, đổi lấy token, lưu (mã hoá), lấy danh sách tài khoản.
3. Trang callback gọi:

```js
window.opener.postMessage({ type: 'vvs-oauth', channel: 'messenger', accounts: [{ id: 'pg-crm', name: 'Vạn Vật Số', meta: 'Page · 5.1K followers' }] }, 'https://app.example.com');
window.close();
```

   Lỗi: `{ type: 'vvs-oauth', channel, error: 'Người dùng đã huỷ' }`. Nên đặt `targetOrigin` đúng domain frontend (không dùng `*`).

4. Người dùng chọn tài khoản → `POST /channels/:channel/connect` với `{ accountId, … }`.

## 4. Dạng dữ liệu

```ts
type Channel = 'zalo' | 'sms' | 'messenger' | 'whatsapp' | 'telegram' | 'slack';

interface Connection {
  status: 'connected' | 'warning' | 'disconnected';
  account?: string;        // tên hiển thị: OA, Page, số điện thoại, @bot, workspace
  accountId?: string;      // mô tả đã che bớt, ví dụ "OA ID •••• 5561"
  connectedAt?: string;    // 'YYYY-MM-DD'
  note?: string;           // lý do 'warning', ví dụ token sắp hết hạn
  settings?: { autoLink: boolean; assign: 'owner' | 'roundrobin' | 'me'; awayReply: boolean; awayText: string };
  // theo kênh
  provider?: string; sender?: string; smsType?: 'cskh' | 'qc'; keyLast4?: string;   // sms
  pages?: string[];                                                                  // messenger
  tokenLast4?: string;                                                               // telegram
  channel?: string; rules?: { dealWon: boolean; newConversation: boolean; slaBreach: boolean; dailyDigest: boolean }; // slack
}

interface Conversation {
  id: string;
  channel: Exclude<Channel, 'slack'>;
  contact: string | null;  // id contact trong CRM; null = chưa liên kết
  name: string; org?: string;
  handle: string;          // UID Zalo, PSID, số điện thoại, @username
  phone?: string;
  assignee: string | null; // id người phụ trách
  status: 'open' | 'closed';
  unread: number;
  lastUserAt: number | null; // epoch ms của tin gần nhất KHÁCH gửi — dùng để tính khung trả lời
  messages: Message[];
}

interface Message {
  id: string;              // nên dùng id của nhà cung cấp để chống trùng
  dir: 'in' | 'out';
  text: string;
  at: number;              // epoch ms
  status: 'received' | 'sent' | 'delivered' | 'read' | 'failed';
  author?: string;         // người gửi (tin đi)
  template?: string;       // tên mẫu tin đã duyệt (vd. "follow_up_quote"); `text` là nội dung đã điền biến
  tag?: string;            // Messenger: 'HUMAN_AGENT'
}
```

Dữ liệu mẫu nằm ở `src/data/channels.js` (`CONNECTIONS`, `CONVERSATIONS`, `TEMPLATES`).

## 5. Từng nền tảng

### Quy tắc khung trả lời (frontend hiển thị theo `replyWindow()` trong `src/lib/messaging.js`)

| Kênh | Được nhắn tự do | Sau đó | Bắt đầu hội thoại mới |
|---|---|---|---|
| WhatsApp | 24 giờ kể từ tin/cuộc gọi gần nhất của khách | chỉ mẫu tin đã duyệt | mẫu tin đã duyệt, khách phải opt-in |
| Messenger | 24 giờ (khung tiêu chuẩn) | trả lời thủ công kèm tag `HUMAN_AGENT` tới 7 ngày | không — khách phải nhắn Page trước |
| Zalo OA | tin tư vấn miễn phí 48 giờ | tin tư vấn tính phí tới 7 ngày (OpenAPI), sau đó mẫu ZBS | mẫu ZBS (gửi theo SĐT hoặc UID) |
| Telegram | không giới hạn sau khi khách bấm Start | — | không — bot không nhắn trước được |
| SMS | không có khung | — | được; SMS quảng cáo chỉ 07:00–22:00 |

### Zalo OA

Checklist:
- OA đã xác thực; tạo ứng dụng trên **developers.zalo.me**, liên kết với OA, xin quyền gọi API.
- OAuth để lấy OA access token + refresh token; backend tự làm mới token trước khi hết hạn (trạng thái `warning` trên giao diện khi sắp hết hạn).
- Khai báo Webhook URL (`https://api.example.com/api/webhooks/zalo`) và chọn sự kiện tin nhắn cần nhận.
- Xác minh chữ ký webhook: Zalo ký sự kiện bằng MAC (HMAC-SHA256) dùng **OA Secret Key**. Tên header và chuỗi được băm cần lấy đúng theo tài liệu webhook trên developers.zalo.me trước khi triển khai.
- Đăng ký và chờ duyệt mẫu **ZBS Template Message** (từ 2026 hợp nhất ZNS và tin UID); mỗi mẫu phải được Zalo duyệt trước khi gửi.

Quy tắc:
- Tin tư vấn gửi trong 48 giờ kể từ tương tác cuối của khách được miễn phí; sau 48 giờ tính phí; qua OpenAPI chỉ gửi được tới 7 ngày kể từ tương tác cuối ([QUASA](https://quasa.io/vi/media/chon-goi-zalo-oa-the-nao-khi-api-chi-mo-tu-tang-truong)).
- ZBS Template Message là mô hình mẫu tin thống nhất, mọi mẫu phải được duyệt trước ([Infobip](https://www.infobip.com/docs/zalo/message-templates)); mẫu chỉ gửi được trong khung 06:00–22:00 giờ Việt Nam (mã lỗi `ERR_ZBS_PROHIBITED_TIMEFRAME` — [Nhanh.vn API](https://apidocs.nhanh.vn/v3/zalo/zbs)).
- Các con số và chính sách Zalo thay đổi khá thường xuyên — đối chiếu lại trên developers.zalo.me / oa.zalo.me trước khi go-live.

`connect` config: `{ accountId }` (OA đã chọn sau OAuth).

### SMS (Brandname)

Checklist:
- Tài khoản ở nhà cung cấp (eSMS, SpeedSMS, VietGuys, Twilio, Vonage…), API key/secret.
- Brandname đã được nhà mạng duyệt; phân biệt loại **CSKH** và **QC** (quảng cáo) vì hồ sơ và quy định khác nhau ([VietGuys](https://www.brandsvietnam.com/congdong/topic/3-dieu-kien-can-kiem-tra-truoc-khi-trien-khai-sms-brandname-cho-chuoi-ban-l)).
- Đăng ký URL callback để nhận trạng thái gửi và tin trả lời (ví dụ eSMS hỗ trợ tham số `CallbackUrl` — [eSMS](https://developers.esms.vn/esms-api/ham-gui-tin/tin-zalo-tu-van-dang-van-ban)).

Quy tắc:
- Tin quảng cáo chỉ được gửi 07:00–22:00 ([MISA AMIS](https://amis.misa.vn/72850/phan-mem-sms-marketing/)).
- Tiếng Việt có dấu dùng mã Unicode (70 ký tự/tin, 67 khi ghép); bỏ dấu để dùng GSM-7 (160/153). Composer có bộ đếm và nút bỏ dấu (`smsSegments`, `stripAccents`).

`connect` config: `{ provider, apiKey, apiSecret?, sender, smsType: 'cskh' | 'qc' }`.

### Facebook Messenger

Checklist:
- Ứng dụng Meta + Facebook Login để lấy Page access token cho từng Page; quyền nhắn tin của Page (ví dụ `pages_messaging`) phải qua App Review — kiểm tra lại danh sách quyền hiện hành trong tài liệu Meta.
- Webhook: Meta gửi `GET` với `hub.mode=subscribe`, `hub.verify_token`, `hub.challenge`; backend so `hub.verify_token` với chuỗi đã cấu hình và trả lại `hub.challenge` ([Meta — Getting started with webhooks](https://developers.facebook.com/docs/graph-api/webhooks/getting-started)).
- Chữ ký: header `X-Hub-Signature-256: sha256=<hex>` là HMAC-SHA256 của payload với App Secret ([Meta — WhatsApp webhook endpoint](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint)). Tính trên **raw body** trước khi parse JSON.
- Meta thử lại webhook lỗi trong tối đa 36 giờ → xử lý trùng lặp bằng message id ([Meta](https://developers.facebook.com/docs/graph-api/webhooks/getting-started)).

Quy tắc:
- Khung tiêu chuẩn 24 giờ; tag `HUMAN_AGENT` cho phép nhân viên trả lời thủ công trong 7 ngày ([Messenger policy](https://developers.facebook.com/documentation/business-messaging/messenger-platform/policy)).
- Một số message tag (`CONFIRMED_EVENT_UPDATE`, `ACCOUNT_UPDATE`, `POST_PURCHASE_UPDATE`) bị ngừng trong 2026 ([Send API](https://developers.facebook.com/docs/messenger-platform/send-messages)) — giao diện không dùng các tag này.

`connect` config: `{ accountId, pages?: string[] }`.

### WhatsApp (Cloud API)

Checklist:
- WhatsApp Business Account (WABA), Phone number ID, access token dài hạn (system user) hoặc Embedded Signup.
- Webhook: cùng cơ chế verify (`hub.*`) và chữ ký `X-Hub-Signature-256` như Messenger ([Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint)).
- Đồng bộ danh sách message template và trạng thái duyệt để composer hiển thị.

Quy tắc ([Meta — Send messages](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages)):
- Khi khách nhắn hoặc gọi, khung chăm sóc khách hàng 24 giờ bắt đầu và được làm mới mỗi lần khách nhắn lại.
- Ngoài khung chỉ gửi được template đã duyệt; chỉ nhắn cho người đã opt-in.

`connect` config: `{ mode: 'embedded' }` hoặc `{ mode: 'manual', phoneNumberId, wabaId, accessToken }`.

### Telegram

Checklist:
- Tạo bot với @BotFather, lấy token dạng `123456789:AA…`.
- `setWebhook` tới URL HTTPS của backend (webhook bắt buộc TLS — [Telegram webhooks](https://core.telegram.org/bots/webhooks)), đặt `secret_token` (1–256 ký tự `A-Z a-z 0-9 _ -`); Telegram gửi lại giá trị này trong header `X-Telegram-Bot-Api-Secret-Token` ở mỗi request ([Bot API](https://core.telegram.org/bots/api)).
- Telegram thử lại khi backend trả status không phải 2xx → cần chống trùng theo `update_id` ([Bot API](https://core.telegram.org/bots/api)).

Quy tắc:
- Bot không thể nhắn trước; khách phải bấm Start (hoặc nhắn bot) rồi mới trả lời được ([Sinch](https://support.sinch.com/hc/en-us/articles/54629170811027-Is-it-possible-to-use-a-Telegram-Bot-to-send-campaign-or-regular-updates-to-Telegram-users)).

`connect` config: `{ botToken }`.

### Slack (thông báo nội bộ)

Checklist ([Slack — Installing with OAuth](https://docs.slack.dev/authentication/installing-with-oauth)):
- Chuyển người dùng tới `https://slack.com/oauth/v2/authorize?client_id=…&scope=chat:write[,incoming-webhook]&redirect_uri=…&state=…`.
- Callback đổi `code` bằng `oauth.v2.access` (code hết hạn sau 10 phút, kiểm tra `state`) → nhận bot token `xoxb-…`.
- Đăng tin bằng `chat.postMessage` với scope `chat:write` ([scope chat:write](https://docs.slack.dev/reference/scopes/chat.write.md)).
- Nếu nhận request từ Slack (nút bấm, slash command, Events API): xác minh `X-Slack-Signature` = `v0=` + hex HMAC-SHA256 của chuỗi `v0:{X-Slack-Request-Timestamp}:{raw body}` với Signing Secret, so sánh an toàn thời gian, và từ chối timestamp lệch quá 5 phút ([Slack — Verifying requests](https://docs.slack.dev/authentication/verifying-requests-from-slack)).

Quy tắc gửi (cấu hình trong trang Channels): deal Won, hội thoại mới chưa ai nhận, quá hạn phản hồi, bản tin ngày.

`connect` config: `{ accountId, slackChannel }`.

## 6. Bảo mật & vận hành

- **Secret chỉ ở server**: token OA, Page token, WhatsApp token, bot token, API key SMS, Slack bot token, app secret / signing secret. Mã hoá khi lưu (KMS hoặc libsodium), xoay vòng định kỳ; API trả về frontend chỉ 4 ký tự cuối.
- **Xác minh chữ ký mọi webhook** trên raw body (Meta `X-Hub-Signature-256`, Slack `X-Slack-Signature`, Telegram `X-Telegram-Bot-Api-Secret-Token`, MAC của Zalo theo tài liệu Zalo). Sai chữ ký → `401`, không xử lý.
- **Trả 200 nhanh, xử lý bất đồng bộ**: đẩy webhook vào queue rồi trả lời ngay để nhà cung cấp không retry.
- **Idempotency**: khoá duy nhất theo id của nhà cung cấp (WhatsApp `wamid`, Messenger `mid`, Telegram `update_id`, id tin Zalo/SMS) vì webhook có thể đến lặp.
- **Kiểm tra khung trả lời ở server** trước khi gửi (không tin vào client), trả lỗi rõ ràng (`code: 'window_closed'`, `'template_required'`, `'outside_sending_hours'`).
- **Rate limit & retry có backoff** khi gọi API nhà cung cấp; giới hạn số tin/giây theo kênh.
- **Quyền**: chỉ người phụ trách/được phân quyền mới đọc hội thoại; ghi audit log khi kết nối/ngắt kênh và khi xuất dữ liệu.
- **Dữ liệu cá nhân**: lưu SĐT/UID tối thiểu cần thiết, có chính sách xoá theo yêu cầu khách.

## 7. Việc còn lại ở frontend khi nối backend thật

- Nạp danh sách `connections` và `conversations` từ backend lúc khởi động (hiện store đọc dữ liệu mẫu trong `src/data/channels.js`). Gợi ý endpoint: `GET /channels`, `GET /conversations?status=open&cursor=…`, `GET /conversations/:id/messages?before=…`.
- Đồng bộ template (`GET /channels/:channel/templates`) thay cho `TEMPLATES` tĩnh.
- Cập nhật hội thoại (giao người phụ trách, đóng/mở, liên kết contact) cần endpoint `PATCH /conversations/:id`.

## Nguồn

- WhatsApp — Send messages / customer service window: https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages
- WhatsApp — Create webhook endpoint (X-Hub-Signature-256): https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint
- Meta — Getting started with webhooks (verify request, retries 36h): https://developers.facebook.com/docs/graph-api/webhooks/getting-started
- Messenger — Policy (24h, HUMAN_AGENT 7 ngày): https://developers.facebook.com/documentation/business-messaging/messenger-platform/policy
- Messenger — Send API (tag ngừng trong 2026): https://developers.facebook.com/docs/messenger-platform/send-messages
- Zalo — khung tin tư vấn 48h / 7 ngày: https://quasa.io/vi/media/chon-goi-zalo-oa-the-nao-khi-api-chi-mo-tu-tang-truong
- Zalo — ZBS Template Message: https://www.infobip.com/docs/zalo/message-templates
- Zalo — ZBS khung giờ 06–22h: https://apidocs.nhanh.vn/v3/zalo/zbs
- Telegram — Bot API (setWebhook, secret_token): https://core.telegram.org/bots/api
- Telegram — Webhooks (TLS): https://core.telegram.org/bots/webhooks
- Telegram — bot không nhắn trước: https://support.sinch.com/hc/en-us/articles/54629170811027-Is-it-possible-to-use-a-Telegram-Bot-to-send-campaign-or-regular-updates-to-Telegram-users
- Slack — Installing with OAuth: https://docs.slack.dev/authentication/installing-with-oauth
- Slack — Verifying requests: https://docs.slack.dev/authentication/verifying-requests-from-slack
- SMS quảng cáo 07:00–22:00: https://amis.misa.vn/72850/phan-mem-sms-marketing/
- SMS Brandname CSKH/QC: https://www.brandsvietnam.com/congdong/topic/3-dieu-kien-can-kiem-tra-truoc-khi-trien-khai-sms-brandname-cho-chuoi-ban-l
