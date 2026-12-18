// Che dữ liệu nhạy cảm trước khi ghi nhật ký (DB và file thô).
// Bí mật (mật khẩu, token, mã MFA…) bị bỏ hẳn; dữ liệu cá nhân/tài chính (lương, tài khoản ngân hàng…) thay bằng '***'.
const SECRET = /pass(word)?|secret|token|authorization|cookie|otp|mfa.?code|code_verifier|assertion|api.?key|private.?key|^code$/i;
const MASKED = /salary|luong|wage|allowance|bonus|bank.?account|account.?(no|number)|^stk$|iban|swift|card|cvv|tax.?(id|code)|mst|id.?(card|number)|cccd|cmnd|passport|national.?id|dob|birth/i;

export const REDACTED = '[redacted]';

export function redact(v: unknown, depth = 0): unknown {
  if (v == null || typeof v !== 'object') return typeof v === 'string' && v.length > 500 ? v.slice(0, 500) + '…' : v;
  if (depth > 6) return '[deep]';
  if (Array.isArray(v)) return v.slice(0, 50).map((x) => redact(x, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    out[k] = SECRET.test(k) ? REDACTED : MASKED.test(k) ? '***' : redact(x, depth + 1);
  }
  return out;
}
