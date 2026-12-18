// TOTP (RFC 6238, HMAC-SHA1, 6 chữ số, bước 30 giây) cho MFA; tương thích Google/Microsoft Authenticator.
import { createHmac, randomBytes } from 'node:crypto';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const base32Encode = (buf: Buffer) => {
  let bits = 0, val = 0, out = '';
  for (const b of buf) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
};
export const base32Decode = (s: string) => {
  let bits = 0, val = 0;
  const out: number[] = [];
  for (const ch of s.replace(/=+$/, '').toUpperCase()) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error('Base32 không hợp lệ');
    val = (val << 5) | i; bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
};
export const newSecret = () => base32Encode(randomBytes(20));

export function hotp(secret: string, counter: number, digits = 6) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac('sha1', base32Decode(secret)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const code = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(code % 10 ** digits).padStart(digits, '0');
}
export const totp = (secret: string, atMs = Date.now()) => hotp(secret, Math.floor(atMs / 30000));
/** Chấp nhận mã của bước hiện tại và ±1 bước (lệch đồng hồ) */
export const verifyTotp = (secret: string, code: string, atMs = Date.now(), window = 1) => {
  if (!/^\d{6}$/.test(code)) return false;
  const c = Math.floor(atMs / 30000);
  for (let d = -window; d <= window; d++) if (hotp(secret, c + d) === code) return true;
  return false;
};
export const otpauthUri = (secret: string, account: string, issuer = 'Van Vat So ERP') =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&digits=6&period=30`;
