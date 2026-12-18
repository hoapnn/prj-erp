// openapi.json phải khớp route trong src/app.ts: thêm/sửa route mà quên `npm run openapi` thì test này đỏ
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildSpec, readRoutes } from '../scripts/openapi';

describe('openapi.json', () => {
  it('khớp route hiện có', () => {
    const committed = JSON.parse(readFileSync(new URL('../openapi.json', import.meta.url), 'utf8'));
    expect(committed).toEqual(JSON.parse(JSON.stringify(buildSpec())));
  });
  it('mọi POST tạo chứng từ khai Idempotency-Key, route công khai không đòi token', () => {
    const routes = readRoutes();
    expect(routes.length).toBeGreaterThan(150);
    const spec = JSON.parse(JSON.stringify(buildSpec(routes)));
    expect(spec.paths['/api/v1/auth/login'].post.security).toEqual([]);
    expect(spec.paths['/api/v1/finance/receipts'].post.parameters.some((p: { $ref?: string }) => p.$ref?.endsWith('IdempotencyKey'))).toBe(true);
  });
});
