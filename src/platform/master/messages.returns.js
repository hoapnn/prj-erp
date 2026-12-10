// Dictionaries of the sales returns screen (Vietnamese and English).
import { addMessages } from '../i18n';

const vi = {
  returns: {
    title: 'Trả hàng bán', subtitle: 'Khách trả hàng theo hoá đơn đã phát hành: nhận hàng nhập lại kho, rồi lập hoá đơn ghi có (điều chỉnh giảm).',
    new: 'Lập phiếu trả', empty: 'Chưa có phiếu trả hàng', invoice: 'Hoá đơn', pickInvoice: 'Chọn hoá đơn', reason: 'Lý do trả', qty: 'Số lượng trả', sold: 'đã bán {n}',
    status: { draft: 'Nháp', received: 'Đã nhận hàng', credited: 'Đã lập ghi có', cancelled: 'Đã huỷ' },
    receive: 'Nhận hàng', receiveHint: 'Hàng hoá nhập lại kho; để trống thì dùng kho mặc định.', warehouse: 'Kho nhận', credit: 'Lập ghi có', cancel: 'Huỷ phiếu', openInbox: 'Mở hoá đơn điều chỉnh',
    created: 'Đã lập phiếu trả hàng', received_ok: 'Đã nhận hàng trả', credited_ok: 'Đã lập hoá đơn ghi có (nháp)', cancelled_ok: 'Đã huỷ phiếu', creditNote: 'Hoá đơn ghi có', noInvoices: 'Chưa có hoá đơn đã phát hành để trả hàng',
    needsInvoiceLines: 'Nhập số lượng cho ít nhất một dòng',
  },
};
const en = {
  returns: {
    title: 'Sales returns', subtitle: 'A customer returns goods against an issued invoice: receive them back into stock, then raise the credit note (adjustment down).',
    new: 'New return', empty: 'No sales returns yet', invoice: 'Invoice', pickInvoice: 'Pick an invoice', reason: 'Reason', qty: 'Quantity returned', sold: 'sold {n}',
    status: { draft: 'Draft', received: 'Goods received', credited: 'Credit note raised', cancelled: 'Cancelled' },
    receive: 'Receive goods', receiveHint: 'Goods go back into stock; leave blank to use the default warehouse.', warehouse: 'Warehouse', credit: 'Raise credit note', cancel: 'Cancel return', openInbox: 'Open the adjustment invoice',
    created: 'Return created', received_ok: 'Goods received', credited_ok: 'Credit note drafted', cancelled_ok: 'Return cancelled', creditNote: 'Credit note', noInvoices: 'No issued invoice to return against',
    needsInvoiceLines: 'Enter a quantity on at least one line',
  },
};
addMessages({ vi, en });
export default { vi, en };
