// Vietnamese: every page opens in VI with no key missing from the VI dictionary and no sideways scroll
// (Vietnamese labels run longer than English ones, so this is where narrow layouts break first).
import { expect, test } from '@playwright/test';
import { freshDemo, go, noSidewaysScroll, realErrors, signIn } from './helpers';
import { PAGES } from './pages';

for (const [module, pages] of Object.entries(PAGES)) {
  test(`${module}: every page in Vietnamese`, async ({ page }) => {
    const errors = await freshDemo(page);
    await page.evaluate(() => localStorage.setItem('vvs-locale', 'vi'));
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
    await signIn(page, 'u-minh');
    for (const p of pages) {
      const hash = `#/${module}${p ? `/${p}` : ''}`;
      await go(page, hash);
      const main = page.locator('main');
      await expect.poll(async () => (await main.innerText()).trim().length, { message: `${hash} shows content` }).toBeGreaterThan(40);
      await noSidewaysScroll(page);
    }
    const missing = await page.evaluate(() => [...(window.__i18nMissing || [])]);
    expect(missing, 'keys without a translation').toEqual([]);
    expect(realErrors(errors)).toEqual([]);
  });
}

test('the language picker switches to Vietnamese', async ({ page }) => {
  await freshDemo(page);
  await signIn(page, 'u-minh');
  await go(page, '#/account');
  await page.getByRole('button', { name: 'Preferences' }).click();
  const picker = page.getByRole('combobox', { name: 'Language' });
  await picker.selectOption('vi');
  await expect(page.getByRole('combobox', { name: 'Ngôn ngữ' })).toHaveValue('vi');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
});

test('a saved language the app does not know opens in English', async ({ page }) => {
  await freshDemo(page);
  await page.evaluate(() => localStorage.setItem('vvs-locale', 'fr'));
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('a saved Chinese choice opens in Chinese (the shell is translated, the rest falls back to English)', async ({ page }) => {
  await freshDemo(page);
  await page.evaluate(() => localStorage.setItem('vvs-locale', 'zh'));
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh');
  await expect(page.getByText('登录您的组织')).toBeVisible();
});
