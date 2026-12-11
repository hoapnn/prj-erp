// Administration: the access review page and its matrix export.
import { expect, test } from '@playwright/test';
import { freshDemo, go, noSidewaysScroll, realErrors, signIn } from './helpers';

test('access review page and export', async ({ page }) => {
  const errors = await freshDemo(page);
  await signIn(page, 'u-long');
  const main = page.locator('main');

  await go(page, '#/admin/access');
  await expect(main).toContainText('Access review');
  await expect(main).toContainText('Segregation of duties');
  await expect(main).toContainText('Seats against licences');
  await noSidewaysScroll(page);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await download).suggestedFilename()).toBe('access-matrix.csv');
  expect(realErrors(errors)).toEqual([]);
});
