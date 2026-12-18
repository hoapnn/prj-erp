// Dictionaries of the event viewer (Vietnamese and English).
import { addMessages } from '../i18n';

const vi = {
  events: {
    nav: 'Nhật ký sự kiện', navPlatform: 'Nhật ký toàn hệ thống', title: 'Nhật ký sự kiện', platformTitle: 'Nhật ký sự kiện toàn nền tảng',
    subtitle: 'Mọi yêu cầu, đăng nhập, thay đổi dữ liệu, lượt xem/xuất và lỗi của tổ chức, ghi trên máy chủ. Giữ 12 tháng.',
    platformSubtitle: 'Sự kiện của mọi tổ chức. Chỉ nhân viên nền tảng xem được. Giữ 12 tháng.',
    last24: '24 giờ qua', alerts: 'Cảnh báo', noAlerts: 'Không có cảnh báo bất thường', refresh: 'Làm mới', export: 'Xuất CSV', exported: 'Đã xuất nhật ký',
    search: 'Tìm hành động, đối tượng, nội dung…', allCategories: 'Mọi nhóm', allLevels: 'Mọi mức', tenant: 'Mã tổ chức', from: 'Từ ngày', to: 'Đến ngày', requestId: 'Mã yêu cầu',
    cat: { data: 'Dữ liệu', access: 'Truy cập', view: 'Xem/xuất', error: 'Lỗi', system: 'Hệ thống', ui: 'Giao diện' },
    level: { debug: 'Chi tiết', info: 'Thông tin', warn: 'Cảnh báo', error: 'Lỗi' },
    alert: { failed_logins: 'Đăng nhập sai nhiều lần', bulk_delete: 'Xoá hàng loạt', server_errors: 'Lỗi máy chủ tăng đột biến' },
    alertText: '{n} lần: {subject}', empty: 'Chưa có sự kiện khớp bộ lọc', more: 'Xem thêm', details: 'Chi tiết', before: 'Trước', after: 'Sau', ms: '{n} ms',
    when: 'Thời gian', who: 'Người dùng', what: 'Hành động', target: 'Đối tượng', status: 'Mã', system: 'hệ thống', changes: 'Thay đổi dữ liệu', body: 'Nội dung gửi lên (đã che)',
    needsServer: 'Nhật ký sự kiện cần tổ chức đã nối máy chủ ERP.',
  },
};
const en = {
  events: {
    nav: 'Event log', navPlatform: 'Platform event log', title: 'Event log', platformTitle: 'Platform event log',
    subtitle: 'Every request, sign-in, data change, view/export and error of the organization, recorded on the server. Kept 12 months.',
    platformSubtitle: 'Events of every organization. Visible to platform staff only. Kept 12 months.',
    last24: 'Last 24 hours', alerts: 'Alerts', noAlerts: 'No unusual activity', refresh: 'Refresh', export: 'Export CSV', exported: 'Event log exported',
    search: 'Search action, target, content…', allCategories: 'All categories', allLevels: 'All levels', tenant: 'Organization code', from: 'From', to: 'To', requestId: 'Request id',
    cat: { data: 'Data', access: 'Access', view: 'View/export', error: 'Errors', system: 'System', ui: 'Interface' },
    level: { debug: 'Debug', info: 'Info', warn: 'Warning', error: 'Error' },
    alert: { failed_logins: 'Repeated failed sign-ins', bulk_delete: 'Bulk deletion', server_errors: 'Spike of server errors' },
    alertText: '{n} times: {subject}', empty: 'No events match the filters', more: 'Load more', details: 'Details', before: 'Before', after: 'After', ms: '{n} ms',
    when: 'Time', who: 'User', what: 'Action', target: 'Target', status: 'Code', system: 'system', changes: 'Data changes', body: 'Request body (masked)',
    needsServer: 'The event log needs an organization connected to the ERP server.',
  },
};
const zh = {
  events: {
    nav: '事件日志', navPlatform: '平台事件日志', title: '事件日志', platformTitle: '平台事件日志',
    subtitle: '组织内的所有请求、登录、数据变更、查看/导出和错误，记录在服务器上，保留 12 个月。',
    platformSubtitle: '所有组织的事件，仅平台员工可见，保留 12 个月。',
    last24: '最近 24 小时', alerts: '告警', noAlerts: '没有异常活动', refresh: '刷新', export: '导出 CSV', exported: '已导出事件日志',
    search: '搜索操作、对象、内容…', allCategories: '全部类别', allLevels: '全部级别', tenant: '组织代码', from: '开始', to: '结束', requestId: '请求 ID',
    cat: { data: '数据', access: '访问', view: '查看/导出', error: '错误', system: '系统', ui: '界面' },
    level: { debug: '调试', info: '信息', warn: '警告', error: '错误' },
    alert: { failed_logins: '多次登录失败', bulk_delete: '批量删除', server_errors: '服务器错误激增' },
    alertText: '{n} 次：{subject}', empty: '没有符合筛选条件的事件', more: '加载更多', details: '详情', before: '之前', after: '之后', ms: '{n} 毫秒',
    when: '时间', who: '用户', what: '操作', target: '对象', status: '状态码', system: '系统', changes: '数据变更', body: '提交内容（已脱敏）',
    needsServer: '事件日志需要已连接 ERP 服务器的组织。',
  },
};
addMessages({ vi, en, zh });
export default { vi, en, zh };
