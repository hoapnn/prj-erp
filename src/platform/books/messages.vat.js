// Dictionaries of the VAT data screen (Vietnamese and English).
import { addMessages } from '../i18n';

const vi = {
  vat: {
    nav: 'Dữ liệu kê khai VAT', title: 'Dữ liệu kê khai VAT', subtitle: 'Hoá đơn bán ra và mua vào của tháng để nhập vào phần mềm kê khai thuế. Đây là dữ liệu CSV, không phải tờ khai XML gửi cơ quan thuế.',
    period: 'Tháng', output: 'Bán ra', input: 'Mua vào', net: 'Chưa thuế', vat: 'Thuế GTGT', payable: 'Thuế phải nộp', refund: 'Còn được khấu trừ', export: 'Xuất CSV', empty: 'Không có chứng từ trong tháng này',
  },
};
const en = {
  vat: {
    nav: 'VAT declaration data', title: 'VAT declaration data', subtitle: 'Sales and purchase invoices of the month, ready to key into the tax software. This is CSV data, not the XML return sent to the tax office.',
    period: 'Month', output: 'Sales', input: 'Purchases', net: 'Before tax', vat: 'VAT', payable: 'VAT payable', refund: 'Still deductible', export: 'Export CSV', empty: 'No documents this month',
  },
};
addMessages({ vi, en });
