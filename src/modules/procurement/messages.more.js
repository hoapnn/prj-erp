// Dictionaries of the Purchasing report and list tools (Vietnamese and English).
import { addMessages } from '../../platform/i18n';

const vi = {
  procurement: {
    nav: { reports: 'Báo cáo' },
    export: { orders: 'Đơn mua hàng', bills: 'Hóa đơn nhà cung cấp' },
    reports: {
      eyebrow: 'Mua hàng', title: 'Báo cáo mua hàng', subtitle: 'Chi mua, nhà cung cấp, đơn giao trễ, hiệu quả nhận hàng và công nợ phải trả. Quy đổi về tiền tệ của công ty.',
      kCommitted: 'Đã đặt hàng', kOpen: 'Đang chờ giao', kLate: 'Đơn giao trễ', kLead: 'Thời gian giao TB', kOnTime: 'Giao đúng hạn', kOwed: 'Phải trả nhà cung cấp',
      orders: { one: '{count} đơn', other: '{count} đơn' }, awaiting: '{n} đơn chờ duyệt', days: '{n} ngày', daysLate: 'Trễ {n} ngày', noLate: 'Không có đơn nào trễ', ofReceived: 'trên {n} đơn đã nhận', overdueOf: '{value} quá hạn',
      spendByMonth: 'Chi mua theo tháng', spendByMonthHint: 'Đơn đã gửi nhà cung cấp, theo ngày đặt', byVendor: 'Chi mua theo nhà cung cấp', vendorShare: 'Nhà cung cấp lớn nhất chiếm {share}% tổng chi',
      lateTitle: 'Đơn giao trễ', lateHint: 'Quá ngày giao dự kiến mà chưa nhận đủ', expected: 'Dự kiến', vendor: 'Nhà cung cấp', order: 'Đơn', value: 'Giá trị',
      ageing: 'Tuổi nợ phải trả', ageingHint: 'Hóa đơn nhà cung cấp chưa thanh toán, theo số ngày quá hạn', bucket: { current: 'Chưa đến hạn', d30: 'Quá hạn 1 đến 30 ngày', d60: 'Quá hạn 31 đến 60 ngày', d90: 'Quá hạn trên 60 ngày' }, bills: { one: '{count} hóa đơn', other: '{count} hóa đơn' },
      pipeline: 'Đề nghị mua', pipelineHint: 'Số đề nghị theo giai đoạn', stage: { pending: 'Chờ duyệt', approved: 'Đã duyệt, chưa lập đơn', ordered: 'Đã lập đơn', rejected: 'Từ chối' },
    },
  },
};
const en = {
  procurement: {
    nav: { reports: 'Reports' },
    export: { orders: 'Purchase orders', bills: 'Vendor bills' },
    reports: {
      eyebrow: 'Purchasing', title: 'Purchasing reports', subtitle: 'Spend, vendors, late orders, receiving performance and payables. Converted to the company currency.',
      kCommitted: 'Ordered', kOpen: 'Waiting for delivery', kLate: 'Late orders', kLead: 'Average lead time', kOnTime: 'Delivered on time', kOwed: 'Owed to vendors',
      orders: { one: '{count} order', other: '{count} orders' }, awaiting: '{n} awaiting approval', days: '{n} days', daysLate: '{n} days late', noLate: 'Nothing is late', ofReceived: 'of {n} received orders', overdueOf: '{value} overdue',
      spendByMonth: 'Spend by month', spendByMonthHint: 'Orders sent to the vendor, by order date', byVendor: 'Spend by vendor', vendorShare: 'The largest vendor takes {share}% of spend',
      lateTitle: 'Late orders', lateHint: 'Past the expected date and not fully received', expected: 'Expected', vendor: 'Vendor', order: 'Order', value: 'Value',
      ageing: 'Payables ageing', ageingHint: 'Unpaid vendor bills by days past due', bucket: { current: 'Not due yet', d30: '1 to 30 days overdue', d60: '31 to 60 days overdue', d90: 'Over 60 days overdue' }, bills: { one: '{count} bill', other: '{count} bills' },
      pipeline: 'Purchase requests', pipelineHint: 'Requests by stage', stage: { pending: 'Waiting for approval', approved: 'Approved, not ordered', ordered: 'Ordered', rejected: 'Rejected' },
    },
  },
};
addMessages({ vi, en });
export default { vi, en };
