// Dictionaries of the asset maintenance tab (Vietnamese and English).
import { addMessages } from '../i18n';

const vi = {
  maint: {
    tab: 'Bảo trì', schedule: 'Lập lịch bảo trì', empty: 'Chưa có phiếu bảo trì', asset: 'Tài sản', type: 'Loại', date: 'Ngày', vendor: 'Đơn vị thực hiện', note: 'Ghi chú',
    types: { preventive: 'Định kỳ', repair: 'Sửa chữa', warranty: 'Bảo hành', inspection: 'Kiểm tra' },
    status: { scheduled: 'Đã lên lịch', in_progress: 'Đang làm', done: 'Hoàn thành', cancelled: 'Đã huỷ' },
    filter: { open: 'Chưa xong', due: 'Sắp đến hạn', done: 'Đã xong', all: 'Tất cả' },
    overdue: 'Quá hạn', start: 'Bắt đầu', complete: 'Hoàn thành', cancel: 'Huỷ phiếu', cost: 'Chi phí (chưa thuế)', vat: 'Thuế GTGT', source: 'Thanh toán', next: 'Hẹn lần sau',
    completeHint: 'Có chi phí thì ghi sổ: Nợ chi phí dịch vụ mua ngoài (+ thuế) / Có phải trả, tiền gửi hoặc tiền mặt.',
    scheduled_ok: 'Đã lập lịch bảo trì', started_ok: 'Đã bắt đầu', done_ok: 'Đã hoàn thành bảo trì', cancelled_ok: 'Đã huỷ phiếu', costLine: 'Chi phí',
  },
};
const en = {
  maint: {
    tab: 'Maintenance', schedule: 'Schedule maintenance', empty: 'No maintenance yet', asset: 'Asset', type: 'Type', date: 'Date', vendor: 'Done by', note: 'Note',
    types: { preventive: 'Preventive', repair: 'Repair', warranty: 'Warranty', inspection: 'Inspection' },
    status: { scheduled: 'Scheduled', in_progress: 'In progress', done: 'Done', cancelled: 'Cancelled' },
    filter: { open: 'Open', due: 'Due soon', done: 'Done', all: 'All' },
    overdue: 'Overdue', start: 'Start', complete: 'Complete', cancel: 'Cancel', cost: 'Cost (before tax)', vat: 'VAT', source: 'Paid by', next: 'Next visit',
    completeHint: 'A cost is posted: outsourced service expense (+ VAT) / payable, bank or cash.',
    scheduled_ok: 'Maintenance scheduled', started_ok: 'Started', done_ok: 'Maintenance completed', cancelled_ok: 'Cancelled', costLine: 'Cost',
  },
};
addMessages({ vi, en });
