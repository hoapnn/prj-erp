// Sweep: every page of every module opens for a user who has it, without errors and without sideways scroll.
import { expect, test } from '@playwright/test';
import { freshDemo, go, noSidewaysScroll, realErrors, signIn } from './helpers';
import { PAGES } from './pages';

// who opens each module in the seed: the CEO (u-minh) is an operator and has every app of Vạn Vật Số
const USER = 'u-minh';

for (const [module, pages] of Object.entries(PAGES)) {
  test(`${module}: every page opens`, async ({ page }) => {
    const errors = await freshDemo(page);
    await signIn(page, USER);
    for (const p of pages) {
      const hash = `#/${module}${p ? `/${p}` : ''}`;
      await go(page, hash);
      const main = page.locator('main');
      await expect(main, hash).toBeVisible();
      // a page the user can't open sends them elsewhere: staying on the module proves it opened
      expect(await page.evaluate(() => location.hash), `${hash} stays open`).toMatch(new RegExp(`^#/${module}`));
      await expect.poll(async () => (await main.innerText()).trim().length, { message: `${hash} shows content` }).toBeGreaterThan(40);
      await noSidewaysScroll(page);
    }
    expect(realErrors(errors)).toEqual([]);
  });
}
