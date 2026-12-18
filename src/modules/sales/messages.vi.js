// Bản dịch tiếng Việt của phân hệ Bán hàng
export default {
  sales: {
    name: 'Bán hàng',
    nav: { dashboard: 'Tổng quan', orders: 'Đơn bán', deliveries: 'Giao hàng', products: 'Bảng giá', customers: 'Khách hàng' },
    status: { draft: 'Nháp', confirmed: 'Đã xác nhận', delivering: 'Đang giao', delivered: 'Đã giao', cancelled: 'Đã huỷ', shipped: 'Đã xuất' },
    search: 'Tìm đơn bán, khách hàng…',
    newOrder: 'Đơn mới',
    dashboard: {
      eyebrow: 'Bán hàng',
      title: 'Tổng quan bán hàng',
      subtitle: '{open} đơn đang mở trị giá {value}. {late} đơn giao trễ.',
      kOrders: 'Đơn tháng này', kValue: 'Doanh số tháng này', kToShip: 'Cần giao', kLate: 'Giao trễ',
      action: 'Cần xử lý', actionEmpty: 'Không có gì chờ. Đơn cần xác nhận hoặc giao sẽ hiện ở đây.',
      toConfirm: 'Xác nhận', toShip: 'Giao', late: 'trễ từ {date}', due: 'hạn {date}',
      top: 'Khách hàng lớn quý này', handoffs: 'Đã thắng ở CRM, chưa có đơn', create: 'Tạo đơn',
    },
    orders: {
      eyebrow: 'Bán hàng', title: 'Đơn bán', subtitle: '{count} đơn',
      all: 'Tất cả', empty: 'Không có đơn phù hợp', emptyText: 'Thử bộ lọc khác hoặc tạo đơn mới.',
      col: { number: 'Đơn', customer: 'Khách hàng', date: 'Ngày', delivery: 'Giao hàng', status: 'Trạng thái', total: 'Tổng', owner: 'Phụ trách' },
    },
    order: {
      new: 'Đơn bán mới', edit: 'Đơn {number}', customer: 'Khách hàng', contact: 'Người liên hệ', currency: 'Tiền tệ', orderDate: 'Ngày đặt', deliveryDate: 'Ngày giao',
      address: 'Giao đến', notes: 'Ghi chú', saveDraft: 'Lưu nháp', confirm: 'Xác nhận đơn', save: 'Lưu', fromQuote: 'Từ báo giá {number} được chấp nhận trong CRM.', fromDeal: 'Từ deal {name} đã thắng trong CRM.',
      delivered: 'Đã giao', ship: 'Giao phần còn lại', markDelivered: 'Đánh dấu đã giao', cancel: 'Huỷ đơn', delete: 'Xoá', print: 'In', deliveries: 'Phiếu giao hàng', noDeliveries: 'Chưa giao gì.',
      created: 'Đã tạo {number} cho {company}', saved: 'Đã lưu {number}', inCrm: 'Mở deal trong CRM', pickCustomer: 'Chọn khách hàng trong danh bạ đối tác',
    },
    deliveries: { eyebrow: 'Bán hàng', title: 'Giao hàng', subtitle: '{shipped} đang giao · {delivered} đã giao', empty: 'Chưa có phiếu giao hàng', col: { number: 'Phiếu giao', order: 'Đơn', customer: 'Khách hàng', date: 'Ngày xuất', items: 'Mặt hàng', status: 'Trạng thái' } },
    products: { eyebrow: 'Bán hàng', title: 'Bảng giá', subtitle: 'Danh mục sản phẩm chung mọi ứng dụng dùng.', add: 'Thêm sản phẩm', name: 'Tên', unit: 'Đơn vị', price: 'Giá', vat: 'VAT', active: 'Đang bán', readOnly: 'Vai trò của bạn xem được giá nhưng không được sửa.' },
    customers: { eyebrow: 'Bán hàng', title: 'Khách hàng', subtitle: 'Khách hàng trong danh bạ đối tác và những gì họ đã đặt.', orders: 'Đơn', value: 'Giá trị đặt', last: 'Đơn gần nhất', openCrm: 'Mở trong CRM' },
    deal: { create: 'Tạo đơn bán', existing: 'Đơn bán {number} · {status}', hint: 'Chuyển báo giá đã chấp nhận (hoặc deal) thành đơn trong Bán hàng.' },
    partnerTab: 'Đơn bán',
    partnerEmpty: 'Chưa có đơn.',
  },
};
