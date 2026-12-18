// Dictionaries of the portal revenue report and exports (Vietnamese and English).
import { addMessages } from '../../platform/i18n';

const vi = {
  portal: {
    nav: { reports: 'Báo cáo doanh thu' },
    export: { tenants: 'Tổ chức khách hàng', invoices: 'Hóa đơn' },
    reports: {
      title: 'Báo cáo doanh thu', subtitle: 'Doanh thu định kỳ theo gói và khách hàng, xuất hóa đơn và thu tiền theo tháng, tuổi nợ, mức dùng ghế và những khách hàng cần liên hệ.',
      kMrr: 'MRR', kArr: 'ARR', kArpa: 'Bình quân mỗi khách', kCollect: 'Tỷ lệ thu tiền 90 ngày', kSeats: 'Ghế đang dùng', kOutstanding: 'Phải thu',
      payingN: '{n} khách đang trả tiền', billedOf: '{collected} / {billed}', overdueOf: '{value} quá hạn',
      byPlan: 'MRR theo gói', topCustomers: 'Khách hàng lớn nhất', topShare: 'Khách lớn nhất chiếm {share}% MRR',
      flow: 'Xuất hóa đơn và thu tiền theo tháng', flowHint: '12 tháng, hóa đơn đã hủy không tính', billed: 'Xuất hóa đơn', collected: 'Đã thu',
      ageing: 'Tuổi nợ phải thu', bucket: { current: 'Chưa đến hạn', d30: 'Quá hạn 1 đến 30 ngày', d60: 'Quá hạn 31 đến 60 ngày', d90: 'Quá hạn trên 60 ngày' }, invoices: { one: '{count} hóa đơn', other: '{count} hóa đơn' },
      trials: 'Dùng thử sắp hết', noTrials: 'Không có tổ chức nào đang dùng thử.', trialDays: 'Còn {n} ngày', trialOver: 'Hết hạn {n} ngày',
      atRisk: 'Cần liên hệ', atRiskHint: 'Đang tạm dừng, chậm thanh toán hoặc có hóa đơn quá hạn', noRisk: 'Không có khách hàng nào cần liên hệ.', owes: 'Còn nợ {value}',
      seatUse: 'Mức dùng ghế theo tổ chức', seatOf: '{used} / {seats}', organization: 'Tổ chức', issued: 'Ngày xuất', due: 'Hạn thanh toán', domain: 'Tên miền', plan: 'Gói', mrr: 'MRR', seats: 'Ghế', owed: 'Còn nợ',
    },
  },
};
const en = {
  portal: {
    nav: { reports: 'Revenue reports' },
    export: { tenants: 'Customer organizations', invoices: 'Invoices' },
    reports: {
      title: 'Revenue reports', subtitle: 'Recurring revenue by plan and customer, billing and collection by month, ageing, seat use and the customers that need a call.',
      kMrr: 'MRR', kArr: 'ARR', kArpa: 'Average per customer', kCollect: 'Collection rate, 90 days', kSeats: 'Seats in use', kOutstanding: 'Outstanding',
      payingN: '{n} paying customers', billedOf: '{collected} of {billed}', overdueOf: '{value} overdue',
      byPlan: 'MRR by plan', topCustomers: 'Largest customers', topShare: 'The largest customer is {share}% of MRR',
      flow: 'Billed and collected by month', flowHint: '12 months, void invoices left out', billed: 'Billed', collected: 'Collected',
      ageing: 'Receivables ageing', bucket: { current: 'Not due yet', d30: '1 to 30 days overdue', d60: '31 to 60 days overdue', d90: 'Over 60 days overdue' }, invoices: { one: '{count} invoice', other: '{count} invoices' },
      trials: 'Trials ending', noTrials: 'No organization is on a trial.', trialDays: '{n} days left', trialOver: 'Ended {n} days ago',
      atRisk: 'Needs a call', atRiskHint: 'Suspended, past due or with an overdue invoice', noRisk: 'No customer needs a call.', owes: 'Owes {value}',
      seatUse: 'Seat use by organization', seatOf: '{used} / {seats}', organization: 'Organization', issued: 'Issued', due: 'Due', domain: 'Domain', plan: 'Plan', mrr: 'MRR', seats: 'Seats', owed: 'Owed',
    },
  },
};
addMessages({ vi, en });
export default { vi, en };
