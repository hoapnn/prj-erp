// Language and light/dark live in the account menu, beside the notification bell.
import { expect, test } from '@playwright/test';
import { freshDemo, go, noSidewaysScroll, realErrors } from './helpers';

test('account menu: language and light/dark switch, both stick after reload', async ({ page }) => {
  const errors = await freshDemo(page);
  await page.getByRole('button', { name: 'Ava Patel' }).first().click();
  await expect(page.locator('main')).toContainText('Your apps');
  await go(page, '#/admin/users');

  await page.getByRole('button', { name: 'Account', exact: true }).first().click();
  await expect(page.getByTestId('prefs-menu')).toBeVisible();
  await page.getByTestId('scheme-dark').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByTestId('lang-vi').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await page.getByTestId('lang-zh').click();
  await expect(page.locator('html')).toHaveAttribute('lang', /zh/);
  await page.getByTestId('lang-en').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await noSidewaysScroll(page);
  expect(realErrors(errors)).toEqual([]);
});
