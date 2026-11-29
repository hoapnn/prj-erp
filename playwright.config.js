// End-to-end smoke tests against the single-file demo build (npm run build:single → dist-single/).
// Two projects: desktop (1512×822) and phone (390×844); every screen must work at 390px.
// ERP_URL points the tests at an already running build (then no preview server is started).
import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT || 4179);

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.ERP_URL || `http://127.0.0.1:${PORT}/`,
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1512, height: 822 } } },
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
  webServer: process.env.ERP_URL
    ? undefined
    // --host 127.0.0.1: on CI runners "localhost" can resolve to ::1 only, and the tests call 127.0.0.1
    : { command: `npx vite preview --outDir dist-single --host 127.0.0.1 --port ${PORT} --strictPort`, url: `http://127.0.0.1:${PORT}/`, reuseExistingServer: !process.env.CI },
});
