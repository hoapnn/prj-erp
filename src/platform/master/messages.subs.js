// Dictionaries of the asset subscriptions tab (Vietnamese and English).
import { addMessages } from '../i18n';

const vi = {
  subs: {
    new: 'Thêm thuê bao', empty: 'Chưa có thuê bao', name: 'Tên thuê bao', vendor: 'Nhà cung cấp', months: 'Số tháng mỗi kỳ', price: 'Giá mỗi kỳ (chưa thuế)', vat: 'Thuế GTGT', source: 'Thanh toán', start: 'Bắt đầu từ', autoRenew: 'Tự gia hạn',
    filter: { active: 'Đang chạy', due: 'Sắp hết kỳ', cancelled: 'Đã huỷ', all: 'Tất cả' },
    status: { active: 'Đang chạy', cancelled: 'Đã huỷ' }, term: 'Kỳ {n}', until: 'đến {date}', renew: 'Gia hạn', renewDue: 'Gia hạn các thuê bao đã hết kỳ', cancel: 'Huỷ gia hạn', auto: 'Tự gia hạn',
    hint: 'Mỗi kỳ trả tiền ghi Nợ 242 (+ thuế) / Có phải trả, tiền gửi hoặc tiền mặt, rồi phân bổ hàng tháng vào chi phí khi chạy phân bổ.',
    created_ok: 'Đã tạo thuê bao và ghi nhận kỳ đầu', renewed_ok: 'Đã gia hạn', cancelled_ok: 'Đã huỷ gia hạn', renewedN: 'Đã gia hạn {n} thuê bao', amortised: 'Đã phân bổ',
  },
};
const en = {
  subs: {
    new: 'Add subscription', empty: 'No subscriptions yet', name: 'Subscription name', vendor: 'Supplier', months: 'Months per term', price: 'Price per term (before tax)', vat: 'VAT', source: 'Payment', start: 'Starts on', autoRenew: 'Auto-renew',
    filter: { active: 'Active', due: 'Ending soon', cancelled: 'Cancelled', all: 'All' },
    status: { active: 'Active', cancelled: 'Cancelled' }, term: 'Term {n}', until: 'until {date}', renew: 'Renew', renewDue: 'Renew expired subscriptions', cancel: 'Stop renewing', auto: 'Auto-renew',
    hint: 'Each paid term posts Dr 242 (+ VAT) / Cr payable, bank or cash, then is expensed monthly when you run amortisation.',
    created_ok: 'Subscription created, first term posted', renewed_ok: 'Renewed', cancelled_ok: 'Renewal stopped', renewedN: 'Renewed {n} subscriptions', amortised: 'Amortised',
  },
};
addMessages({ vi, en });
