// Documents: report page and CSV export of the library.
import { expect, test } from '@playwright/test';
import { freshDemo, go, noSidewaysScroll, realErrors, signIn } from './helpers';

test('documents report and export', async ({ page }) => {
  const errors = await freshDemo(page);
  await signIn(page, 'u-han');
  const main = page.locator('main');

  await go(page, '#/docs/reports');
  await expect(main).toContainText('Document reports');
  await expect(main).toContainText('Documents about to expire');
  await expect(main).toContainText('Reviews waiting');
  await noSidewaysScroll(page);

  await go(page, '#/docs/library');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await download).suggestedFilename()).toBe('documents.csv');
  expect(realErrors(errors)).toEqual([]);
});
