// Dictionaries of the service tickets screen (Vietnamese and English).
import { addMessages } from '../i18n';

const vi = {
  tickets: {
    title: 'Phiếu hỗ trợ', subtitle: 'Yêu cầu hỗ trợ của khách, có hạn xử lý (SLA) theo mức ưu tiên, giao người và theo dõi đến khi đóng.',
    new: 'Mở phiếu', empty: 'Chưa có phiếu hỗ trợ', customer: 'Khách hàng', titleLabel: 'Tiêu đề', description: 'Mô tả', priority: 'Ưu tiên', assignee: 'Người xử lý', unassigned: 'Chưa giao',
    priorities: { urgent: 'Khẩn cấp (4 giờ)', high: 'Cao (8 giờ)', normal: 'Thường (24 giờ)', low: 'Thấp (72 giờ)' },
    status: { open: 'Mới', in_progress: 'Đang xử lý', resolved: 'Đã xử lý', closed: 'Đã đóng' },
    filter: { open: 'Đang mở', resolved: 'Đã xử lý', closed: 'Đã đóng', all: 'Tất cả' },
    sla: { ok: 'Trong hạn', at_risk: 'Sắp quá hạn', breached: 'Quá hạn', met: 'Đạt SLA', missed: 'Trễ SLA' }, due: 'Hạn', opened: 'Mở lúc',
    start: 'Bắt đầu xử lý', resolve: 'Đã xử lý', reopen: 'Mở lại', close: 'Đóng phiếu', resolution: 'Cách đã xử lý', comments: 'Trao đổi', noComments: 'Chưa có trao đổi', internal: 'Ghi chú nội bộ (khách không thấy)',
    send: 'Gửi', placeholder: 'Viết phản hồi…', created: 'Đã mở phiếu', started: 'Đang xử lý', resolved: 'Đã ghi nhận xử lý', reopened: 'Đã mở lại', closed: 'Đã đóng phiếu', assigned: 'Đã giao việc', sent: 'Đã gửi',
    firstResponse: 'Phản hồi đầu', none: 'chưa có',
  },
};
const en = {
  tickets: {
    title: 'Service tickets', subtitle: 'Customer support requests with a due time (SLA) by priority, an owner, tracked until closed.',
    new: 'New ticket', empty: 'No tickets yet', customer: 'Customer', titleLabel: 'Title', description: 'Description', priority: 'Priority', assignee: 'Assigned to', unassigned: 'Unassigned',
    priorities: { urgent: 'Urgent (4 h)', high: 'High (8 h)', normal: 'Normal (24 h)', low: 'Low (72 h)' },
    status: { open: 'New', in_progress: 'In progress', resolved: 'Resolved', closed: 'Closed' },
    filter: { open: 'Open', resolved: 'Resolved', closed: 'Closed', all: 'All' },
    sla: { ok: 'On track', at_risk: 'At risk', breached: 'Overdue', met: 'SLA met', missed: 'SLA missed' }, due: 'Due', opened: 'Opened',
    start: 'Start work', resolve: 'Resolved', reopen: 'Reopen', close: 'Close ticket', resolution: 'How it was fixed', comments: 'Conversation', noComments: 'Nothing yet', internal: 'Internal note (customer does not see it)',
    send: 'Send', placeholder: 'Write a reply…', created: 'Ticket opened', started: 'In progress', resolved: 'Marked resolved', reopened: 'Reopened', closed: 'Ticket closed', assigned: 'Assigned', sent: 'Sent',
    firstResponse: 'First reply', none: 'none yet',
  },
};
addMessages({ vi, en });
