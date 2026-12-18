// Dictionaries of the Projects report and list tools (Vietnamese and English).
import { addMessages } from '../../platform/i18n';

const vi = {
  projects: {
    nav: { reports: 'Báo cáo' },
    export: { projects: 'Danh sách dự án', tasks: 'Công việc' },
    reports: {
      eyebrow: 'Dự án', title: 'Báo cáo dự án', subtitle: 'Sức khỏe danh mục dự án, tiến độ so với lịch, công suất đội ngũ, độ chính xác ước lượng và cột mốc.',
      kActive: 'Dự án đang chạy', kBehind: 'Chậm tiến độ', kOverdue: 'Việc quá hạn', kHours: 'Giờ công 4 tuần', kUtil: 'Công suất TB', kBudget: 'Ngân sách đã dùng', kMargin: 'Biên lợi nhuận',
      ofTotal: 'trên {n} dự án', behindHint: 'Tiến độ thấp hơn lịch hơn 15%', utilHint: 'Trên 40 giờ mỗi tuần', usedOf: '{cost} / {budget}', marginHint: 'Dự án đã có doanh thu',
      health: 'Sức khỏe dự án', healthHint: 'Theo ngân sách, hạn chót và việc quá hạn',
      schedule: 'Tiến độ so với lịch', scheduleHint: 'Phần việc đã xong so với phần thời gian đã trôi qua', progress: 'Hoàn thành', plan: 'Theo lịch', ahead: 'Vượt {n}%', behindBy: 'Chậm {n}%', onPlan: 'Đúng lịch',
      utilization: 'Công suất theo người', utilizationHint: '4 tuần gần nhất, giờ đã ghi chia cho 40 giờ mỗi tuần', hoursN: '{n} giờ',
      hoursByProject: 'Giờ công theo dự án', hoursByMonth: 'Giờ công theo tháng',
      estimate: 'Độ chính xác ước lượng', estimateHint: 'Việc đã xong có ước lượng, so với giờ thực tế', estimateText: '{actual} giờ thực tế trên {estimated} giờ ước lượng ({n} việc)', over: 'Vượt ước lượng', under: 'Dưới ước lượng', noEstimate: 'Chưa có việc nào đã xong vừa có ước lượng vừa có giờ công.',
      throughput: 'Việc hoàn thành theo tuần', throughputHint: '8 tuần gần nhất', overdueBy: 'Việc quá hạn theo người',
      milestones: 'Cột mốc', milestonesHint: 'Đã trễ và 30 ngày tới', noMilestones: 'Không có cột mốc nào sắp tới hạn hay đã trễ.', lateBy: 'Trễ {n} ngày', inDays: 'Còn {n} ngày',
      key: 'Mã', task: 'Công việc', due: 'Hạn', estimateH: 'Ước lượng (giờ)', client: 'Khách hàng', start: 'Bắt đầu', end: 'Kết thúc', project: 'Dự án', cost: 'Chi phí', budget: 'Ngân sách', revenue: 'Doanh thu', hours: 'Giờ công', person: 'Người', rate: 'Công suất (%)',
    },
  },
};
const en = {
  projects: {
    nav: { reports: 'Reports' },
    export: { projects: 'Projects', tasks: 'Tasks' },
    reports: {
      eyebrow: 'Projects', title: 'Project reports', subtitle: 'Portfolio health, progress against the calendar, team utilisation, estimate accuracy and milestones.',
      kActive: 'Active projects', kBehind: 'Behind schedule', kOverdue: 'Overdue tasks', kHours: 'Hours, 4 weeks', kUtil: 'Average utilisation', kBudget: 'Budget used', kMargin: 'Margin',
      ofTotal: 'of {n} projects', behindHint: 'Progress 15% or more behind the calendar', utilHint: 'Against 40 hours a week', usedOf: '{cost} of {budget}', marginHint: 'Projects with revenue',
      health: 'Project health', healthHint: 'By budget, deadline and overdue tasks',
      schedule: 'Progress against the calendar', scheduleHint: 'Share of work done against share of time gone', progress: 'Done', plan: 'Planned', ahead: '{n}% ahead', behindBy: '{n}% behind', onPlan: 'On plan',
      utilization: 'Utilisation by person', utilizationHint: 'Last 4 weeks, hours booked over 40 hours a week', hoursN: '{n} h',
      hoursByProject: 'Hours by project', hoursByMonth: 'Hours by month',
      estimate: 'Estimate accuracy', estimateHint: 'Finished tasks with an estimate, against hours booked', estimateText: '{actual} h booked on {estimated} h estimated ({n} tasks)', over: 'Over estimate', under: 'Under estimate', noEstimate: 'No finished task has both an estimate and booked hours yet.',
      throughput: 'Tasks finished per week', throughputHint: 'Last 8 weeks', overdueBy: 'Overdue tasks by person',
      milestones: 'Milestones', milestonesHint: 'Late and due in the next 30 days', noMilestones: 'No milestone is late or about to be due.', lateBy: '{n} days late', inDays: 'In {n} days',
      key: 'Key', task: 'Task', due: 'Due', estimateH: 'Estimate (h)', client: 'Client', start: 'Start', end: 'End', project: 'Project', cost: 'Cost', budget: 'Budget', revenue: 'Revenue', hours: 'Hours', person: 'Person', rate: 'Utilisation (%)',
    },
  },
};
addMessages({ vi, en });
export default { vi, en };
