// Dictionaries of the bank, exchange-rate and organization screens (Vietnamese and English).
import { addMessages } from '../i18n';

const vi = {
  books: {
    nav: { bank: 'Đối chiếu ngân hàng', fx: 'Tỷ giá', org: 'Pháp nhân và chi nhánh' },
    bank: {
      title: 'Đối chiếu ngân hàng', subtitle: 'Nhập sao kê CSV, ghép từng dòng tiền với phiếu thu hoặc hoá đơn. Gỡ đối soát bằng dòng đảo, không xoá.', addAccount: 'Thêm tài khoản', importStatement: 'Nhập sao kê',
      bankCode: 'Mã ngân hàng', bankName: 'Tên ngân hàng', accountNo: 'Số tài khoản', accountName: 'Tên chủ tài khoản', gl: 'Tài khoản kế toán (112…)', currency: 'Tiền tệ', isDefault: 'Tài khoản mặc định', stop: 'Ngừng dùng', resume: 'Dùng lại', openLines: '{n} dòng chưa khớp', allMatched: 'Đã khớp hết',
      noAccounts: 'Chưa có tài khoản ngân hàng', noAccountsText: 'Thêm tài khoản để nhập sao kê.', statements: 'Sao kê', noStatements: 'Chưa có sao kê', period: 'Kỳ', linesMatched: '{m}/{n} dòng đã khớp', open: 'Mở',
      file: 'Tệp sao kê (CSV)', pick: 'Chọn tệp', opening: 'Số dư đầu', closing: 'Số dư cuối', suggested: 'Gợi ý theo tệp: {v}', from: 'Từ ngày', to: 'Đến ngày', rowsRead: 'Đã đọc {n} dòng', cantMap: 'Không nhận ra cột: {cols}. Cần cột ngày, nội dung và số tiền (hoặc ghi nợ + ghi có).', cols: { date: 'ngày', description: 'nội dung', amount: 'số tiền' },
      imported: 'Đã nhập sao kê', back: 'Về danh sách', date: 'Ngày', desc: 'Nội dung', amount: 'Số tiền', status: 'Trạng thái', matched: 'Đã khớp', partial: 'Khớp một phần', unmatched: 'Chưa khớp', match: 'Đối soát',
      suggestions: 'Gợi ý', noSuggestions: 'Không có gợi ý (kiểm tra phiếu thu hoặc hoá đơn)', outgoing: 'Tiền ra: ghép bằng bút toán ở sổ nhật ký', matchReceipt: 'Khớp phiếu thu', makeReceipt: 'Lập phiếu thu', score: 'điểm {n}', receipt: 'Phiếu thu', invoice: 'Hoá đơn',
      done: 'Đã đối soát', current: 'Đã đối soát với', undo: 'Gỡ', undoReason: 'Lý do gỡ', undone: 'Đã gỡ đối soát', ref: 'Mã GD', saved: 'Đã lưu',
    },
    fx: {
      title: 'Tỷ giá', subtitle: 'Tỷ giá ngân hàng lấy tự động mỗi ngày; kế toán trưởng nhập tay khi cần, có lý do và không sửa dòng cũ. Cùng ngày, tỷ giá nhập tay thắng.', currency: 'Tiền tệ', date: 'Ngày', kind: 'Loại', rate: 'Tỷ giá', source: 'Nguồn', reason: 'Lý do',
      kinds: { buy_cash: 'Mua tiền mặt', buy_transfer: 'Mua chuyển khoản', sell: 'Bán' }, manual: 'Nhập tay', bank: 'Ngân hàng (VCB)', add: 'Nhập tỷ giá', created: 'Đã thêm tỷ giá', all: 'Mọi tiền tệ',
      empty: 'Chưa có tỷ giá', log: 'Nhật ký lấy tỷ giá', noLog: 'Chưa có lần lấy tỷ giá nào', ok: 'Thành công', error: 'Lỗi', rows: '{n} dòng', tabRates: 'Tỷ giá', tabLog: 'Nhật ký',
    },
    org: {
      title: 'Pháp nhân và chi nhánh', subtitle: 'Mỗi chứng từ thuộc một pháp nhân và (nếu có) một chi nhánh. Chi nhánh phụ thuộc có mã số thuế dạng MST pháp nhân-NNN.', entities: 'Pháp nhân', branches: 'Chi nhánh', addEntity: 'Thêm pháp nhân', addBranch: 'Thêm chi nhánh',
      code: 'Mã', name: 'Tên', taxCode: 'Mã số thuế', branchTax: 'MST chi nhánh (tuỳ chọn)', line: 'Địa chỉ', district: 'Quận/huyện', province: 'Tỉnh/thành', entity: 'Pháp nhân', default: 'Mặc định', head: 'Trụ sở', stopped: 'Đã ngừng', stop: 'Ngừng dùng', resume: 'Dùng lại',
      created: 'Đã thêm', saved: 'Đã lưu', noBranches: 'Chưa có chi nhánh',
    },
  },
};
const en = {
  books: {
    nav: { bank: 'Bank reconciliation', fx: 'Exchange rates', org: 'Entities and branches' },
    bank: {
      title: 'Bank reconciliation', subtitle: 'Import a CSV statement and match each line with a receipt or invoice. A match is undone with a reversing row, never deleted.', addAccount: 'Add account', importStatement: 'Import statement',
      bankCode: 'Bank code', bankName: 'Bank name', accountNo: 'Account number', accountName: 'Account holder', gl: 'Ledger account (112…)', currency: 'Currency', isDefault: 'Default account', stop: 'Stop using', resume: 'Resume', openLines: '{n} lines unmatched', allMatched: 'All matched',
      noAccounts: 'No bank account yet', noAccountsText: 'Add an account to import statements.', statements: 'Statements', noStatements: 'No statements yet', period: 'Period', linesMatched: '{m}/{n} lines matched', open: 'Open',
      file: 'Statement file (CSV)', pick: 'Choose file', opening: 'Opening balance', closing: 'Closing balance', suggested: 'From the file: {v}', from: 'From', to: 'To', rowsRead: '{n} rows read', cantMap: 'Could not find: {cols}. Needs a date, a description and an amount (or debit + credit) column.', cols: { date: 'date', description: 'description', amount: 'amount' },
      imported: 'Statement imported', back: 'Back to list', date: 'Date', desc: 'Description', amount: 'Amount', status: 'Status', matched: 'Matched', partial: 'Partly matched', unmatched: 'Unmatched', match: 'Match',
      suggestions: 'Suggestions', noSuggestions: 'No suggestion (check receipts or invoices)', outgoing: 'Money out: match with a journal entry in the journal', matchReceipt: 'Match receipt', makeReceipt: 'Create receipt', score: 'score {n}', receipt: 'Receipt', invoice: 'Invoice',
      done: 'Matched', current: 'Matched with', undo: 'Undo', undoReason: 'Reason', undone: 'Match undone', ref: 'Bank ref', saved: 'Saved',
    },
    fx: {
      title: 'Exchange rates', subtitle: 'Bank rates are fetched daily; the chief accountant can enter one by hand with a reason (old rows are never edited). On the same day a manual rate wins.', currency: 'Currency', date: 'Date', kind: 'Type', rate: 'Rate', source: 'Source', reason: 'Reason',
      kinds: { buy_cash: 'Buy cash', buy_transfer: 'Buy transfer', sell: 'Sell' }, manual: 'Manual', bank: 'Bank (VCB)', add: 'Enter a rate', created: 'Rate added', all: 'All currencies',
      empty: 'No rates yet', log: 'Fetch log', noLog: 'No fetch yet', ok: 'OK', error: 'Error', rows: '{n} rows', tabRates: 'Rates', tabLog: 'Fetch log',
    },
    org: {
      title: 'Entities and branches', subtitle: 'Every document belongs to a legal entity and, if any, a branch. A dependent branch has a tax code like the entity’s tax code-NNN.', entities: 'Legal entities', branches: 'Branches', addEntity: 'Add entity', addBranch: 'Add branch',
      code: 'Code', name: 'Name', taxCode: 'Tax code', branchTax: 'Branch tax code (optional)', line: 'Address', district: 'District', province: 'Province', entity: 'Legal entity', default: 'Default', head: 'Head office', stopped: 'Stopped', stop: 'Stop using', resume: 'Resume',
      created: 'Added', saved: 'Saved', noBranches: 'No branches yet',
    },
  },
};
addMessages({ vi, en });
export default { vi, en };
