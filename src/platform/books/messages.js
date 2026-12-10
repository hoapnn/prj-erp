// Dictionaries of the accounting screens (Vietnamese and English), registered when a screen loads.
import { addMessages } from '../i18n';

const vi = {
  books: {
    nav: { accounts: 'Tài khoản', journal: 'Bút toán', ledger: 'Sổ cái', trialBalance: 'Cân đối phát sinh', statements: 'Báo cáo tài chính', periods: 'Kỳ kế toán' },
    eyebrow: 'Kế toán', period: 'Kỳ kế toán', customRange: 'Khoảng ngày tuỳ chọn', periodNo: 'Kỳ {n}', from: 'Từ ngày', to: 'Đến ngày', exportCsv: 'Xuất CSV', print: 'In',
    debit: 'Nợ', credit: 'Có', balance: 'Dư', total: 'Cộng', account: 'Tài khoản', date: 'Ngày', number: 'Số', memo: 'Diễn giải', partner: 'Đối tác', open: 'Dư đầu', close: 'Dư cuối', openDr: 'Dư đầu Nợ', openCr: 'Dư đầu Có', closeDr: 'Dư cuối Nợ', closeCr: 'Dư cuối Có',
    accounts: {
      title: 'Hệ thống tài khoản', subtitle: 'Chế độ {chart}. Tài khoản không xoá, chỉ ngừng dùng; tài khoản đã có phát sinh không đổi số hiệu.', search: 'Tìm theo số hiệu hoặc tên…', new: 'Mở tài khoản chi tiết', tree: 'Cây', list: 'Danh sách',
      onlyActive: 'Đang dùng', all: 'Tất cả', stopped: 'Đã ngừng', custom: 'Tự mở', used: 'Đã phát sinh', parent: 'Tài khoản cấp trên', code: 'Số hiệu', name: 'Tên tài khoản', nameEn: 'Tên tiếng Anh', stop: 'Ngừng dùng', resume: 'Dùng lại',
      mapping: 'Tài khoản mặc định khi tự hạch toán', role: { receivable: 'Phải thu khách hàng', revenue: 'Doanh thu', vat_out: 'Thuế GTGT đầu ra', cash: 'Tiền mặt', bank: 'Tiền gửi ngân hàng', cash_fx: 'Tiền mặt ngoại tệ', bank_fx: 'Tiền gửi ngoại tệ', fx_gain: 'Lãi chênh lệch tỷ giá', fx_loss: 'Lỗ chênh lệch tỷ giá', fx_reval: 'Đánh giá lại ngoại tệ' },
      codeHint: 'Bắt đầu bằng số hiệu cấp trên, dài hơn', created: 'Đã mở tài khoản', stoppedOk: 'Đã ngừng dùng', resumedOk: 'Đã dùng lại', empty: 'Không có tài khoản phù hợp', type: { asset: 'Tài sản', liability: 'Nợ phải trả', equity: 'Vốn chủ sở hữu', revenue: 'Doanh thu', expense: 'Chi phí', summary: 'Xác định kết quả' },
    },
    journal: {
      title: 'Bút toán', subtitle: 'Bút toán đã ghi sổ không sửa, không xoá: sai thì lập bút toán đảo. Nháp được sửa cho đến khi ghi sổ.', tab: { posted: 'Đã ghi sổ', drafts: 'Nháp' }, search: 'Tìm theo số, diễn giải…', new: 'Bút toán mới',
      kind: { auto: 'Tự động', manual: 'Thủ công', reversal: 'Đảo', closing: 'Kết chuyển', fx_reval: 'Đánh giá lại', opening: 'Số dư đầu' }, status: { posted: 'Đã ghi sổ', reversed: 'Đã đảo', draft: 'Nháp' }, empty: 'Chưa có bút toán', emptyDrafts: 'Không có nháp',
      editorTitle: 'Bút toán thủ công', editTitle: 'Sửa nháp', addLine: 'Thêm dòng', removeLine: 'Bỏ dòng', saveDraft: 'Lưu nháp', post: 'Ghi sổ', discard: 'Bỏ nháp', reverse: 'Lập bút toán đảo', reverseReason: 'Lý do đảo', reverseDate: 'Ngày đảo (mặc định hôm nay)',
      balanced: 'Cân', unbalanced: 'Lệch {diff}', needLines: 'Cần ít nhất hai dòng, Nợ bằng Có', pickAccount: 'Chọn tài khoản', amountDr: 'Nợ', amountCr: 'Có', lineMemo: 'Ghi chú dòng', posted: 'Đã ghi sổ {number}', saved: 'Đã lưu nháp', discarded: 'Đã bỏ nháp', reversedOk: 'Đã lập bút toán đảo {number}',
      reversedBy: 'Đã đảo bằng {number}', reversalOf: 'Đảo của {number}', source: 'Chứng từ gốc', autoHint: 'Bút toán tự động: muốn đảo, huỷ hoặc đảo chứng từ gốc.', onlyManual: 'Chỉ đảo được bút toán thủ công.',
    },
    ledger: { title: 'Sổ cái và sổ chi tiết', subtitle: 'Chọn tài khoản (gồm các tài khoản con) và khoảng ngày. Mở bút toán để xem chứng từ gốc.', account: 'Tài khoản', pick: 'Chọn tài khoản…', allPartners: 'Mọi đối tác', empty: 'Không có phát sinh trong kỳ', open: 'Dư đầu kỳ', close: 'Dư cuối kỳ', truncated: 'Chỉ hiện 5.000 dòng đầu; thu hẹp khoảng ngày.', entry: 'Bút toán' },
    tb: { title: 'Bảng cân đối phát sinh', subtitle: 'Số dư đầu, phát sinh và số dư cuối của từng tài khoản trong kỳ.', level: 'Đến cấp', level1: 'Cấp 1', level2: 'Cấp 2', level3: 'Cấp 3', level4: 'Chi tiết', ok: 'Bảng cân', bad: 'Bảng lệch', drill: 'Bấm một dòng để mở sổ cái', empty: 'Chưa có phát sinh' },
    statements: {
      title: 'Báo cáo tài chính', subtitle: 'Lập từ sổ cái theo mẫu rút gọn của Thông tư 99. Soát lại trước khi nộp.', tab: { bs: 'Cân đối kế toán', pl: 'Kết quả kinh doanh', cf: 'Lưu chuyển tiền tệ' },
      assets: 'TÀI SẢN', liabilities: 'NỢ PHẢI TRẢ', equity: 'VỐN CHỦ SỞ HỮU', totalAssets: 'Tổng tài sản', totalSources: 'Tổng nguồn vốn', asOf: 'Tại ngày {date}', forPeriod: 'Từ {from} đến {to}', balancedOk: 'Tài sản bằng nguồn vốn', balancedBad: 'Tài sản và nguồn vốn lệch nhau',
      cfNote: 'Phương pháp gián tiếp, lập từ chênh lệch số dư đầu và cuối kỳ. Chia lợi nhuận (nếu có) nằm trong dòng lợi nhuận.', cfOk: 'Khớp biến động tiền', cfBad: 'Không khớp biến động tiền',
    },
    periods: {
      title: 'Năm tài chính và kỳ kế toán', subtitle: 'Khoá kỳ theo thứ tự. Chứng từ có ngày trong kỳ đã khoá không phát hành, huỷ hay ghi sổ được. Mở lại kỳ cần lý do và ghi nhật ký.', newYear: 'Năm tài chính mới', code: 'Mã năm', start: 'Ngày bắt đầu', months: 'Số tháng (1–15)',
      status: { open: 'Đang mở', closed: 'Đã khoá' }, close: 'Khoá kỳ', reopen: 'Mở lại kỳ', reason: 'Lý do mở lại', reopenHint: 'Chỉ kế toán trưởng mở lại được; kỳ sau phải còn mở.', closedOk: 'Đã khoá kỳ', reopenedOk: 'Đã mở lại kỳ', yearCreated: 'Đã tạo năm tài chính', noYears: 'Chưa có năm tài chính', noYearsText: 'Tạo năm tài chính đầu tiên để chứng từ có kỳ kế toán.', closedAt: 'Khoá {date}', reopenedWhy: 'Mở lại: {reason}',
    },
  },
};
const en = {
  books: {
    nav: { accounts: 'Accounts', journal: 'Journal', ledger: 'Ledger', trialBalance: 'Trial balance', statements: 'Statements', periods: 'Periods' },
    eyebrow: 'Accounting', period: 'Accounting period', customRange: 'Custom range', periodNo: 'Period {n}', from: 'From', to: 'To', exportCsv: 'Export CSV', print: 'Print',
    debit: 'Debit', credit: 'Credit', balance: 'Balance', total: 'Total', account: 'Account', date: 'Date', number: 'No.', memo: 'Description', partner: 'Partner', open: 'Opening', close: 'Closing', openDr: 'Opening Dr', openCr: 'Opening Cr', closeDr: 'Closing Dr', closeCr: 'Closing Cr',
    accounts: {
      title: 'Chart of accounts', subtitle: 'Regime {chart}. Accounts are never deleted, only stopped; an account with postings keeps its number.', search: 'Search by number or name…', new: 'Add sub-account', tree: 'Tree', list: 'List',
      onlyActive: 'Active', all: 'All', stopped: 'Stopped', custom: 'Custom', used: 'Has postings', parent: 'Parent account', code: 'Number', name: 'Account name', nameEn: 'English name', stop: 'Stop', resume: 'Resume',
      mapping: 'Default accounts for automatic posting', role: { receivable: 'Customer receivable', revenue: 'Revenue', vat_out: 'Output VAT', cash: 'Cash', bank: 'Bank deposits', cash_fx: 'Foreign-currency cash', bank_fx: 'Foreign-currency deposits', fx_gain: 'FX gain', fx_loss: 'FX loss', fx_reval: 'FX revaluation' },
      codeHint: 'Starts with the parent number and is longer', created: 'Account added', stoppedOk: 'Account stopped', resumedOk: 'Account resumed', empty: 'No matching accounts', type: { asset: 'Asset', liability: 'Liability', equity: 'Equity', revenue: 'Revenue', expense: 'Expense', summary: 'Income summary' },
    },
    journal: {
      title: 'Journal entries', subtitle: 'Posted entries are never edited or deleted: a mistake is fixed with a reversing entry. Drafts stay editable until posted.', tab: { posted: 'Posted', drafts: 'Drafts' }, search: 'Search by number, description…', new: 'New entry',
      kind: { auto: 'Automatic', manual: 'Manual', reversal: 'Reversal', closing: 'Closing', fx_reval: 'Revaluation', opening: 'Opening' }, status: { posted: 'Posted', reversed: 'Reversed', draft: 'Draft' }, empty: 'No entries yet', emptyDrafts: 'No drafts',
      editorTitle: 'Manual journal entry', editTitle: 'Edit draft', addLine: 'Add line', removeLine: 'Remove line', saveDraft: 'Save draft', post: 'Post', discard: 'Discard draft', reverse: 'Reverse entry', reverseReason: 'Reason', reverseDate: 'Reversal date (default today)',
      balanced: 'Balanced', unbalanced: 'Off by {diff}', needLines: 'At least two lines and debit equal to credit', pickAccount: 'Pick an account', amountDr: 'Debit', amountCr: 'Credit', lineMemo: 'Line note', posted: 'Posted {number}', saved: 'Draft saved', discarded: 'Draft discarded', reversedOk: 'Reversal {number} posted',
      reversedBy: 'Reversed by {number}', reversalOf: 'Reversal of {number}', source: 'Source document', autoHint: 'Automatic entry: reverse or cancel the source document instead.', onlyManual: 'Only manual entries can be reversed here.',
    },
    ledger: { title: 'General ledger', subtitle: 'Pick an account (with its sub-accounts) and a date range. Open an entry to see its source.', account: 'Account', pick: 'Pick an account…', allPartners: 'All partners', empty: 'No postings in this range', open: 'Opening balance', close: 'Closing balance', truncated: 'Only the first 5,000 lines are shown; narrow the range.', entry: 'Entry' },
    tb: { title: 'Trial balance', subtitle: 'Opening balance, movements and closing balance per account.', level: 'Down to level', level1: 'Level 1', level2: 'Level 2', level3: 'Level 3', level4: 'Detail', ok: 'Balanced', bad: 'Out of balance', drill: 'Click a row to open its ledger', empty: 'No movements' },
    statements: {
      title: 'Financial statements', subtitle: 'Built from the ledger on the short Circular 99 layout. Review before filing.', tab: { bs: 'Balance sheet', pl: 'Income statement', cf: 'Cash flow' },
      assets: 'ASSETS', liabilities: 'LIABILITIES', equity: 'EQUITY', totalAssets: 'Total assets', totalSources: 'Total liabilities and equity', asOf: 'As of {date}', forPeriod: '{from} to {to}', balancedOk: 'Assets equal liabilities and equity', balancedBad: 'Assets and funding do not match',
      cfNote: 'Indirect method, built from the change between opening and closing balances. Dividends, if any, sit inside the profit line.', cfOk: 'Matches the change in cash', cfBad: 'Does not match the change in cash',
    },
    periods: {
      title: 'Fiscal years and periods', subtitle: 'Close periods in order. Documents dated in a closed period cannot be issued, cancelled or posted. Reopening needs a reason and is logged.', newYear: 'New fiscal year', code: 'Year code', start: 'Start date', months: 'Months (1–15)',
      status: { open: 'Open', closed: 'Closed' }, close: 'Close period', reopen: 'Reopen period', reason: 'Reason for reopening', reopenHint: 'Only the chief accountant can reopen; later periods must still be open.', closedOk: 'Period closed', reopenedOk: 'Period reopened', yearCreated: 'Fiscal year created', noYears: 'No fiscal year yet', noYearsText: 'Create the first fiscal year so documents have an accounting period.', closedAt: 'Closed {date}', reopenedWhy: 'Reopened: {reason}',
    },
  },
};
addMessages({ vi, en });
export default { vi, en };
