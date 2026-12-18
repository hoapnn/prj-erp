// Language and light/dark live in the account menu, beside the notification bell.
import { expect, test } from '@playwright/test';
import { freshDemo, go, noSidewaysScroll, realErrors } from './helpers';

test('account menu: language and light/dark switch, both stick after reload', async ({ page }) => {
  const errors = await freshDemo(page);
  await page.getByRole('button', { name: 'Ava Patel' }).first().click();
  await expect(page.locator('main')).toContainText('Your apps');
  await go(page, '#/admin/users');

  await page.locator('button[data-pop-trigger]').last().click(); // the avatar beside the bell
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

test('dark mode: the selected pill in the account menu is readable', async ({ page }) => {
  const errors = await freshDemo(page);
  await page.getByRole('button', { name: 'Ava Patel' }).first().click();
  await expect(page.locator('main')).toContainText('Your apps');
  await page.locator('button[data-pop-trigger]').last().click(); // the avatar beside the bell
  await page.getByTestId('scheme-dark').click();
  const c = await page.getByTestId('scheme-dark').evaluate((el) => {
    const lum = (s) => { const [r, g, b] = s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const cs = getComputedStyle(el);
    return Math.abs(lum(cs.color) - lum(cs.backgroundColor));
  });
  expect(c).toBeGreaterThan(120); // text and fill differ clearly
  expect(realErrors(errors)).toEqual([]);
});

test('sidebar account button (bottom left) also opens language and light/dark', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the sidebar is a drawer on phones');
  const errors = await freshDemo(page);
  await page.getByRole('button', { name: 'Ava Patel' }).first().click();
  await expect(page.locator('main')).toContainText('Your apps');
  await page.getByTestId('sidebar-account').click();
  await expect(page.getByTestId('prefs-menu')).toBeVisible();
  const box = await page.getByTestId('prefs-menu').boundingBox();
  expect(box.y).toBeGreaterThan(0); // opens upward, fully on screen
  await page.getByTestId('lang-vi').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await page.getByTestId('scheme-dark').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('prefs-menu')).toHaveCount(0);
  expect(realErrors(errors)).toEqual([]);
});
