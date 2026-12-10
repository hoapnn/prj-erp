// Dictionaries of the notification center page (Vietnamese and English).
import { addMessages } from '../platform/i18n';

const vi = {
  shell: {
    page: { notifications: 'Thông báo' },
    notif: {
      subtitle: 'Toàn bộ thông báo của bạn: lọc chưa đọc, mở trang liên quan, chọn loại nào cần báo.', tab: { inbox: 'Hộp thông báo', settings: 'Tuỳ chọn' }, unread: 'Chưa đọc', all: 'Tất cả', allModules: 'Mọi module', seeAll: 'Xem tất cả',
      empty: 'Không có thông báo nào ở đây.', open: 'Mở', markRead: 'Đánh dấu đã đọc', settingsHint: 'Mỗi loại sự kiện chọn kênh nhận. Trong ứng dụng: tắt thì loại này không hiện ở chuông và hộp thông báo. Email: lưu lựa chọn; việc gửi thật bắt đầu khi tổ chức nối dịch vụ email.',
      kind: 'Loại sự kiện', channelApp: 'Trong ứng dụng', channelEmail: 'Email',
      kinds: { deal: 'Cơ hội bán hàng', won: 'Thắng cơ hội', lead: 'Khách tiềm năng', task: 'Công việc', message: 'Tin nhắn', approval: 'Phê duyệt', billing: 'Gói và thanh toán', renewal: 'Gia hạn', subscription: 'Thuê bao', maintenance: 'Bảo trì', other: 'Khác' },
    },
  },
};
const en = {
  shell: {
    page: { notifications: 'Notifications' },
    notif: {
      subtitle: 'Everything sent to you: filter what is unread, open the page it points to, choose which kinds to be told about.', tab: { inbox: 'Inbox', settings: 'Preferences' }, unread: 'Unread', all: 'All', allModules: 'All modules', seeAll: 'See all',
      empty: 'Nothing here.', open: 'Open', markRead: 'Mark read', settingsHint: 'Pick the channel for each kind of event. In-app: switched off, this kind no longer shows in the bell or the inbox. Email: the choice is saved; real sending starts when the organization connects an email service.',
      kind: 'Kind of event', channelApp: 'In-app', channelEmail: 'Email',
      kinds: { deal: 'Deals', won: 'Deals won', lead: 'Leads', task: 'Tasks', message: 'Messages', approval: 'Approvals', billing: 'Plan and billing', renewal: 'Renewals', subscription: 'Subscriptions', maintenance: 'Maintenance', other: 'Other' },
    },
  },
};
addMessages({ vi, en });
