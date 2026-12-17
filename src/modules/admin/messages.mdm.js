// Dictionaries of the master data page and the extra segregation-of-duties rules (Vietnamese and English).
import { addMessages } from '../../platform/i18n';

const vi = {
  adminAccess: { rule: { vendor: 'Tạo nhà cung cấp và lập thanh toán', grn: 'Nhập kho (GRN) và lập khoản phải trả', price: 'Tạo đơn bán và sửa bảng giá', hrghost: 'Tạo nhân viên mới và tính lương' } },
  mdm: {
    nav: 'Dữ liệu chủ', title: 'Chất lượng dữ liệu chủ', subtitle: 'Mã số thuế và mã hàng không được trùng, tên gọi phải theo quy tắc. Kiểm tra trước khi tạo mới.',
    kDup: 'Trùng mã', kTax: 'MST cần xem lại', kSimilar: 'Tên gần giống', checkTitle: 'Kiểm tra trước khi tạo', kind: 'Loại', partner: 'Khách hàng / nhà cung cấp', item: 'Hàng hóa / dịch vụ', name: 'Tên', taxCode: 'Mã số thuế', code: 'Mã hàng (SKU)',
    canCreate: 'Được tạo', blocked: 'Không được tạo', naming: 'Quy tắc đặt mã hàng: 2-4 chữ cái, gạch nối, rồi chữ hoặc số (ví dụ GW-G2). Mã số thuế: 10 số, hoặc 10 số kèm chi nhánh 3 số.',
    issues: 'Vấn đề trong dữ liệu chủ', none: 'Dữ liệu chủ sạch.', type: 'Loại', key: 'Khóa', records: 'Bản ghi',
    rule: { taxFormat: 'Mã số thuế sai định dạng.', taxMissing: 'Thiếu mã số thuế.', taxChecksum: 'Chữ số kiểm tra của mã số thuế không khớp, hãy kiểm tra lại.', taxDup: 'Trùng mã số thuế với {with}.', codeDup: 'Trùng mã hàng với {with}.', naming: 'Mã hàng chưa theo quy tắc đặt mã.', nameSimilar: 'Tên gần giống {with}, có thể là bản ghi trùng.' },
    type_: { taxDup: 'Trùng MST', codeDup: 'Trùng mã hàng', taxFormat: 'MST sai định dạng', taxMissing: 'Thiếu MST', taxChecksum: 'MST sai chữ số kiểm tra', nameSimilar: 'Tên gần giống' },
  },
};
const en = {
  adminAccess: { rule: { vendor: 'Create vendors and make payments', grn: 'Receive goods (GRN) and book payables', price: 'Create sales orders and edit the price list', hrghost: 'Create employees and run payroll' } },
  mdm: {
    nav: 'Master data', title: 'Master data quality', subtitle: 'Tax IDs and item codes must be unique and names must follow the rules. Check before creating.',
    kDup: 'Duplicate codes', kTax: 'Tax IDs to review', kSimilar: 'Similar names', checkTitle: 'Check before creating', kind: 'Kind', partner: 'Customer / supplier', item: 'Item / service', name: 'Name', taxCode: 'Tax ID', code: 'Item code (SKU)',
    canCreate: 'Can be created', blocked: 'Cannot be created', naming: 'Item code rule: 2-4 letters, a dash, then letters or digits (for example GW-G2). Tax ID: 10 digits, or 10 digits plus a 3-digit branch.',
    issues: 'Master data issues', none: 'Master data is clean.', type: 'Type', key: 'Key', records: 'Records',
    rule: { taxFormat: 'The Tax ID has the wrong format.', taxMissing: 'The Tax ID is missing.', taxChecksum: 'The Tax ID check digit does not match, please verify it.', taxDup: 'Same Tax ID as {with}.', codeDup: 'Same item code as {with}.', naming: 'The item code does not follow the naming rule.', nameSimilar: 'The name is close to {with}, it may be a duplicate.' },
    type_: { taxDup: 'Duplicate Tax ID', codeDup: 'Duplicate item code', taxFormat: 'Bad Tax ID format', taxMissing: 'Missing Tax ID', taxChecksum: 'Tax ID check digit', nameSimilar: 'Similar name' },
  },
};
addMessages({ vi, en });
export default { vi, en };
