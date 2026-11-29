// Bản dịch tiếng Việt cho các màn hình CRM mới
import crmLeads from './messages.leads.vi';

export default {
  crmLeads,
  crm: {
    nav: { commission: 'Hoa hồng' },
    commission: {
      eyebrow: 'Báo cáo',
      title: 'Hoa hồng',
      subtitle: 'Tính trên tiền đã thu, chưa gồm VAT. Tỷ lệ chuẩn là {rate}%.',
      period: { month: 'Tháng này', quarter: 'Quý này', year: 'Năm nay' },
      kCollected: 'Đã thu (chưa VAT)', kCommission: 'Hoa hồng', kPayments: 'Lượt thu',
      byRep: 'Theo nhân viên', defaultRate: 'Tỷ lệ chuẩn', repRate: 'Tỷ lệ của {name}',
      collectedOf: '{amount} từ {count} lượt thu',
      payments: 'Các khoản đã thu', paymentsHint: 'Do Tài chính ghi nhận theo hoá đơn của nhân viên.',
      empty: 'Không có khoản thu nào trong kỳ này.',
      noFinance: 'Phân hệ Tài chính đang tắt với tổ chức này nên không có khoản thu mới. Danh sách hiện những gì đã nhận trước đó.',
    },
  },
};
