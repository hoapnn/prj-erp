// Dictionaries of the e-invoice inbox, tax rates and Import Center screens (Vietnamese and English).
import { addMessages } from '../i18n';

const vi = {
  books: {
    saved: 'Đã lưu',
    nav: { einvoice: 'Hoá đơn điện tử', taxRates: 'Thuế suất', imports: 'Trung tâm nhập liệu' },
    einv: {
      title: 'Hoá đơn điện tử', subtitle: 'Mọi lần gửi hoá đơn tới cơ quan thuế qua nhà cung cấp. Lỗi gửi không mất hoá đơn: thử lại sẽ tạo lần gửi mới.',
      tab: { all: 'Tất cả', queued: 'Đang chờ', issued: 'Đã cấp mã', failed: 'Lỗi', replaced: 'Đã thay thế', drafts: 'Điều chỉnh nháp', notices: 'Thông báo sai sót', settings: 'Nhà cung cấp' },
      status: { queued: 'Đang chờ', sent: 'Đã gửi', issued: 'Đã cấp mã', rejected: 'Bị từ chối', failed: 'Lỗi', cancelled: 'Đã huỷ' },
      kind: { original: 'Gốc', replace: 'Thay thế', adjust_up: 'Điều chỉnh tăng', adjust_down: 'Điều chỉnh giảm', adjust_info: 'Điều chỉnh thông tin' },
      action: { cancel: 'Huỷ', adjust: 'Điều chỉnh', replace: 'Thay thế', explain: 'Giải trình' },
      purpose: { sale: 'Bán hàng', pos: 'Bán lẻ (POS)', other: 'Khác' },
      empty: 'Chưa có lần gửi nào', emptyText: 'Phát hành hoá đơn bán hàng, hệ thống sẽ xếp hàng gửi cho nhà cung cấp.', legalNo: 'Số', of: 'thay cho {number}',
      runNow: 'Gửi ngay', retry: 'Gửi lại', retried: 'Đã tạo lần gửi mới', processed: 'Đã xử lý', successor: 'Thay thế / điều chỉnh', open: 'Mở',
      noDrafts: 'Không có hoá đơn điều chỉnh nháp', noDraftsText: 'Hoá đơn thay thế hoặc điều chỉnh chưa phát hành hiện ở đây.', noNotices: 'Chưa có thông báo sai sót (mẫu 04/SS-HĐĐT)', draftNotice: 'Nháp',
      noticeHint: 'Thông báo hoá đơn có sai sót gửi cơ quan thuế, lập tự động khi huỷ hoặc điều chỉnh hoá đơn đã cấp mã.',
      settingsHint: 'Có thể cấu hình nhiều nhà cung cấp, mỗi cấu hình một mẫu số và ký hiệu. Cấu hình mặc định được dùng khi phát hành.', addConfig: 'Thêm cấu hình', default: 'Mặc định',
      noConfig: 'Chưa có cấu hình', noConfigText: 'Thêm nhà cung cấp hoá đơn điện tử để bắt đầu gửi.', provider: 'Nhà cung cấp', template: 'Mẫu số', templateHint: 'Ký hiệu mẫu hoá đơn, ví dụ 1', series: 'Ký hiệu', seriesHint: 'Ví dụ C26TAA', purposeLabel: 'Mục đích',
    },
    succ: {
      title: 'Hoá đơn thay thế / điều chỉnh', subtitle: 'Hoá đơn đã cấp mã không sửa: lập hoá đơn thay thế hoặc điều chỉnh, phát hành xong hoá đơn gốc được cấn trừ.', original: 'Hoá đơn gốc', kind: 'Hình thức', reason: 'Lý do (ghi trên hoá đơn)', lines: 'Dòng hàng', addLine: 'Thêm dòng', removeLine: 'Bỏ dòng',
      kinds: { replace: 'Thay thế (lập lại toàn bộ)', adjust_up: 'Điều chỉnh tăng', adjust_down: 'Điều chỉnh giảm', adjust_info: 'Điều chỉnh thông tin (không đổi tiền)' },
      hintReplace: 'Mặc định chép dòng của hoá đơn gốc; để trống dòng để dùng nguyên.', hintAdjust: 'Nhập phần chênh lệch (số dương); chiều tăng/giảm theo hình thức đã chọn.', name: 'Tên hàng', unit: 'ĐVT', qty: 'SL', price: 'Đơn giá', vat: 'Thuế',
      create: 'Tạo nháp', created: 'Đã tạo nháp', issue: 'Phát hành', issued: 'Đã phát hành', draft: 'Nháp {number}', pickInvoice: 'Chọn hoá đơn ở Hoá đơn điện tử để thay thế hoặc điều chỉnh.', back: 'Về hoá đơn điện tử', total: 'Tổng', needLines: 'Cần ít nhất một dòng',
    },
    tax: {
      title: 'Thuế suất', subtitle: 'Thuế suất có hiệu lực theo ngày. Danh mục chung theo pháp luật; tổ chức có thể thêm thuế suất riêng. Không sửa tỷ lệ: đóng hiệu lực rồi thêm dòng mới.', new: 'Thêm thuế suất', code: 'Mã', kind: 'Loại thuế', name: 'Tên', rate: 'Thuế suất (%)', validFrom: 'Hiệu lực từ', validTo: 'Đến ngày', legalRef: 'Căn cứ pháp lý',
      shared: 'Danh mục chung', own: 'Của tổ chức', active: 'Đang hiệu lực', ended: 'Hết hiệu lực', close: 'Đóng hiệu lực', closeAt: 'Đóng từ ngày', created: 'Đã thêm thuế suất', closed: 'Đã đóng hiệu lực', empty: 'Chưa có thuế suất', onlyActive: 'Đang hiệu lực', all: 'Tất cả',
      kinds: { vat: 'GTGT', sct: 'Tiêu thụ đặc biệt', env: 'Bảo vệ môi trường', fct: 'Nhà thầu nước ngoài', pit: 'TNCN', other: 'Khác' },
    },
    import: {
      title: 'Trung tâm nhập liệu', subtitle: 'Nhập đối tác, hàng hoá và số dư đầu kỳ từ tệp CSV. Kiểm tra trước, chạy thử rồi mới ghi. Nhập lại cùng dữ liệu không tạo trùng.', new: 'Nhập mới', history: 'Lô gần đây', noHistory: 'Chưa có lô nào',
      step: { type: 'Loại dữ liệu', file: 'Tệp', check: 'Kiểm tra', confirm: 'Xác nhận', done: 'Kết quả' }, kind: { partner: 'Đối tác', product: 'Hàng hoá', opening: 'Số dư đầu kỳ' },
      source: 'Nguồn tệp', template: 'Tải tệp mẫu', pickFile: 'Chọn tệp CSV', readErrors: 'Tệp có {n} lỗi, sửa rồi chọn lại', rowsRead: 'Đã đọc {n} dòng', empty: 'Tệp không có dữ liệu', validate: 'Kiểm tra', validating: 'Đang kiểm tra…',
      ok: 'Hợp lệ', error: 'Lỗi', skipped: 'Bỏ qua (đã nhập)', line: 'Dòng {n}', dry: 'Chạy thử', dryDone: 'Chạy thử xong: {n} dòng sẽ được ghi, chưa lưu gì', dryFail: 'Chạy thử báo lỗi: {msg}', commit: 'Ghi thật', committed: 'Đã nhập {n} dòng',
      failed: 'Dòng lỗi: {n}', batch: 'Lô', back: 'Quay lại', again: 'Nhập tiếp', needFix: 'Còn dòng lỗi: sửa tệp rồi nhập lại. Dòng hợp lệ vẫn ghi được.', status: { uploaded: 'Đã tải', validated: 'Đã kiểm tra', committed: 'Đã ghi', cancelled: 'Đã huỷ' },
    },
  },
};
const en = {
  books: {
    saved: 'Saved',
    nav: { einvoice: 'E-invoices', taxRates: 'Tax rates', imports: 'Import Center' },
    einv: {
      title: 'E-invoices', subtitle: 'Every submission of an invoice to the tax authority through a provider. A failed send never loses the invoice: retry creates a new submission.',
      tab: { all: 'All', queued: 'Queued', issued: 'Issued', failed: 'Failed', replaced: 'Replaced', drafts: 'Draft adjustments', notices: 'Error notices', settings: 'Providers' },
      status: { queued: 'Queued', sent: 'Sent', issued: 'Issued', rejected: 'Rejected', failed: 'Failed', cancelled: 'Cancelled' },
      kind: { original: 'Original', replace: 'Replacement', adjust_up: 'Adjust up', adjust_down: 'Adjust down', adjust_info: 'Info adjustment' },
      action: { cancel: 'Cancel', adjust: 'Adjust', replace: 'Replace', explain: 'Explain' },
      purpose: { sale: 'Sales', pos: 'Retail (POS)', other: 'Other' },
      empty: 'No submissions yet', emptyText: 'Issue a sales invoice and it is queued for the provider.', legalNo: 'No.', of: 'replaces {number}',
      runNow: 'Send now', retry: 'Retry', retried: 'New submission created', processed: 'Processed', successor: 'Replace / adjust', open: 'Open',
      noDrafts: 'No draft adjustments', noDraftsText: 'Unissued replacement or adjustment invoices show here.', noNotices: 'No error notices yet (form 04/SS-HĐĐT)', draftNotice: 'Draft',
      noticeHint: 'Notices of invoice errors sent to the tax authority, created when an issued invoice is cancelled or adjusted.',
      settingsHint: 'Several providers can be set up, each with a template and series. The default config is used when issuing.', addConfig: 'Add config', default: 'Default',
      noConfig: 'No config yet', noConfigText: 'Add an e-invoice provider to start sending.', provider: 'Provider', template: 'Template', templateHint: 'Invoice template code, e.g. 1', series: 'Series', seriesHint: 'e.g. C26TAA', purposeLabel: 'Purpose',
    },
    succ: {
      title: 'Replacement / adjustment invoice', subtitle: 'An issued invoice is never edited: create a replacement or adjustment. Once issued, the original is offset.', original: 'Original invoice', kind: 'Type', reason: 'Reason (printed on the invoice)', lines: 'Lines', addLine: 'Add line', removeLine: 'Remove line',
      kinds: { replace: 'Replacement (reissue in full)', adjust_up: 'Adjust up', adjust_down: 'Adjust down', adjust_info: 'Info adjustment (no money change)' },
      hintReplace: 'Defaults to a copy of the original lines; leave the lines empty to use them as they are.', hintAdjust: 'Enter the difference (positive); the sign follows the chosen type.', name: 'Item', unit: 'Unit', qty: 'Qty', price: 'Unit price', vat: 'VAT',
      create: 'Create draft', created: 'Draft created', issue: 'Issue', issued: 'Issued', draft: 'Draft {number}', pickInvoice: 'Pick an invoice in E-invoices to replace or adjust it.', back: 'Back to e-invoices', total: 'Total', needLines: 'At least one line is needed',
    },
    tax: {
      title: 'Tax rates', subtitle: 'Rates are effective-dated. The shared list follows the law; an organization can add its own. A rate is never edited: close it and add a new row.', new: 'Add tax rate', code: 'Code', kind: 'Tax type', name: 'Name', rate: 'Rate (%)', validFrom: 'Valid from', validTo: 'Valid to', legalRef: 'Legal reference',
      shared: 'Shared list', own: 'Own', active: 'In effect', ended: 'Ended', close: 'End validity', closeAt: 'End on', created: 'Tax rate added', closed: 'Validity ended', empty: 'No tax rates', onlyActive: 'In effect', all: 'All',
      kinds: { vat: 'VAT', sct: 'Special consumption', env: 'Environmental', fct: 'Foreign contractor', pit: 'PIT', other: 'Other' },
    },
    import: {
      title: 'Import Center', subtitle: 'Import partners, products and opening balances from CSV. Check first, dry-run, then commit. Re-importing the same data never duplicates it.', new: 'New import', history: 'Recent batches', noHistory: 'No batches yet',
      step: { type: 'Data type', file: 'File', check: 'Check', confirm: 'Confirm', done: 'Result' }, kind: { partner: 'Partners', product: 'Products', opening: 'Opening balances' },
      source: 'File source', template: 'Download template', pickFile: 'Choose a CSV file', readErrors: 'The file has {n} errors; fix and choose again', rowsRead: '{n} rows read', empty: 'The file has no data', validate: 'Check', validating: 'Checking…',
      ok: 'Valid', error: 'Error', skipped: 'Skipped (already imported)', line: 'Line {n}', dry: 'Dry run', dryDone: 'Dry run done: {n} rows would be written, nothing saved', dryFail: 'Dry run reports: {msg}', commit: 'Commit', committed: '{n} rows imported',
      failed: 'Failed rows: {n}', batch: 'Batch', back: 'Back', again: 'Import more', needFix: 'Some rows have errors: fix the file and import again. Valid rows can still be committed.', status: { uploaded: 'Uploaded', validated: 'Checked', committed: 'Committed', cancelled: 'Cancelled' },
    },
  },
};
addMessages({ vi, en });
export default { vi, en };
