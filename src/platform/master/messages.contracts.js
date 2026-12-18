// Dictionaries of the sales contracts screen (Vietnamese and English).
import { addMessages } from '../i18n';

const vi = {
  contracts: {
    title: 'Hợp đồng bán', subtitle: 'Hợp đồng theo chu kỳ (tháng, quý, năm): mỗi kỳ đến hạn lập một hoá đơn nháp, kế toán phát hành sau.',
    new: 'Lập hợp đồng', empty: 'Chưa có hợp đồng', customer: 'Khách hàng', titleLabel: 'Tên hợp đồng', terms: 'Điều khoản', start: 'Bắt đầu', end: 'Kết thúc (trống = không thời hạn)', cycle: 'Chu kỳ lập hoá đơn',
    cycles: { month: 'Hàng tháng', quarter: 'Hàng quý', year: 'Hàng năm' }, autoRenew: 'Tự gia hạn thêm một năm khi hết hạn',
    status: { draft: 'Nháp', active: 'Hiệu lực', terminated: 'Đã chấm dứt', expired: 'Hết hạn' },
    lines: 'Hàng hoá, dịch vụ mỗi kỳ', lineName: 'Nội dung', qty: 'Số lượng', price: 'Đơn giá', vat: 'Thuế', addLine: 'Thêm dòng', perPeriod: 'mỗi kỳ', nextBilling: 'Kỳ tới', due: 'Đến hạn lập hoá đơn',
    activate: 'Đưa vào hiệu lực', bill: 'Lập hoá đơn kỳ đến hạn', renew: 'Gia hạn', terminate: 'Chấm dứt', runDue: 'Lập hoá đơn cho mọi hợp đồng đến hạn', reason: 'Lý do chấm dứt', newEnd: 'Ngày kết thúc mới',
    created: 'Đã lập hợp đồng', activated: 'Hợp đồng đã có hiệu lực', billed: 'Đã lập {n} hoá đơn nháp', none: 'Chưa có kỳ nào đến hạn', renewed: 'Đã gia hạn', terminated: 'Đã chấm dứt hợp đồng', billings: 'Hoá đơn đã lập', openInvoices: 'Mở hoá đơn',
  },
};
const en = {
  contracts: {
    title: 'Sales contracts', subtitle: 'Recurring contracts (monthly, quarterly, yearly): each period that falls due gets a draft invoice, which accounting issues.',
    new: 'New contract', empty: 'No contracts yet', customer: 'Customer', titleLabel: 'Contract name', terms: 'Terms', start: 'Starts', end: 'Ends (blank = open-ended)', cycle: 'Invoice every',
    cycles: { month: 'Month', quarter: 'Quarter', year: 'Year' }, autoRenew: 'Renew automatically for another year when it ends',
    status: { draft: 'Draft', active: 'Active', terminated: 'Terminated', expired: 'Expired' },
    lines: 'Goods and services per period', lineName: 'Description', qty: 'Qty', price: 'Unit price', vat: 'VAT', addLine: 'Add line', perPeriod: 'per period', nextBilling: 'Next period', due: 'Due to invoice',
    activate: 'Activate', bill: 'Invoice due periods', renew: 'Renew', terminate: 'Terminate', runDue: 'Invoice every due contract', reason: 'Reason for ending', newEnd: 'New end date',
    created: 'Contract created', activated: 'Contract is active', billed: '{n} draft invoices created', none: 'No period is due yet', renewed: 'Renewed', terminated: 'Contract terminated', billings: 'Invoices raised', openInvoices: 'Open invoices',
  },
};
addMessages({ vi, en });
