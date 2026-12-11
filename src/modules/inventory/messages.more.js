// Dictionaries of the Inventory report and list tools (Vietnamese and English).
import { addMessages } from '../../platform/i18n';

const vi = {
  inventory: {
    nav: { reports: 'Báo cáo' },
    export: { moves: 'Chứng từ kho', stock: 'Tồn kho' },
    voucher: { print: 'In phiếu', title: { receipt: 'Phiếu nhập kho', issue: 'Phiếu xuất kho', transfer: 'Phiếu chuyển kho', adjust: 'Phiếu điều chỉnh kiểm kê' }, warehouse: 'Kho', from: 'Kho đi', to: 'Kho đến', partner: 'Đối tác', ref: 'Tham chiếu', code: 'Mã', item: 'Hàng hoá', unit: 'ĐVT', qty: 'Số lượng', cost: 'Đơn giá', amount: 'Thành tiền', total: 'Tổng giá trị', preparedBy: 'Người lập', keeper: 'Thủ kho', receiver: 'Người nhận / giao', accountant: 'Kế toán' },
    movesTools: { number: 'Số chứng từ', type: 'Loại', date: 'Ngày', search: 'Tìm số chứng từ, đối tác, hàng hoá', status: 'Trạng thái', warehouse: 'Kho', lines: 'Số dòng', value: 'Giá trị' },
    reports: {
      eyebrow: 'Kho', title: 'Báo cáo kho', subtitle: 'Giá trị tồn, phân loại ABC, ngày tồn kho, hàng chậm luân chuyển và gợi ý đặt hàng. Chỉ tính chứng từ đã ghi sổ.',
      kValue: 'Giá trị tồn kho', kItems: 'Mặt hàng đang quản lý', kTurnover: 'Vòng quay kho', kSlow: 'Hàng chậm luân chuyển', kReorder: 'Cần bổ sung',
      itemsOut: '{n} hết hàng', perYear: 'vòng/năm, theo xuất 90 ngày', slowHint: 'Không xuất trong 90 ngày', lowHint: 'Dưới mức tồn tối thiểu',
      byCategory: 'Giá trị theo nhóm hàng', byWarehouse: 'Giá trị theo kho', skus: '{count} mặt hàng',
      abc: 'Phân loại ABC', abcHint: 'A: nhóm tạo 80% giá trị tồn đầu tiên, B: 15% tiếp theo, C: phần còn lại', abcSummary: 'Nhóm A chiếm {share}% giá trị tồn kho', class: 'Nhóm',
      flow: 'Nhập và xuất theo tháng', flowHint: 'Giá trị chứng từ đã ghi sổ, 12 tháng', receipts: 'Nhập', issues: 'Xuất',
      topIssued: 'Xuất nhiều nhất', topIssuedHint: '90 ngày gần đây, theo số lượng',
      reorder: 'Gợi ý bổ sung', reorderHint: 'Đưa về gấp đôi mức tồn tối thiểu', noReorder: 'Chưa có mặt hàng nào dưới mức tồn tối thiểu.', suggest: 'Nên đặt', createRequest: 'Mở đề nghị mua',
      slowTitle: 'Hàng chậm luân chuyển', noSlow: 'Không có hàng chậm luân chuyển.', lastIssue: 'Xuất gần nhất', never: 'Chưa từng xuất', cover: 'Đủ dùng', coverDays: '{n} ngày', onHand: 'Tồn', reorderLevel: 'Tồn tối thiểu', value: 'Giá trị',
      stockLevels: 'Tồn kho chi tiết',
    },
  },
};
const en = {
  inventory: {
    nav: { reports: 'Reports' },
    export: { moves: 'Stock documents', stock: 'Stock levels' },
    voucher: { print: 'Print voucher', title: { receipt: 'Goods receipt note', issue: 'Goods issue note', transfer: 'Stock transfer note', adjust: 'Stock count adjustment' }, warehouse: 'Warehouse', from: 'From warehouse', to: 'To warehouse', partner: 'Partner', ref: 'Reference', code: 'Code', item: 'Item', unit: 'Unit', qty: 'Quantity', cost: 'Unit cost', amount: 'Amount', total: 'Total value', preparedBy: 'Prepared by', keeper: 'Storekeeper', receiver: 'Received / handed by', accountant: 'Accountant' },
    movesTools: { number: 'Number', type: 'Type', date: 'Date', search: 'Search number, partner, item', status: 'Status', warehouse: 'Warehouse', lines: 'Lines', value: 'Value' },
    reports: {
      eyebrow: 'Inventory', title: 'Inventory reports', subtitle: 'Stock value, ABC classes, days of cover, slow stock and reorder suggestions. Posted documents only.',
      kValue: 'Stock value', kItems: 'Active items', kTurnover: 'Stock turnover', kSlow: 'Slow stock', kReorder: 'To reorder',
      itemsOut: '{n} out of stock', perYear: 'turns a year, on 90-day issues', slowHint: 'No issue in 90 days', lowHint: 'Below the reorder level',
      byCategory: 'Value by category', byWarehouse: 'Value by warehouse', skus: '{count} items',
      abc: 'ABC classes', abcHint: 'A: the items making the first 80% of stock value, B: the next 15%, C: the rest', abcSummary: 'Class A holds {share}% of stock value', class: 'Class',
      flow: 'Receipts and issues by month', flowHint: 'Value of posted documents, 12 months', receipts: 'Receipts', issues: 'Issues',
      topIssued: 'Most issued', topIssuedHint: 'Last 90 days, by quantity',
      reorder: 'Reorder suggestions', reorderHint: 'Bring each item back to twice its reorder level', noReorder: 'No item is below its reorder level.', suggest: 'Order', createRequest: 'Open purchase request',
      slowTitle: 'Slow stock', noSlow: 'No slow stock.', lastIssue: 'Last issued', never: 'Never issued', cover: 'Cover', coverDays: '{n} days', onHand: 'On hand', reorderLevel: 'Reorder level', value: 'Value',
      stockLevels: 'Stock levels',
    },
  },
};
addMessages({ vi, en });
export default { vi, en };
