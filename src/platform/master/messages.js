// Dictionaries of the server-backed master-data screens (Vietnamese and English), registered once when a screen loads.
import { addMessages } from '../i18n';

const vi = {
  master: {
    eyebrow: 'Danh mục', needsServer: 'Chưa kết nối máy chủ', needsServerText: 'Tổ chức này đang lưu dữ liệu trong trình duyệt. Màn hình này chỉ dùng khi tổ chức được nối với máy chủ ERP.',
    retry: 'Thử lại', cancel: 'Huỷ', save: 'Lưu', saved: 'Đã lưu', add: 'Thêm', edit: 'Sửa', stop: 'Ngừng', resume: 'Dùng lại', remove: 'Bỏ dòng', none: 'Chưa có',
    all: 'Tất cả', active: 'Đang dùng', stopped: 'Đã ngừng', yes: 'Có', no: 'Không', code: 'Mã', name: 'Tên', phone: 'Điện thoại', currency: 'Tiền tệ', currencyHint: 'Mã 3 chữ cái, ví dụ VND, USD',
    partners: {
      title: 'Hồ sơ đối tác', subtitle: '{count} đối tác', search: 'Tìm theo tên, mã, mã số thuế…', empty: 'Không có đối tác phù hợp', new: 'Đối tác mới', edit: 'Sửa đối tác',
      role: { customer: 'Khách hàng', supplier: 'Nhà cung cấp' }, kindLabel: 'Loại', kind: { company: 'Công ty', person: 'Cá nhân' },
      taxCode: 'MST', taxHint: '10 số (chi nhánh thêm -NNN) hoặc 12 số căn cước', term: 'Hạn thanh toán (ngày)', credit: 'Hạn mức nợ', needRole: 'Chọn ít nhất một vai trò',
      stop: 'Ngừng giao dịch', stopReason: 'Lý do ngừng', stoppedReason: 'Lý do ngừng giao dịch',
      contacts: 'Người liên hệ', addresses: 'Địa chỉ', banks: 'Tài khoản ngân hàng', primary: 'Chính', default: 'Mặc định', titleField: 'Chức vụ',
      addr: { billing: 'Xuất hoá đơn', shipping: 'Giao hàng', office: 'Văn phòng' }, line: 'Số nhà, đường', ward: 'Phường/xã', district: 'Quận/huyện', province: 'Tỉnh/thành',
      bank: 'Ngân hàng', accountNo: 'Số tài khoản', accountName: 'Chủ tài khoản', branch: 'Chi nhánh', sub: { contact: 'Người liên hệ', address: 'Địa chỉ', bank: 'Tài khoản ngân hàng' },
    },
    products: {
      title: 'Hàng hoá và giá', subtitle: 'Danh mục hàng, nhóm hàng, quy đổi đơn vị và bảng giá theo bậc số lượng', search: 'Tìm theo tên, mã, mã vạch…', empty: 'Không có hàng phù hợp',
      tab: { products: 'Hàng hoá', categories: 'Nhóm hàng', lists: 'Bảng giá' }, new: 'Hàng mới', edit: 'Sửa hàng', kindLabel: 'Loại', kind: { goods: 'Hàng hoá', service: 'Dịch vụ' },
      category: 'Nhóm hàng', unit: 'Đơn vị', price: 'Giá niêm yết', exempt: 'Không chịu thuế', barcode: 'Mã vạch', barcodeHint: '4 đến 32 ký tự chữ, số, gạch nối',
      sellable: 'Được bán', purchasable: 'Được mua', notSellable: 'Không bán', description: 'Mô tả', stop: 'Ngừng bán',
      uoms: 'Quy đổi đơn vị', addUom: 'Thêm quy đổi', factor: 'Bằng bao nhiêu {unit}', tiers: 'Giá theo bảng giá', newCategory: 'Nhóm hàng mới', parent: 'Nhóm cha', noCategory: 'Chưa có nhóm hàng',
      newList: 'Bảng giá mới', noList: 'Chưa có bảng giá', noListText: 'Không có bảng giá thì đơn lấy giá niêm yết trên hàng.', itemCount: '{count} dòng giá', default: 'Mặc định',
      setDefault: 'Đặt làm mặc định', unsetDefault: 'Bỏ mặc định', validFrom: 'Hiệu lực từ', validTo: 'Hiệu lực đến', addTier: 'Thêm dòng giá', product: 'Hàng hoá', minQty: 'Từ số lượng',
    },
    stock: {
      title: 'Kho và tồn kho', subtitle: 'Tồn theo kho, phiếu kho và danh sách kho. Phiếu không sửa, sai thì lập phiếu đảo.', tab: { balances: 'Tồn kho', moves: 'Phiếu kho', warehouses: 'Kho', periods: 'Chốt giá vốn' },
      warehouse: 'Kho', allWarehouses: 'Mọi kho', totalValue: 'Giá trị tồn', avg: 'Bình quân', noStock: 'Chưa có tồn kho', noStockText: 'Lập phiếu nhập để bắt đầu.',
      kind: { receipt: 'Nhập', issue: 'Xuất', transfer: 'Chuyển kho', adjust: 'Điều chỉnh', reversal: 'Đảo', revalue: 'Giá vốn kỳ' }, period: { hint: 'Với phương pháp bình quân cuối kỳ, chốt tháng để đưa giá xuất về bình quân của tháng. Chốt tuần tự, mỗi tháng một lần; sau khi chốt không lập thêm phiếu trong tháng đó.', close: 'Chốt giá vốn kỳ', month: 'Tháng (YYYY-MM)', none: 'Chưa chốt kỳ nào', moves: '{count} phiếu điều chỉnh', delta: 'Chênh giá vốn', done: 'Đã chốt kỳ' }, kindLabel: 'Loại phiếu', newMove: 'Lập phiếu kho', noMoves: 'Chưa có phiếu kho',
      lineCount: '{count} dòng', reversedBy: 'Đã đảo bằng {number}', fromDelivery: 'Từ phiếu giao', reverse: 'Đảo phiếu', reverseHint: 'Trả lại đúng số lượng và giá trị đã ghi. Không đảo được nếu hàng đã xuất hết.',
      reason: 'Lý do', adjustHint: 'Điều chỉnh cần lý do ít nhất 3 ký tự', adjustSign: 'Số lượng âm là hao hụt, dương là thừa. Điều chỉnh cần quyền quản lý.', from: 'Từ kho', to: 'Đến kho', date: 'Ngày (mặc định hôm nay)',
      lines: 'Dòng hàng', qty: 'Số lượng', unitCost: 'Đơn giá vốn', addLine: 'Thêm dòng', newWarehouse: 'Kho mới', noWarehouse: 'Chưa có kho', noWarehouseText: 'Tạo kho đầu tiên, kho này tự là kho mặc định.',
      default: 'Mặc định', address: 'Địa chỉ', stopWarehouse: 'Ngừng kho', stopHint: 'Kho phải hết tồn mới ngừng được.',
    },
  },
};
const en = {
  master: {
    eyebrow: 'Master data', needsServer: 'Not connected to the server', needsServerText: 'This organization keeps its data in the browser. This screen works once the organization is connected to the ERP server.',
    retry: 'Retry', cancel: 'Cancel', save: 'Save', saved: 'Saved', add: 'Add', edit: 'Edit', stop: 'Stop', resume: 'Resume', remove: 'Remove line', none: 'None yet',
    all: 'All', active: 'Active', stopped: 'Stopped', yes: 'Yes', no: 'No', code: 'Code', name: 'Name', phone: 'Phone', currency: 'Currency', currencyHint: '3-letter code, e.g. VND, USD',
    partners: {
      title: 'Partner records', subtitle: '{count} partners', search: 'Search by name, code, tax code…', empty: 'No matching partners', new: 'New partner', edit: 'Edit partner',
      role: { customer: 'Customer', supplier: 'Supplier' }, kindLabel: 'Type', kind: { company: 'Company', person: 'Individual' },
      taxCode: 'Tax code', taxHint: '10 digits (branches add -NNN) or 12-digit ID number', term: 'Payment term (days)', credit: 'Credit limit', needRole: 'Pick at least one role',
      stop: 'Stop trading', stopReason: 'Reason for stopping', stoppedReason: 'Reason stopped',
      contacts: 'Contacts', addresses: 'Addresses', banks: 'Bank accounts', primary: 'Primary', default: 'Default', titleField: 'Job title',
      addr: { billing: 'Billing', shipping: 'Shipping', office: 'Office' }, line: 'Street address', ward: 'Ward', district: 'District', province: 'Province / city',
      bank: 'Bank', accountNo: 'Account number', accountName: 'Account holder', branch: 'Branch', sub: { contact: 'Contact', address: 'Address', bank: 'Bank account' },
    },
    products: {
      title: 'Products and prices', subtitle: 'Catalogue, categories, unit conversions and quantity-tier price lists', search: 'Search by name, code, barcode…', empty: 'No matching products',
      tab: { products: 'Products', categories: 'Categories', lists: 'Price lists' }, new: 'New product', edit: 'Edit product', kindLabel: 'Type', kind: { goods: 'Goods', service: 'Service' },
      category: 'Category', unit: 'Unit', price: 'List price', exempt: 'VAT exempt', barcode: 'Barcode', barcodeHint: '4 to 32 letters, digits or hyphens',
      sellable: 'For sale', purchasable: 'Purchasable', notSellable: 'Not for sale', description: 'Description', stop: 'Stop selling',
      uoms: 'Unit conversions', addUom: 'Add conversion', factor: 'Equals how many {unit}', tiers: 'Prices in price lists', newCategory: 'New category', parent: 'Parent', noCategory: 'No categories yet',
      newList: 'New price list', noList: 'No price lists', noListText: 'Without a price list, orders use the product list price.', itemCount: '{count} prices', default: 'Default',
      setDefault: 'Make default', unsetDefault: 'Remove default', validFrom: 'Valid from', validTo: 'Valid to', addTier: 'Add price', product: 'Product', minQty: 'From quantity',
    },
    stock: {
      title: 'Warehouses and stock', subtitle: 'Stock by warehouse, stock documents and the warehouse list. Documents are never edited; a mistake is reversed.', tab: { balances: 'Stock', moves: 'Documents', warehouses: 'Warehouses', periods: 'Cost close' },
      warehouse: 'Warehouse', allWarehouses: 'All warehouses', totalValue: 'Stock value', avg: 'Avg', noStock: 'No stock yet', noStockText: 'Record a receipt to start.',
      kind: { receipt: 'Receipt', issue: 'Issue', transfer: 'Transfer', adjust: 'Adjustment', reversal: 'Reversal', revalue: 'Period cost' }, period: { hint: 'With the period-average costing method, close a month to bring issue cost to that month average. Close in order, once per month; no more documents can be posted to a closed month.', close: 'Close cost period', month: 'Month (YYYY-MM)', none: 'No period closed yet', moves: '{count} adjustment documents', delta: 'Cost difference', done: 'Period closed' }, kindLabel: 'Document type', newMove: 'New stock document', noMoves: 'No stock documents',
      lineCount: '{count} lines', reversedBy: 'Reversed by {number}', fromDelivery: 'From delivery note', reverse: 'Reverse', reverseHint: 'Gives back exactly the quantity and value recorded. Not possible once the goods have been issued.',
      reason: 'Reason', adjustHint: 'An adjustment needs a reason of at least 3 characters', adjustSign: 'Negative quantity is a loss, positive a surplus. Adjustments need manager access.', from: 'From warehouse', to: 'To warehouse', date: 'Date (default today)',
      lines: 'Lines', qty: 'Quantity', unitCost: 'Unit cost', addLine: 'Add line', newWarehouse: 'New warehouse', noWarehouse: 'No warehouses', noWarehouseText: 'Create the first warehouse; it becomes the default.',
      default: 'Default', address: 'Address', stopWarehouse: 'Stop warehouse', stopHint: 'A warehouse can only be stopped once it is empty.',
    },
  },
};
addMessages({ vi, en });
export default { vi, en };
