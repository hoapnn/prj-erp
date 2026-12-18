// Shared helpers: a clean demo, sign-in through the platform store, console errors, sideways scroll.
import { expect } from '@playwright/test';

/** Fresh demo data and the sign-in page */
export async function freshDemo(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('./#/home');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByText('Choose an account')).toBeVisible();
  return errors;
}

/** Signs in without the UI (tests change data through window.__vvsDispatch, never by writing storage) */
export async function signIn(page, userId, tenantId = 'vvs') {
  await page.waitForFunction(() => typeof window.__vvsDispatch === 'function');
  await page.evaluate(([t, u]) => window.__vvsDispatch({ type: 'session/login', tenantId: t, userId: u }), [tenantId, userId]);
  await page.evaluate(() => (location.hash = '#/home'));
  await expect(page.locator('main')).toBeVisible();
}

export const go = (page, hash) => page.evaluate((h) => (location.hash = h), hash);

export async function noSidewaysScroll(page) {
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  expect(fits, 'page must not scroll sideways').toBe(true);
}

/** Errors worth failing on (the demo logs nothing at error level in normal use) */
export const realErrors = (errors) => errors.filter((e) => !/favicon|ResizeObserver loop/i.test(e));
