// Dictionaries of the Home "business pulse" card (Vietnamese and English).
import { addMessages } from '../platform/i18n';

const vi = {
  home: {
    glance: {
      title: 'Nhịp kinh doanh', subtitle: 'Những con số chính của các phân hệ bạn đang dùng',
      salesOpen: 'Đơn bán đang mở', financeAr: 'Phải thu khách hàng', financeAp: 'Phải trả nhà cung cấp', inventoryValue: 'Giá trị tồn kho', inventoryReorder: 'Hàng cần bổ sung', procurementLate: 'Đơn mua giao trễ', procurementOwed: 'Còn nợ nhà cung cấp', projectsActive: 'Dự án đang chạy', projectsOverdue: 'Việc quá hạn', docsExpiring: 'Tài liệu sắp hết hạn',
      late: { one: '{count} đơn trễ hạn giao', other: '{count} đơn trễ hạn giao' }, overdueOf: '{value} quá hạn', slow: { one: '{count} mặt hàng chậm luân chuyển', other: '{count} mặt hàng chậm luân chuyển' }, awaiting: { one: '{count} đơn chờ duyệt', other: '{count} đơn chờ duyệt' }, behind: { one: '{count} dự án chậm tiến độ', other: '{count} dự án chậm tiến độ' }, reviews: { one: '{count} tài liệu chờ duyệt', other: '{count} tài liệu chờ duyệt' },
    },
  },
};
const en = {
  home: {
    glance: {
      title: 'Business pulse', subtitle: 'The headline numbers of the apps you use',
      salesOpen: 'Open sales orders', financeAr: 'Owed by customers', financeAp: 'Owed to vendors', inventoryValue: 'Stock value', inventoryReorder: 'Items to reorder', procurementLate: 'Late purchase orders', procurementOwed: 'Owed to vendors', projectsActive: 'Active projects', projectsOverdue: 'Overdue tasks', docsExpiring: 'Documents expiring',
      late: { one: '{count} order past its delivery date', other: '{count} orders past their delivery date' }, overdueOf: '{value} overdue', slow: { one: '{count} slow item', other: '{count} slow items' }, awaiting: { one: '{count} order awaiting approval', other: '{count} orders awaiting approval' }, behind: { one: '{count} project behind schedule', other: '{count} projects behind schedule' }, reviews: { one: '{count} document in review', other: '{count} documents in review' },
    },
  },
};
addMessages({ vi, en });
