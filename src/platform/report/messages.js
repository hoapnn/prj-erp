// Dictionaries of the shared report kit (export button, ranges, sorting) in Vietnamese and English.
import { addMessages } from '../i18n';

const vi = {
  rk: {
    export: 'Xuất CSV', exported: 'Đã tải {file}', nothing: 'Không có dòng nào để xuất', sortBy: 'Sắp xếp theo {col}',
    range: { month: 'Tháng này', quarter: 'Quý này', year: 'Năm nay', '12m': '12 tháng', all: 'Tất cả' },
    col: { status: 'Trạng thái', currency: 'Tiền tệ', net: 'Chưa VAT', total: 'Tổng', vat: 'VAT' },
    other: 'Khác', total: 'Tổng', share: 'Tỷ trọng', noData: 'Chưa có dữ liệu trong khoảng này', print: 'In báo cáo', filter: 'Lọc nhanh…', save: 'Lưu', cancel: 'Hủy',
  },
};
const en = {
  rk: {
    export: 'Export CSV', exported: 'Downloaded {file}', nothing: 'No rows to export', sortBy: 'Sort by {col}',
    range: { month: 'This month', quarter: 'This quarter', year: 'This year', '12m': '12 months', all: 'All time' },
    col: { status: 'Status', currency: 'Currency', net: 'Before VAT', total: 'Total', vat: 'VAT' },
    other: 'Other', total: 'Total', share: 'Share', noData: 'No data in this range yet', print: 'Print report', filter: 'Quick filter…', save: 'Save', cancel: 'Cancel',
  },
};
addMessages({ vi, en });
export default { vi, en };
