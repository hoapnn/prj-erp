// Dictionaries of the real sign-in screens (Vietnamese and English).
import { addMessages } from '../i18n';

const vi = {
  auth: {
    signIn: 'Đăng nhập', login: 'Tên đăng nhập hoặc email', password: 'Mật khẩu', otp: 'Mã xác thực 6 số', otpHint: 'Mở ứng dụng Authenticator và nhập mã hiện tại.', next: 'Tiếp tục', back: 'Quay lại',
    forgot: 'Quên mật khẩu?', forgotTitle: 'Đặt lại mật khẩu', forgotText: 'Nhập tên đăng nhập hoặc email. Nếu tài khoản tồn tại, liên kết đặt lại sẽ được gửi tới email.', sendLink: 'Gửi liên kết', sentLink: 'Đã gửi (nếu tài khoản tồn tại)',
    resetTitle: 'Đặt mật khẩu mới', inviteTitle: 'Kích hoạt tài khoản', newPassword: 'Mật khẩu mới', confirm: 'Nhập lại mật khẩu', mismatch: 'Hai mật khẩu chưa khớp', save: 'Lưu mật khẩu', resetDone: 'Đã đặt mật khẩu. Đăng nhập bằng mật khẩu mới.', token: 'Mã trong liên kết',
    notInUi: 'Tài khoản này chưa có trong giao diện của tổ chức.', sso: 'Đăng nhập bằng SSO', expired: 'Phiên đăng nhập đã hết hạn. Đăng nhập lại.', demoHint: 'Bản demo: mọi người dùng Vạn Vật Số dùng mật khẩu Demo-VVS-2026.',
    rule: { short: 'Ít nhất 10 ký tự', no_letter: 'Có chữ cái', no_digit: 'Có chữ số', common: 'Không phổ biến', has_login: 'Không chứa tên' },
    sec: {
      title: 'Bảo mật tài khoản (máy chủ)', mfa: 'Xác thực hai bước (TOTP)', on: 'Đang bật', off: 'Đang tắt', enable: 'Bật', setupText: 'Quét mã bằng Google/Microsoft Authenticator hoặc nhập khoá, rồi nhập mã 6 số để bật.', secret: 'Khoá', uri: 'Liên kết otpauth', code: 'Mã 6 số', confirm: 'Xác nhận bật', mfaOn: 'Đã bật xác thực hai bước',
      disable: 'Tắt', disableTitle: 'Tắt xác thực hai bước', mfaOff: 'Đã tắt xác thực hai bước', changePw: 'Đổi mật khẩu', current: 'Mật khẩu hiện tại', pwChanged: 'Đã đổi mật khẩu, các thiết bị khác bị đăng xuất', sessions: 'Phiên đăng nhập', thisDevice: 'Thiết bị này', revoke: 'Đăng xuất', revoked: 'Đã đăng xuất phiên', lastSeen: 'Gần nhất {date}',
    },
    users: {
      title: 'Người dùng và vai trò (máy chủ)', subtitle: 'Mời người dùng, gán vai trò theo module, khoá hoặc mở tài khoản. Quyền đổi có hiệu lực ở yêu cầu kế tiếp của họ.', invite: 'Mời người dùng', code: 'Mã đăng nhập', name: 'Họ tên', email: 'Email', module: 'Module', role: 'Vai trò', none: '— Không có —', status: { invited: 'Chờ kích hoạt', active: 'Hoạt động', locked: 'Đang khoá', disabled: 'Đã khoá' },
      disable: 'Khoá', enable: 'Mở khoá', resend: 'Gửi lại lời mời', resetMfa: 'Gỡ MFA', invited: 'Đã mời', inviteLink: 'Liên kết kích hoạt (chỉ hiện ở chế độ dev)', saved: 'Đã lưu', mfa: 'MFA', lastLogin: 'Đăng nhập gần nhất', never: 'Chưa đăng nhập', empty: 'Chưa có người dùng', locked: 'Khoá đến {date}',
    },
  },
};
const en = {
  auth: {
    signIn: 'Sign in', login: 'Username or email', password: 'Password', otp: '6-digit code', otpHint: 'Open your Authenticator app and enter the current code.', next: 'Continue', back: 'Back',
    forgot: 'Forgot password?', forgotTitle: 'Reset your password', forgotText: 'Enter your username or email. If the account exists, a reset link is sent to its email.', sendLink: 'Send link', sentLink: 'Sent (if the account exists)',
    resetTitle: 'Set a new password', inviteTitle: 'Activate your account', newPassword: 'New password', confirm: 'Repeat password', mismatch: 'The passwords do not match', save: 'Save password', resetDone: 'Password set. Sign in with the new password.', token: 'Code from the link',
    notInUi: 'This account is not in the organization’s workspace yet.', sso: 'Sign in with SSO', expired: 'Your session has expired. Sign in again.', demoHint: 'Demo: every Vạn Vật Số user shares the password Demo-VVS-2026.',
    rule: { short: 'At least 10 characters', no_letter: 'Has a letter', no_digit: 'Has a digit', common: 'Not a common password', has_login: 'No name inside' },
    sec: {
      title: 'Account security (server)', mfa: 'Two-step verification (TOTP)', on: 'On', off: 'Off', enable: 'Turn on', setupText: 'Scan with Google/Microsoft Authenticator or type the key, then enter the 6-digit code to turn it on.', secret: 'Key', uri: 'otpauth link', code: '6-digit code', confirm: 'Confirm', mfaOn: 'Two-step verification is on',
      disable: 'Turn off', disableTitle: 'Turn off two-step verification', mfaOff: 'Two-step verification is off', changePw: 'Change password', current: 'Current password', pwChanged: 'Password changed; other devices are signed out', sessions: 'Sessions', thisDevice: 'This device', revoke: 'Sign out', revoked: 'Session signed out', lastSeen: 'Last seen {date}',
    },
    users: {
      title: 'Users and roles (server)', subtitle: 'Invite people, assign a role per module, lock or unlock accounts. A role change applies on their next request.', invite: 'Invite user', code: 'Login code', name: 'Full name', email: 'Email', module: 'Module', role: 'Role', none: '— None —', status: { invited: 'Pending', active: 'Active', locked: 'Locked', disabled: 'Disabled' },
      disable: 'Disable', enable: 'Enable', resend: 'Resend invite', resetMfa: 'Reset MFA', invited: 'Invited', inviteLink: 'Activation link (shown in dev mode only)', saved: 'Saved', mfa: 'MFA', lastLogin: 'Last sign-in', never: 'Never signed in', empty: 'No users yet', locked: 'Locked until {date}',
    },
  },
};
addMessages({ vi, en });
export default { vi, en };
