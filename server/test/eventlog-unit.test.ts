// Nhật ký sự kiện (0036): che dữ liệu nhạy cảm và phân loại yêu cầu. Phần này không cần CSDL.
import { describe, expect, it } from 'vitest';
import { classify } from '../src/platform/eventlog-hook';
import { REDACTED, redact } from '../src/platform/redact';

describe('redact', () => {
  it('bỏ bí mật, che dữ liệu cá nhân/tài chính, giữ phần còn lại', () => {
    const out = redact({ login: 'ava', password: 'hunter2', newPassword: 'x', refreshToken: 't', code: '123456', salary: 25000000, bankAccount: '0123456789', note: 'ok', nested: { Authorization: 'Bearer abc', taxCode: '0312345678', qty: 3 }, rows: [{ token: 'z', n: 1 }] }) as Record<string, unknown>;
    expect(out).toMatchObject({ login: 'ava', password: REDACTED, newPassword: REDACTED, refreshToken: REDACTED, code: REDACTED, salary: '***', bankAccount: '***', note: 'ok' });
    expect(out.nested).toEqual({ Authorization: REDACTED, taxCode: '***', qty: 3 });
    expect(out.rows).toEqual([{ token: REDACTED, n: 1 }]);
    expect(JSON.stringify(out)).not.toMatch(/hunter2|0123456789|Bearer abc/);
  });
  it('cắt chuỗi dài, giới hạn độ sâu và số phần tử', () => {
    expect((redact({ s: 'a'.repeat(900) }) as { s: string }).s.length).toBeLessThan(510);
    expect((redact(Array.from({ length: 80 }, (_, i) => i)) as number[]).length).toBe(50);
    let deep: Record<string, unknown> = { v: 1 };
    for (let i = 0; i < 10; i++) deep = { d: deep };
    expect(JSON.stringify(redact(deep))).toContain('[deep]');
  });
});

describe('classify', () => {
  const id = '3f2c1a9e-1111-4222-8333-444455556666';
  it('đăng nhập/đăng xuất là access', () => expect(classify('POST', '/api/v1/auth/login', 401)).toMatchObject({ category: 'access', action: 'auth.login' }));
  it('thay đổi là data, bỏ id khỏi tên hành động', () => expect(classify('PATCH', `/api/v1/orders/${id}`, 200)).toMatchObject({ category: 'data', action: 'patch.orders', module: 'orders' }));
  it('mở một bản ghi và xuất là view riêng, danh sách được gộp', () => {
    expect(classify('GET', `/api/v1/orders/${id}`, 200)).toMatchObject({ category: 'view', action: 'open' });
    expect(classify('GET', '/api/v1/invoices/export.csv', 200)).toMatchObject({ category: 'view', action: 'export' });
    expect(classify('GET', '/api/v1/orders', 200)).toMatchObject({ category: 'view', action: 'list', list: true });
  });
});
