// Dictionaries of the Access review page (Vietnamese and English).
import { addMessages } from '../../platform/i18n';

const vi = {
  adminAccess: {
    nav: 'Rà soát quyền truy cập', eyebrow: 'Quản trị', title: 'Rà soát quyền truy cập', subtitle: 'Ai làm được gì, ai chưa bật xác thực hai lớp, ai lâu không đăng nhập, số ghế so với licence và các cặp quyền cần tách biệt.',
    kPeople: 'Người dùng hoạt động', kNoMfa: 'Chưa bật MFA', kInactive: 'Lâu không đăng nhập', kSod: 'Xung đột phân quyền', kSeats: 'Phân hệ vượt licence', kAdmins: 'Quản trị viên',
    invitedSuspended: '{i} đã mời · {s} tạm dừng', privilegedN: '{n} người có quyền duyệt hoặc quản trị', over60: 'Hơn 60 ngày', peopleN: '{n} người', fix: 'Cần xử lý', ok: 'Ổn',
    sodTitle: 'Xung đột tách biệt nhiệm vụ', sodHint: 'Một người vừa lập vừa duyệt cùng loại chứng từ', noSod: 'Không có ai nắm cả hai quyền của một cặp cần tách biệt.',
    rule: { po: 'Lập và duyệt đơn mua hàng', request: 'Lập và duyệt đề nghị mua', payroll: 'Sửa và duyệt bảng lương', stock: 'Lập và duyệt chứng từ kho', journal: 'Lập và duyệt bút toán', billpay: 'Ghi hóa đơn mua và chi tiền' },
    mfaTitle: 'Chưa bật xác thực hai lớp', mfaHint: 'Người dùng đang hoạt động, ưu tiên người có quyền duyệt hoặc quản trị', noMfa: 'Mọi người dùng đang hoạt động đã bật MFA.', privileged: 'Có quyền cao',
    inactiveTitle: 'Lâu không đăng nhập', inactiveHint: 'Hơn 60 ngày, cân nhắc thu hồi quyền', noInactive: 'Không có tài khoản nào lâu không hoạt động.', daysN: '{n} ngày',
    seatsTitle: 'Ghế so với licence', seatsHint: 'Người có vai trò trong phân hệ so với số ghế đã mua', unlimited: 'Không giới hạn', seatOf: '{used} / {seats}',
    holdersTitle: 'Vai trò nhiều người nắm nhất', export: 'Xuất ma trận quyền', matrix: { person: 'Người dùng', email: 'Email', status: 'Trạng thái', mfa: 'MFA', lastActive: 'Hoạt động gần nhất', department: 'Phòng ban', conflicts: 'Xung đột' }, mfaOn: 'Có', mfaOff: 'Không',
  },
};
const en = {
  adminAccess: {
    nav: 'Access review', eyebrow: 'Administration', title: 'Access review', subtitle: 'Who can do what, who has no second factor, who has gone quiet, seats against licences and the permission pairs that should stay apart.',
    kPeople: 'Active people', kNoMfa: 'Without MFA', kInactive: 'Inactive', kSod: 'Duty conflicts', kSeats: 'Modules over licence', kAdmins: 'Administrators',
    invitedSuspended: '{i} invited · {s} suspended', privilegedN: '{n} can approve or administer', over60: 'Over 60 days', peopleN: '{n} people', fix: 'Needs action', ok: 'Fine',
    sodTitle: 'Segregation of duties', sodHint: 'One person who both makes and approves the same kind of document', noSod: 'Nobody holds both sides of a pair that should stay apart.',
    rule: { po: 'Make and approve purchase orders', request: 'Make and approve purchase requests', payroll: 'Edit and approve payroll', stock: 'Make and approve stock documents', journal: 'Make and approve journal entries', billpay: 'Record vendor bills and pay them' },
    mfaTitle: 'No second factor', mfaHint: 'Active people, those who approve or administer first', noMfa: 'Every active person has MFA on.', privileged: 'Privileged',
    inactiveTitle: 'Inactive accounts', inactiveHint: 'Over 60 days; consider removing access', noInactive: 'No account has gone quiet.', daysN: '{n} days',
    seatsTitle: 'Seats against licences', seatsHint: 'People with a role in the module against the seats bought', unlimited: 'No limit', seatOf: '{used} / {seats}',
    holdersTitle: 'Most held roles', export: 'Export access matrix', matrix: { person: 'Person', email: 'Email', status: 'Status', mfa: 'MFA', lastActive: 'Last active', department: 'Department', conflicts: 'Conflicts' }, mfaOn: 'Yes', mfaOff: 'No',
  },
};
addMessages({ vi, en });
export default { vi, en };
