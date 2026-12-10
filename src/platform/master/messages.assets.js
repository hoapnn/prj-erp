// Dictionaries of the server-backed fixed assets screen (Vietnamese and English).
import { addMessages } from '../i18n';

const vi = {
  assetsrv: {
    posting: { none: 'Chưa lên sổ', acquired: 'Đã ghi nhận mua', opening: 'Số dư đầu kỳ' }, postingLabel: 'Ghi sổ',
    openAccumulated: 'Hao mòn luỹ kế đầu kỳ', openDate: 'Ngày số dư đầu kỳ', offsetAccount: 'Tài khoản vốn đầu kỳ (411…)', startPeriod: 'Bắt đầu khấu hao (YYYY-MM)', monthsLeft: 'Số tháng còn lại',
    openHint: 'Chỉ cho tài sản đang dùng khi chuyển sang hệ thống: điền hao mòn luỹ kế, ngày chốt, tài khoản vốn đầu kỳ, tháng bắt đầu khấu hao tiếp và số tháng còn lại.',
    acquire: 'Ghi nhận mua', acquireHint: 'Nợ nguyên giá (và thuế GTGT đầu vào) / Có phải trả người bán, tiền gửi hoặc tiền mặt. Chỉ một lần cho mỗi tài sản.', acquired: 'Đã ghi nhận mua',
    source: 'Nguồn thanh toán', sources: { payable: 'Mua chịu (331)', bank: 'Tiền gửi (112)', cash: 'Tiền mặt (111)' }, supplier: 'Nhà cung cấp (khi mua chịu)', vatIn: 'Thuế GTGT đầu vào',
    title: 'Tài sản cố định và công cụ', subtitle: 'Sổ tài sản, chạy khấu hao theo tháng, nhóm tài sản và thanh lý. Máy chủ tính kế hoạch và ghi sổ cái.',
    tab: { register: 'Sổ tài sản', runs: 'Chạy khấu hao', maintenance: 'Bảo trì', subscriptions: 'Thuê bao', categories: 'Nhóm tài sản' },
    status: { active: 'Đang dùng', disposed: 'Đã thanh lý' }, kind: { fixed: 'TSCĐ', tool: 'Công cụ dụng cụ' }, kindLabel: 'Loại',
    newAsset: 'Đăng ký tài sản', newHint: 'Khấu hao bắt đầu từ tháng sau ngày mua, theo số tháng mặc định của nhóm.', noAssets: 'Chưa có tài sản',
    category: 'Nhóm', cost: 'Nguyên giá', residual: 'Giá trị thanh lý', acquiredOn: 'Ngày mua', serial: 'Số seri', months: 'tháng', plan: 'Khấu hao từ', accumulated: 'Hao mòn luỹ kế', nbv: 'Giá trị còn lại',
    dispose: 'Thanh lý', disposeHint: 'Giá trị còn lại rời sổ; tiền thu và chi phí thanh lý được ghi nhận.', disposed: 'Đã thanh lý', disposal: 'Thanh lý', date: 'Ngày', methodLabel: 'Hình thức',
    method: { sale: 'Bán', scrap: 'Phế liệu', donation: 'Tặng', write_off: 'Xoá sổ' }, proceeds: 'Tiền thu', costs: 'Chi phí thanh lý', gain: 'Lãi (lỗ)',
    runHint: 'Chạy lần lượt từng tháng đã kết thúc, mỗi tháng một lần; mỗi lần ra một bút toán cho cả kỳ.', runPeriod: 'Chạy khấu hao kỳ', month: 'Tháng (YYYY-MM)', noRuns: 'Chưa chạy kỳ nào', runAssets: '{count} tài sản', runDone: 'Đã chạy khấu hao',
    newCategory: 'Thêm nhóm', noCategories: 'Chưa có nhóm tài sản', categoryHint: 'TSCĐ chọn tài khoản nguyên giá (211 hoặc 213); công cụ dụng cụ luôn dùng 242.', account: 'Tài khoản nguyên giá', accountHint: 'Ví dụ 211, 2111, 213', defaultMonths: 'Số tháng khấu hao mặc định',
  },
};
const en = {
  assetsrv: {
    posting: { none: 'Not on the ledger', acquired: 'Purchase recorded', opening: 'Opening balance' }, postingLabel: 'Ledger',
    openAccumulated: 'Opening accumulated depreciation', openDate: 'Opening balance date', offsetAccount: 'Opening equity account (411…)', startPeriod: 'Depreciation starts (YYYY-MM)', monthsLeft: 'Months left',
    openHint: 'Only for an asset already in use when moving to this system: enter accumulated depreciation, the cut-off date, the opening equity account, the next depreciation month and the months left.',
    acquire: 'Record purchase', acquireHint: 'Debit cost (and input VAT) / credit payables, bank or cash. Once per asset.', acquired: 'Purchase recorded',
    source: 'Paid from', sources: { payable: 'On credit (331)', bank: 'Bank (112)', cash: 'Cash (111)' }, supplier: 'Supplier (when on credit)', vatIn: 'Input VAT',
    title: 'Fixed assets and tools', subtitle: 'Asset register, monthly depreciation runs, categories and disposal. The server computes the plan and posts the ledger.',
    tab: { register: 'Register', runs: 'Depreciation runs', maintenance: 'Maintenance', subscriptions: 'Subscriptions', categories: 'Categories' },
    status: { active: 'In use', disposed: 'Disposed' }, kind: { fixed: 'Fixed asset', tool: 'Tool' }, kindLabel: 'Type',
    newAsset: 'Register asset', newHint: 'Depreciation starts the month after purchase, over the category default months.', noAssets: 'No assets yet',
    category: 'Category', cost: 'Cost', residual: 'Residual value', acquiredOn: 'Purchased on', serial: 'Serial no.', months: 'months', plan: 'Depreciates from', accumulated: 'Accumulated', nbv: 'Net book value',
    dispose: 'Dispose', disposeHint: 'Book value leaves the books; proceeds and disposal costs are recorded.', disposed: 'Disposed', disposal: 'Disposal', date: 'Date', methodLabel: 'Method',
    method: { sale: 'Sale', scrap: 'Scrap', donation: 'Donation', write_off: 'Write-off' }, proceeds: 'Proceeds', costs: 'Disposal costs', gain: 'Gain (loss)',
    runHint: 'Run finished months one after another, once each; every run posts one entry for the period.', runPeriod: 'Run depreciation', month: 'Month (YYYY-MM)', noRuns: 'No period run yet', runAssets: '{count} assets', runDone: 'Depreciation run posted',
    newCategory: 'New category', noCategories: 'No categories', categoryHint: 'Fixed assets pick the cost account (211 or 213); tools always use 242.', account: 'Cost account', accountHint: 'For example 211, 2111, 213', defaultMonths: 'Default depreciation months',
  },
};
addMessages({ vi, en });
export default { vi, en };
