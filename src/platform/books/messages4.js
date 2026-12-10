// Dictionaries of the approvals inbox and the printed documents (Vietnamese and English).
import { addMessages } from '../i18n';

const vi = {
  books: {
    nav: { approvals: 'Phê duyệt' },
    approvals: {
      title: 'Phê duyệt', subtitle: 'Chứng từ chạm quy tắc duyệt chờ ở đây; người duyệt đúng bước mới quyết định được, người gửi không tự duyệt.',
      todo: 'Chờ tôi duyệt', mine: 'Tôi đã gửi', all: 'Tất cả', rules: 'Quy tắc',
      emptyTodo: 'Không có gì chờ bạn duyệt', emptyMine: 'Bạn chưa gửi yêu cầu duyệt nào', emptyAll: 'Chưa có yêu cầu duyệt',
      docs: { invoice_issue: 'Phát hành hoá đơn', invoice_void: 'Huỷ hoá đơn', journal_post: 'Ghi sổ bút toán', period_reopen: 'Mở lại kỳ kế toán' },
      status: { pending: 'Đang chờ', approved: 'Đã duyệt', rejected: 'Từ chối', cancelled: 'Đã rút', used: 'Đã thực hiện' },
      by: 'Gửi bởi {name}', step: 'Bước {n}/{total}', approve: 'Duyệt', reject: 'Từ chối', cancel: 'Rút yêu cầu', comment: 'Ghi chú', reason: 'Lý do từ chối',
      approved: 'Đã duyệt', rejected: 'Đã từ chối', cancelled: 'Đã rút yêu cầu', retry: 'Người gửi thực hiện lại thao tác để hoàn tất.',
      noRules: 'Chưa có quy tắc duyệt', noRulesText: 'Không có quy tắc thì chứng từ đi thẳng, không cần duyệt.',
      newRule: 'Thêm quy tắc', ruleName: 'Tên quy tắc', docType: 'Chứng từ', minAmount: 'Từ số tiền', priority: 'Ưu tiên', approver1: 'Người duyệt bước 1', approver2: 'Người duyệt bước 2 (tuỳ chọn)',
      manager: 'Quản lý trực tiếp của người gửi', head: 'Trưởng phòng của người gửi', user: 'Người: {name}', role: 'Vai trò: {name}', stepsLabel: 'Các bước', from: 'từ {amount}', ruleCreated: 'Đã thêm quy tắc', ruleOn: 'Đã bật quy tắc', ruleOff: 'Đã tắt quy tắc',
      turnOn: 'Bật', turnOff: 'Tắt', off: 'Đang tắt', any: 'mọi số tiền', sent: 'Đã gửi yêu cầu duyệt', open: 'Hộp duyệt',
    },
    print: {
      button: 'In', back: 'Quay lại', notFound: 'Không có chứng từ để in', invoice: 'HOÁ ĐƠN', receipt: 'PHIẾU THU', entry: 'BÚT TOÁN', draft: '(bản nháp, chưa có số)',
      seller: 'Đơn vị bán', buyer: 'Khách hàng', taxCode: 'MST', address: 'Địa chỉ', no: 'Số', date: 'Ngày', due: 'Hạn thanh toán', item: 'Hàng hoá, dịch vụ', unit: 'ĐVT', qty: 'SL', price: 'Đơn giá', vat: 'Thuế', amount: 'Thành tiền',
      net: 'Cộng tiền hàng', vatTotal: 'Tiền thuế GTGT', grand: 'Tổng thanh toán', words: 'Bằng chữ', method: 'Hình thức', ref: 'Tham chiếu', forInvoice: 'Cho hoá đơn', account: 'Tài khoản', debit: 'Nợ', credit: 'Có', memo: 'Diễn giải',
      signSeller: 'Người bán hàng', signBuyer: 'Người mua hàng', signPayer: 'Người nộp tiền', signCashier: 'Thủ quỹ', signPrepared: 'Người lập', signChief: 'Kế toán trưởng', signHint: '(Ký, ghi rõ họ tên)', notEinvoice: 'Bản thể hiện, không thay thế hoá đơn điện tử đã gửi cơ quan thuế.',
    },
  },
};
const en = {
  books: {
    nav: { approvals: 'Approvals' },
    approvals: {
      title: 'Approvals', subtitle: 'Documents that hit an approval rule wait here; only the approver of the current step can decide, and the sender cannot approve their own request.',
      todo: 'Waiting for me', mine: 'Sent by me', all: 'All', rules: 'Rules',
      emptyTodo: 'Nothing is waiting for you', emptyMine: 'You have not sent any request', emptyAll: 'No approval requests yet',
      docs: { invoice_issue: 'Issue invoice', invoice_void: 'Void invoice', journal_post: 'Post journal entry', period_reopen: 'Reopen period' },
      status: { pending: 'Waiting', approved: 'Approved', rejected: 'Rejected', cancelled: 'Withdrawn', used: 'Done' },
      by: 'Sent by {name}', step: 'Step {n}/{total}', approve: 'Approve', reject: 'Reject', cancel: 'Withdraw', comment: 'Comment', reason: 'Reason for rejecting',
      approved: 'Approved', rejected: 'Rejected', cancelled: 'Request withdrawn', retry: 'The sender repeats the action to finish it.',
      noRules: 'No approval rules', noRulesText: 'Without a rule, documents go straight through.',
      newRule: 'Add rule', ruleName: 'Rule name', docType: 'Document', minAmount: 'From amount', priority: 'Priority', approver1: 'Approver, step 1', approver2: 'Approver, step 2 (optional)',
      manager: "Sender's line manager", head: "Sender's department head", user: 'Person: {name}', role: 'Role: {name}', stepsLabel: 'Steps', from: 'from {amount}', ruleCreated: 'Rule added', ruleOn: 'Rule turned on', ruleOff: 'Rule turned off',
      turnOn: 'Turn on', turnOff: 'Turn off', off: 'Off', any: 'any amount', sent: 'Approval request sent', open: 'Inbox',
    },
    print: {
      button: 'Print', back: 'Back', notFound: 'Nothing to print', invoice: 'INVOICE', receipt: 'RECEIPT', entry: 'JOURNAL ENTRY', draft: '(draft, no number yet)',
      seller: 'Seller', buyer: 'Customer', taxCode: 'Tax code', address: 'Address', no: 'No.', date: 'Date', due: 'Due date', item: 'Goods and services', unit: 'Unit', qty: 'Qty', price: 'Unit price', vat: 'VAT', amount: 'Amount',
      net: 'Subtotal', vatTotal: 'VAT', grand: 'Total due', words: 'In words', method: 'Method', ref: 'Reference', forInvoice: 'For invoice', account: 'Account', debit: 'Debit', credit: 'Credit', memo: 'Memo',
      signSeller: 'Seller', signBuyer: 'Buyer', signPayer: 'Payer', signCashier: 'Cashier', signPrepared: 'Prepared by', signChief: 'Chief accountant', signHint: '(Signature and full name)', notEinvoice: 'A printed view; it does not replace the e-invoice sent to the tax authority.',
    },
  },
};
addMessages({ vi, en });
export default { vi, en };
