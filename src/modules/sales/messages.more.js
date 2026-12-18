// Dictionaries of the Sales reports, customer panel, delivery notes and list tools (Vietnamese and English).
import { addMessages } from '../../platform/i18n';

const vi = {
  sales: {
    nav: { reports: 'Báo cáo' },
    orders: { allOwners: 'Mọi người bán' },
    order: { duplicate: 'Nhân bản', duplicated: 'Đã tạo {number} từ {from}' },
    reports: {
      eyebrow: 'Bán hàng', title: 'Báo cáo bán hàng', subtitle: 'Tính từ đơn đã xác nhận, đang giao và đã giao ({currency}, chưa gồm VAT). Đơn nháp là pipeline, đơn huỷ tính riêng.',
      skipped: { other: '{count} đơn bằng tiền tệ khác {currency} không nằm trong báo cáo này.' },
      kBooked: 'Doanh số đã chốt', kOrders: 'Số đơn đã chốt', kPipeline: 'Pipeline (đơn nháp)', kFill: 'Tỷ lệ đã giao',
      kOnTime: 'Giao đúng hạn', kLead: 'Thời gian hoàn tất', kOverdue: 'Đơn trễ hạn', kCancel: 'Tỷ lệ huỷ',
      net: 'chưa VAT', avg: 'TB {value}/đơn', drafts: { other: '{count} đơn nháp' }, ofQty: 'trên số lượng đã đặt', ofDelivered: 'trên đơn đã giao xong', days: '{n} ngày',
      orderToDone: 'từ ngày đặt đến giao xong', ofOpen: { other: 'trên {count} đơn đang mở' }, cancelled: { other: '{count} đơn huỷ' },
      byMonth: 'Doanh số theo tháng', byMonthHint: 'Theo ngày đặt hàng, {currency} chưa VAT',
      byCustomer: 'Theo khách hàng', byProduct: 'Theo mặt hàng', byProductHint: 'Giá trị và số lượng', byOwner: 'Theo người bán', byOwnerHint: 'Giá trị và số đơn',
      orders: 'Số đơn', item: 'Mặt hàng', qty: 'Số lượng',
    },
    deliveries: { search: 'Tìm phiếu giao, đơn, khách hàng…', print: 'In phiếu giao', note: 'Phiếu giao hàng', deliveredBy: 'Người giao', receivedBy: 'Người nhận', preparedBy: 'Người lập', unit: 'ĐVT', qty: 'Số lượng', to: 'Giao đến', all: 'Tất cả' },
    customers: {
      search: 'Tìm khách hàng…', since: 'Khách từ', openOrders: 'Đơn đang mở', recent: 'Đơn gần đây', noOrders: 'Chưa có đơn nào.', newOrder: 'Tạo đơn cho khách này',
      avg: 'Giá trị TB/đơn', code: 'Mã', tax: 'MST', segment: { all: 'Tất cả', active: 'Có đơn', idle: 'Chưa có đơn' },
    },
    products: { search: 'Tìm mặt hàng…' },
  },
};
const en = {
  sales: {
    nav: { reports: 'Reports' },
    orders: { allOwners: 'All sellers' },
    order: { duplicate: 'Duplicate', duplicated: '{number} created from {from}' },
    reports: {
      eyebrow: 'Sales', title: 'Sales reports', subtitle: 'From confirmed, delivering and delivered orders ({currency}, before VAT). Drafts are pipeline, cancelled orders are counted apart.',
      skipped: { one: '{count} order in a currency other than {currency} is not in this report.', other: '{count} orders in a currency other than {currency} are not in this report.' },
      kBooked: 'Booked revenue', kOrders: 'Orders booked', kPipeline: 'Pipeline (drafts)', kFill: 'Delivered share',
      kOnTime: 'Delivered on time', kLead: 'Time to complete', kOverdue: 'Late orders', kCancel: 'Cancel rate',
      net: 'before VAT', avg: 'avg {value}/order', drafts: { one: '{count} draft', other: '{count} drafts' }, ofQty: 'of the quantity ordered', ofDelivered: 'of fully delivered orders', days: '{n} days',
      orderToDone: 'order date to fully delivered', ofOpen: { one: 'of {count} open order', other: 'of {count} open orders' }, cancelled: { one: '{count} cancelled', other: '{count} cancelled' },
      byMonth: 'Revenue by month', byMonthHint: 'By order date, {currency} before VAT',
      byCustomer: 'By customer', byProduct: 'By item', byProductHint: 'Value and quantity', byOwner: 'By seller', byOwnerHint: 'Value and number of orders',
      orders: 'Orders', item: 'Item', qty: 'Quantity',
    },
    deliveries: { search: 'Search delivery, order, customer…', print: 'Print delivery note', note: 'Delivery note', deliveredBy: 'Delivered by', receivedBy: 'Received by', preparedBy: 'Prepared by', unit: 'Unit', qty: 'Quantity', to: 'Deliver to', all: 'All' },
    customers: {
      search: 'Search customers…', since: 'Customer since', openOrders: 'Open orders', recent: 'Recent orders', noOrders: 'No orders yet.', newOrder: 'New order for this customer',
      avg: 'Avg order value', code: 'Code', tax: 'Tax ID', segment: { all: 'All', active: 'With orders', idle: 'No orders yet' },
    },
    products: { search: 'Search items…' },
  },
};
addMessages({ vi, en });
export default { vi, en };
