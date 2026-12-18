// Inventory: report page, document search and export, printable stock voucher.
import { expect, test } from '@playwright/test';
import { freshDemo, go, noSidewaysScroll, realErrors, signIn } from './helpers';

test('inventory report, document search and export', async ({ page }) => {
  const errors = await freshDemo(page);
  await signIn(page, 'u-thinh');
  const main = page.locator('main');

  await go(page, '#/inventory/reports');
  await expect(main).toContainText('Inventory reports');
  await expect(main).toContainText('Stock value');
  await expect(main).toContainText('ABC classes');
  await expect(main).toContainText('Reorder suggestions');
  await noSidewaysScroll(page);

  await go(page, '#/inventory/moves');
  const search = page.getByLabel('Search number, partner, item');
  await expect(page.getByRole('button', { name: /Print voucher/ }).first()).toBeVisible();
  await search.fill('zzzz-nothing');
  await expect(page.getByRole('button', { name: /Print voucher/ })).toHaveCount(0);
  await search.fill('');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await download).suggestedFilename()).toBe('stock-documents.csv');
  await noSidewaysScroll(page);
  expect(realErrors(errors)).toEqual([]);
});
