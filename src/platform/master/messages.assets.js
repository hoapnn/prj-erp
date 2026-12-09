// Dictionaries of the server-backed fixed assets screen (Vietnamese and English).
import { addMessages } from '../i18n';

const vi = {
  assetsrv: {
    title: 'Tài sản cố định và công cụ', subtitle: 'Sổ tài sản, chạy khấu hao theo tháng, nhóm tài sản và thanh lý. Máy chủ tính kế hoạch và ghi sổ cái.',
    tab: { register: 'Sổ tài sản', runs: 'Chạy khấu hao', categories: 'Nhóm tài sản' },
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
    title: 'Fixed assets and tools', subtitle: 'Asset register, monthly depreciation runs, categories and disposal. The server computes the plan and posts the ledger.',
    tab: { register: 'Register', runs: 'Depreciation runs', categories: 'Categories' },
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
