// Dictionaries of the server-backed Purchasing screen (Vietnamese and English).
import { addMessages } from '../i18n';

const vi = {
  purch: {
    title: 'Mua hàng', subtitle: 'Đơn mua, nhận hàng, hoá đơn người bán và công nợ phải trả. Máy chủ tính tiền, đối chiếu ba bên và ghi sổ cái.',
    tab: { orders: 'Đơn mua', bills: 'Hoá đơn mua', payables: 'Công nợ phải trả' },
    status: { draft: 'Nháp', pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối', sent: 'Đã gửi', partial: 'Nhận một phần', received: 'Đã nhận đủ', cancelled: 'Đã huỷ', open: 'Còn nợ', paid: 'Đã trả' },
    newOrder: 'Lập đơn mua', noOrders: 'Chưa có đơn mua', supplier: 'Nhà cung cấp', noSupplier: 'Chưa có nhà cung cấp: thêm đối tác có vai trò nhà cung cấp.', price: 'Đơn giá',
    total: 'Tổng tiền', vat: 'thuế', decision: 'Ghi chú duyệt', received: 'Đã nhận', billed: 'Đã lập hoá đơn', receipt: 'Phiếu nhận', bill: 'Hoá đơn',
    submit: 'Gửi duyệt', approve: 'Duyệt', reject: 'Từ chối', reopen: 'Trả về nháp', send: 'Gửi nhà cung cấp', receive: 'Nhận hàng', recordBill: 'Ghi hoá đơn người bán', cancel: 'Huỷ đơn',
    receiveHint: 'Hàng hoá vào kho theo giá đơn mua; dịch vụ chỉ ghi nhận đã nhận.', billHint: 'Chỉ lập hoá đơn cho phần đã nhận mà chưa có hoá đơn (đối chiếu ba bên).',
    nothingOpen: 'Không còn dòng nào để chọn.', open: 'Còn', vendorInvoice: 'Số hoá đơn của người bán', billRecorded: 'Đã ghi hoá đơn',
    noBills: 'Chưa có hoá đơn mua', due: 'Hạn', balance: 'Còn nợ', paid: 'Đã trả', pay: 'Trả tiền', amount: 'Số tiền', methodLabel: 'Hình thức', method: { bank: 'Chuyển khoản', cash: 'Tiền mặt' }, paidOk: 'Đã ghi trả tiền', returned: 'Đã trả hàng', returnGoods: 'Trả hàng mua', returnHint: 'Trả hàng đã ghi hoá đơn: xuất kho và giảm công nợ phải trả.', returnReason: 'Lý do trả', returnedOk: 'Đã lập phiếu trả hàng mua',
    totalOwed: 'Tổng còn phải trả', noPayables: 'Không còn công nợ phải trả', billCount: '{count} hoá đơn', overdue: 'Quá hạn',
  },
};
const en = {
  purch: {
    title: 'Purchasing', subtitle: 'Purchase orders, goods received, supplier bills and payables. The server prices, matches three ways and posts the ledger.',
    tab: { orders: 'Orders', bills: 'Bills', payables: 'Payables' },
    status: { draft: 'Draft', pending: 'Pending approval', approved: 'Approved', rejected: 'Rejected', sent: 'Sent', partial: 'Partly received', received: 'Received', cancelled: 'Cancelled', open: 'Open', paid: 'Paid' },
    newOrder: 'New purchase order', noOrders: 'No purchase orders', supplier: 'Supplier', noSupplier: 'No supplier yet: add a partner with the supplier role.', price: 'Unit price',
    total: 'Total', vat: 'VAT', decision: 'Decision note', received: 'Received', billed: 'Billed', receipt: 'Receipt', bill: 'Bill',
    submit: 'Submit for approval', approve: 'Approve', reject: 'Reject', reopen: 'Back to draft', send: 'Send to supplier', receive: 'Receive goods', recordBill: 'Record supplier bill', cancel: 'Cancel order',
    receiveHint: 'Goods go into stock at the order price; services are only marked received.', billHint: 'Bill only what was received and not billed yet (three-way match).',
    nothingOpen: 'No lines left to pick.', open: 'Open', vendorInvoice: 'Supplier invoice number', billRecorded: 'Bill recorded',
    noBills: 'No supplier bills', due: 'Due', balance: 'Balance', paid: 'Paid', pay: 'Pay', amount: 'Amount', methodLabel: 'Method', method: { bank: 'Bank transfer', cash: 'Cash' }, paidOk: 'Payment recorded', returned: 'Returned', returnGoods: 'Return goods', returnHint: 'Send back goods already billed: stock goes out and the amount owed drops.', returnReason: 'Reason', returnedOk: 'Purchase return recorded',
    totalOwed: 'Total payable', noPayables: 'Nothing payable', billCount: '{count} bills', overdue: 'Overdue',
  },
};
addMessages({ vi, en });
export default { vi, en };
