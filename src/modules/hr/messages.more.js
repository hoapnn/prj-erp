// Dictionaries of the HR report and list tools (Vietnamese and English).
import { addMessages } from '../../platform/i18n';

const vi = {
  hr: {
    nav: { reports: 'Báo cáo' },
    employees: { export: 'Danh sách nhân viên', status: { active: 'Đang làm', invited: 'Đã mời', suspended: 'Tạm dừng' } },
    reports: {
      eyebrow: 'Nhân sự', title: 'Báo cáo nhân sự', subtitle: 'Cơ cấu nhân sự, thâm niên, hợp đồng sắp hết hạn, nghỉ phép, chấm công và chi phí lương. Chỉ gồm những người bạn được xem.',
      kHeadcount: 'Nhân sự đang làm', kHires: 'Vào làm gần đây', kTenure: 'Thâm niên TB', kContracts: 'Hợp đồng sắp hết hạn', kAttendance: 'Tỷ lệ đi làm', kPunctual: 'Đúng giờ', kLeave: 'Ngày nghỉ năm nay', kCost: 'Chi phí lương', kContractMix: 'Loại hợp đồng',
      ofTotal: '{invited} đã mời · {suspended} tạm dừng', last90: 'trong 90 ngày', years: '{n} năm', avgTenure: 'trung bình', within: 'trong {days} ngày', thisMonth: 'tháng này', onTime: 'vào trước 09:00', hoursDay: '{n} giờ/ngày', leavePending: { one: '{count} đơn chờ duyệt', other: '{count} đơn chờ duyệt' }, costRun: 'kỳ {month} · {n} người',
      byDept: 'Nhân sự theo phòng ban', people: 'Số người', tenure: 'Thâm niên', tenureHint: 'Số người theo số năm làm việc', tenureBand: { lt1: 'Dưới 1 năm', y1: '1 đến dưới 3 năm', y3: '3 đến dưới 5 năm', y5: 'Từ 5 năm' },
      hiresByMonth: 'Vào làm theo tháng', byJoinDate: 'Theo ngày vào làm', leaveByMonth: 'Ngày nghỉ theo tháng', approvedDays: 'Đơn đã duyệt, tính theo ngày bắt đầu', nDays: { other: '{count} ngày' },
      contractsDue: 'Hợp đồng sắp hết hạn', contractsDueHint: 'Hợp đồng xác định thời hạn và thử việc, 60 ngày tới và đã quá hạn', noneDue: 'Không có hợp đồng nào sắp hết hạn.', endDate: 'Ngày hết hạn', daysLeft: 'Số ngày còn lại', expired: 'Quá hạn {n} ngày', inDays: 'Còn {n} ngày',
      leaveByType: 'Nghỉ phép theo loại', thisYear: 'Năm nay, đơn đã duyệt', requests: 'Số đơn', topAbsent: 'Nghỉ nhiều nhất',
      costTrend: 'Chi phí lương theo kỳ', costTrendHint: 'Lương gộp cộng bảo hiểm công ty đóng', costByDept: 'Chi phí theo phòng ban', perHead: 'Trung bình {value} mỗi người', month: 'Kỳ', gross: 'Lương gộp', net: 'Thực nhận', tax: 'Thuế TNCN', insEmp: 'Bảo hiểm người lao động', insEr: 'Bảo hiểm công ty', cost: 'Chi phí công ty',
    },
  },
};
const en = {
  hr: {
    nav: { reports: 'Reports' },
    employees: { export: 'Employees', status: { active: 'Active', invited: 'Invited', suspended: 'Suspended' } },
    reports: {
      eyebrow: 'People & HR', title: 'HR reports', subtitle: 'Headcount, tenure, contracts due, leave, attendance and labour cost. Only the people you are allowed to see.',
      kHeadcount: 'Active people', kHires: 'Recent hires', kTenure: 'Average tenure', kContracts: 'Contracts due', kAttendance: 'Attendance rate', kPunctual: 'On time', kLeave: 'Leave days this year', kCost: 'Payroll cost', kContractMix: 'Contract types',
      ofTotal: '{invited} invited · {suspended} suspended', last90: 'in the last 90 days', years: '{n} years', avgTenure: 'on average', within: 'within {days} days', thisMonth: 'this month', onTime: 'checked in by 09:00', hoursDay: '{n} h/day', leavePending: { one: '{count} request waiting', other: '{count} requests waiting' }, costRun: '{month} run · {n} people',
      byDept: 'Headcount by department', people: 'People', tenure: 'Tenure', tenureHint: 'People by years of service', tenureBand: { lt1: 'Under 1 year', y1: '1 to under 3 years', y3: '3 to under 5 years', y5: '5 years or more' },
      hiresByMonth: 'Hires by month', byJoinDate: 'By joining date', leaveByMonth: 'Leave days by month', approvedDays: 'Approved requests, by start date', nDays: { one: '{count} day', other: '{count} days' },
      contractsDue: 'Contracts due', contractsDueHint: 'Fixed-term and probation contracts, next 60 days and already past', noneDue: 'No contract is about to end.', endDate: 'End date', daysLeft: 'Days left', expired: '{n} days past', inDays: 'In {n} days',
      leaveByType: 'Leave by type', thisYear: 'This year, approved requests', requests: 'Requests', topAbsent: 'Most days off',
      costTrend: 'Payroll cost by run', costTrendHint: 'Gross pay plus employer insurance', costByDept: 'Cost by department', perHead: 'Average {value} per person', month: 'Month', gross: 'Gross pay', net: 'Net pay', tax: 'Personal income tax', insEmp: 'Employee insurance', insEr: 'Employer insurance', cost: 'Company cost',
    },
  },
};
addMessages({ vi, en });
export default { vi, en };
