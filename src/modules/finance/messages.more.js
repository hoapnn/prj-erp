// Dictionaries of the Finance report and list tools (Vietnamese and English).
import { addMessages } from '../../platform/i18n';

const vi = {
  finance: {
    nav: { reports: 'Báo cáo' },
    reminder: { copy: 'Sao chép thư nhắc nợ', label: 'Thư nhắc nợ', line: '- {number}: hạn {due}, trễ {late} ngày, còn nợ {balance}', text: 'Kính gửi {company},\n\nChúng tôi xin nhắc các hoá đơn sau đã quá hạn thanh toán:\n{lines}\n\nNếu quý khách đã thanh toán, xin bỏ qua thư này. Xin cảm ơn.' },
    reports: {
      eyebrow: 'Tài chính', title: 'Báo cáo tài chính quản trị', subtitle: 'Số liệu quản trị từ hoá đơn, phiếu thu và hoá đơn mua ({currency}). Sổ sách theo luật kế toán xem ở Sổ cái, Cân đối phát sinh và Báo cáo tài chính.',
      kRevenue: 'Doanh thu', kCollected: 'Đã thu tiền', kVat: 'VAT phải nộp', kMargin: 'Chênh lệch thu – mua', kAr: 'Phải thu', kAp: 'Phải trả', kRate: 'Tỷ lệ thu tiền', kDays: 'Số ngày thu tiền',
      net: 'chưa VAT', paidOut: 'đã chi {value}', vatSplit: 'đầu ra {out} − đầu vào {in}', purchases: 'mua vào {value}', overdue: 'quá hạn {value}', ofInvoiced: 'trên giá trị đã xuất hoá đơn', days: '{n} ngày', dso: 'DSO {n} ngày', toPay: 'từ xuất hoá đơn đến thu đủ',
      revenueByMonth: 'Doanh thu theo tháng', purchasesByMonth: 'Mua vào theo tháng', byIssueDate: 'Theo ngày xuất hoá đơn, {currency} chưa VAT', byBillDate: 'Theo ngày hoá đơn mua, {currency} chưa VAT',
      cashIn: 'Tiền thu theo tháng', receipts: 'Phiếu thu', cashOut: 'Tiền chi theo tháng', vendorPayments: 'Thanh toán nhà cung cấp',
      arAgeing: 'Tuổi nợ phải thu', apAgeing: 'Tuổi nợ phải trả', balances: 'Số dư tại hôm nay', topDebtors: 'Khách còn nợ nhiều nhất', topVendors: 'Nhà cung cấp mình còn nợ nhiều nhất',
      byCustomer: 'Doanh thu theo khách hàng', byCustomerHint: 'Trong khoảng đã chọn', bucket: 'Nhóm tuổi nợ', amount: 'Số tiền', vendor: 'Nhà cung cấp', invoices: 'Số hoá đơn',
    },
  },
};
const en = {
  finance: {
    nav: { reports: 'Reports' },
    reminder: { copy: 'Copy payment reminder', label: 'Payment reminder', line: '- {number}: due {due}, {late} days late, {balance} outstanding', text: 'Dear {company},\n\nThe following invoices are past their due date:\n{lines}\n\nIf you have already paid, please disregard this note. Thank you.' },
    reports: {
      eyebrow: 'Finance', title: 'Management finance report', subtitle: 'Management figures from invoices, receipts and vendor bills ({currency}). The statutory books are the General ledger, Trial balance and Statements.',
      kRevenue: 'Revenue', kCollected: 'Cash collected', kVat: 'VAT payable', kMargin: 'Revenue less purchases', kAr: 'Receivable', kAp: 'Payable', kRate: 'Collection rate', kDays: 'Days to get paid',
      net: 'before VAT', paidOut: 'paid out {value}', vatSplit: 'output {out} − input {in}', purchases: 'purchases {value}', overdue: 'overdue {value}', ofInvoiced: 'of the value invoiced', days: '{n} days', dso: 'DSO {n} days', toPay: 'from invoice to fully paid',
      revenueByMonth: 'Revenue by month', purchasesByMonth: 'Purchases by month', byIssueDate: 'By invoice date, {currency} before VAT', byBillDate: 'By vendor bill date, {currency} before VAT',
      cashIn: 'Cash in by month', receipts: 'Receipts', cashOut: 'Cash out by month', vendorPayments: 'Vendor payments',
      arAgeing: 'Receivables ageing', apAgeing: 'Payables ageing', balances: 'Balances as of today', topDebtors: 'Customers owing the most', topVendors: 'Vendors we owe the most',
      byCustomer: 'Revenue by customer', byCustomerHint: 'In the chosen range', bucket: 'Ageing bucket', amount: 'Amount', vendor: 'Vendor', invoices: 'Invoices',
    },
  },
};
addMessages({ vi, en });
export default { vi, en };
