import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Tests need a PostgreSQL: DATABASE_URL (a superuser, the database is reset by the tests)
export default defineConfig({
  // the web app's sample data imports icons from lucide-react, which the server does not install (see src/stubs)
  resolve: { alias: { 'lucide-react': fileURLToPath(new URL('./src/stubs/lucide-react.ts', import.meta.url)) } },
  // Inline (empty) PostCSS config: otherwise Vite searches up and loads the frontend's postcss.config.js,
  // which needs tailwindcss from the root node_modules (not installed in the server CI job).
  css: { postcss: {} },
  test: { include: ['test/**/*.test.ts'], environment: 'node', fileParallelism: false, testTimeout: 20000, hookTimeout: 30000 },
});
