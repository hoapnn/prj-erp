import { defineConfig } from 'vitest/config';

// Tests need a PostgreSQL: DATABASE_URL (a superuser, the database is reset by the tests)
export default defineConfig({
  test: { include: ['test/**/*.test.ts'], environment: 'node', fileParallelism: false, testTimeout: 20000, hookTimeout: 30000 },
});
