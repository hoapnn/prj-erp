// Dark mode: choose it in Account → Preferences, it sticks across reloads, pages stay usable, and Light brings it back.
import { expect, test } from '@playwright/test';
import { freshDemo, go, noSidewaysScroll, realErrors, signIn } from './helpers';

const scheme = (page) => page.evaluate(() => document.documentElement.getAttribute('data-theme'));

test('dark mode can be chosen, persists, and every shell page still fits', async ({ page }) => {
  const errors = await freshDemo(page);
  await signIn(page, 'u-minh');
  expect(await scheme(page)).toBe('light');

  await go(page, '#/account');
  await page.getByRole('button', { name: /Preferences/ }).click();
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  expect(await scheme(page)).toBe('dark');
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('main')).color)).not.toBe('rgb(18, 22, 20)');

  await page.reload();
  await expect.poll(() => scheme(page)).toBe('dark');

  for (const h of ['#/home', '#/sales/orders', '#/finance', '#/crm/deals', '#/admin/roles']) {
    await go(page, h);
    await expect(page.locator('main')).toBeVisible();
    await noSidewaysScroll(page);
  }

  await go(page, '#/account');
  await page.getByRole('button', { name: /Preferences/ }).click();
  await page.locator('button', { hasText: /^Light$/ }).click();
  expect(await scheme(page)).toBe('light');
  expect(realErrors(errors)).toEqual([]);
});
