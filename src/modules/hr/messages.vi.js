// Bản dịch tiếng Việt của phân hệ Nhân sự
export default {
  hr: {
    name: 'Nhân sự',
    nav: { dashboard: 'Tổng quan', employees: 'Nhân viên', leave: 'Nghỉ phép', attendance: 'Chấm công', payroll: 'Bảng lương' },
    search: 'Tìm nhân viên…',
    requestLeave: 'Xin nghỉ phép',
    contract: { indefinite: 'Không xác định thời hạn', fixed: 'Xác định thời hạn', probation: 'Thử việc' },
    leaveType: { annual: 'Nghỉ phép năm', sick: 'Nghỉ ốm', unpaid: 'Nghỉ không lương', wedding: 'Nghỉ cưới', bereavement: 'Nghỉ tang', maternity: 'Nghỉ thai sản' },
    leaveStatus: { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Bị từ chối', cancelled: 'Đã huỷ' },
    runStatus: { draft: 'Nháp', pending: 'Chờ duyệt', approved: 'Đã duyệt', paid: 'Đã chi trả' },
    dashboard: {
      eyebrow: 'Nhân sự', title: 'Tổng quan nhân sự', subtitle: 'Đội ngũ có {count} người. {out} người vắng mặt hôm nay.',
      kPeople: 'Nhân sự', kOut: 'Vắng hôm nay', kWaiting: 'Chờ bạn', kRenew: 'Hợp đồng cần gia hạn', kBalance: 'Ngày phép còn lại',
      approve: 'Cần bạn duyệt', approveSub: 'Đơn nghỉ phép và bảng lương', approveEmpty: 'Không có gì chờ bạn.', review: 'Xem xét',
      outSoon: 'Vắng mặt trong 2 tuần tới', outEmpty: 'Không ai vắng mặt.', today: 'Hôm nay',
      renew: 'Hợp đồng sắp hết hạn', renewEmpty: 'Không có hợp đồng xác định thời hạn nào hết trong 75 ngày tới.',
      payroll: 'Bảng lương gần nhất', hires: 'Nhân sự mới, 90 ngày qua', hiresEmpty: 'Không có nhân sự mới.',
    },
    employees: {
      eyebrow: 'Nhân sự', title: 'Nhân viên', subtitle: '{count} người', all: 'Tất cả', empty: 'Không có ai phù hợp',
      col: { code: 'Mã', name: 'Nhân viên', department: 'Phòng ban', manager: 'Quản lý', contract: 'Hợp đồng', joined: 'Ngày vào' },
    },
    emp: {
      department: 'Phòng ban', manager: 'Quản lý', email: 'Email công việc', location: 'Nơi làm việc', joined: 'Ngày vào', years: '{n} năm', contractEnd: 'Hợp đồng hết hạn',
      annualLeft: 'Phép năm còn lại', annualUsed: 'Phép năm đã dùng', sickUsed: 'Ngày nghỉ ốm',
      salary: 'Lương cơ bản (VND / tháng)', allowance: 'Phụ cấp (VND / tháng)', dependents: 'Người phụ thuộc đã đăng ký', bank: 'Ngân hàng', taxCode: 'Mã số thuế cá nhân', contract: 'Loại hợp đồng',
      insurance: 'Bảo hiểm xã hội', siBookNo: 'Số sổ BHXH', siSalary: 'Mức lương đóng BHXH (VND / tháng)', siSameAsBase: 'Bằng lương cơ bản', siRegisteredAt: 'Ngày đăng ký', hiCardNo: 'Số thẻ BHYT', siPlace: 'Nơi khám chữa bệnh ban đầu',
    },
    leave: {
      eyebrow: 'Nhân sự', title: 'Nghỉ phép', subtitle: '{count} đơn đang chờ',
      left: 'Phép năm còn lại', used: 'Đã nghỉ năm nay', pending: 'Chờ duyệt', sick: 'Ngày nghỉ ốm', of: 'trên {total}', days: 'ngày', mine: 'Của tôi', empty: 'Không có đơn nghỉ phép nào',
      nDays: '{count} ngày', halfDay: 'nửa ngày', note: 'Ghi chú (không bắt buộc)', approve: 'Duyệt', reject: 'Từ chối', cancel: 'Huỷ đơn',
      type: 'Loại nghỉ', from: 'Từ ngày', to: 'Đến ngày', reason: 'Lý do', half: 'Nửa ngày', send: 'Gửi duyệt', balanceLine: 'Còn {left} / {total} ngày phép năm',
      counted: 'Tính là {days} ngày làm việc. Không tính cuối tuần và ngày lễ.',
      noDays: 'Chọn ít nhất một ngày làm việc.', clash: 'Bạn đã có đơn nghỉ trùng một số ngày này.', overBalance: 'Nhiều hơn {left} ngày phép năm bạn còn.', overLimit: 'Loại nghỉ này tối đa {limit} ngày.',
    },
    attendance: {
      eyebrow: 'Nhân sự', title: 'Chấm công', subtitle: '{month}. Đi muộn là check-in sau 09:00.', today: 'Hôm nay', notIn: 'Bạn chưa check-in.', in: 'Đã check-in lúc {time}.', done: 'Đã làm {from} – {to}.',
      checkIn: 'Check-in', checkOut: 'Check-out', worked: 'Ngày đi làm', lateDays: 'Đi muộn', leaveDays: 'Nghỉ phép', absent: 'Vắng', month: 'Tháng',
      legend: { ok: 'Đúng giờ', late: 'Đi muộn', leave: 'Nghỉ phép', absent: 'Không có dữ liệu' },
    },
    payroll: {
      eyebrow: 'Nhân sự', title: 'Bảng lương', subtitle: 'Bảng lương hằng tháng có bảo hiểm xã hội và thuế thu nhập cá nhân.', mine: 'Phiếu lương của tôi', mineSub: 'Có sau khi bảng lương được duyệt.', noSlips: 'Chưa có phiếu lương',
      empty: 'Chưa có bảng lương', newRun: 'Lập lương {month}', people: '{count} người', allRuns: 'Mọi bảng lương',
      recalc: 'Tính lại', submit: 'Gửi duyệt', markPaid: 'Đánh dấu đã chi trả', export: 'Xuất CSV', exportInsurance: 'Kê khai BHXH (CSV)', exportPit: 'Kê khai thuế TNCN (CSV)', waiting: 'Chờ ban giám đốc duyệt.', paidOn: 'Đã chi trả ngày {date}.',
      gross: 'Tổng thu nhập', deductions: 'Bảo hiểm và thuế', net: 'Thực lĩnh', cost: 'Chi phí doanh nghiệp', days: 'Ngày công hưởng lương', insurance: 'Bảo hiểm', tax: 'Thuế TNCN',
    },
    slip: {
      title: 'Phiếu lương', salary: 'Lương ({paid} / {std} ngày)', allowance: 'Phụ cấp', gross: 'Tổng thu nhập', bhxh: 'BHXH (8%)', bhyt: 'BHYT (1,5%)', bhtn: 'BHTN (1%)',
      deduction: 'Giảm trừ gia cảnh (bản thân + {dep} người phụ thuộc)', taxable: 'Thu nhập tính thuế', tax: 'Thuế thu nhập cá nhân', net: 'Thực lĩnh', print: 'In', employer: 'Ngoài ra công ty đóng thêm {amount} bảo hiểm.',
    },
    rules: {
      title: 'Quy tắc tính lương', hint: 'Năm tính thuế 2026. Do luật quy định, hãy kiểm tra khi có nghị định mới.', stdDays: 'Ngày công chuẩn mỗi tháng', self: 'Giảm trừ bản thân', dependent: 'Giảm trừ mỗi người phụ thuộc', capSi: 'Trần đóng BHXH / BHYT', capUi: 'Trần đóng BHTN',
      employee: 'Người lao động', employer: 'Doanh nghiệp', brackets: 'Biểu thuế TNCN (thu nhập tính thuế theo tháng)', upTo: 'Đến', above: 'Trên', rate: 'Thuế suất %',
    },
  },
};
