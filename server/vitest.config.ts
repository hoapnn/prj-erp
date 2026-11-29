import { defineConfig } from 'vitest/config';

// Tests need a PostgreSQL: DATABASE_URL (a superuser, the database is reset by the tests)
export default defineConfig({
  // Inline (empty) PostCSS config: otherwise Vite searches up and loads the frontend's postcss.config.js,
  // which needs tailwindcss from the root node_modules (not installed in the server CI job).
  css: { postcss: {} },
  test: { include: ['test/**/*.test.ts'], environment: 'node', fileParallelism: false, testTimeout: 20000, hookTimeout: 30000 },
});
