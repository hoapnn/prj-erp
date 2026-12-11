// Purchasing: report page and CSV exports of orders and vendor bills.
import { expect, test } from '@playwright/test';
import { freshDemo, go, noSidewaysScroll, realErrors, signIn } from './helpers';

test('purchasing report and exports', async ({ page }) => {
  const errors = await freshDemo(page);
  await signIn(page, 'u-thinh');
  const main = page.locator('main');

  await go(page, '#/procurement/reports');
  await expect(main).toContainText('Purchasing reports');
  await expect(main).toContainText('Spend by vendor');
  await expect(main).toContainText('Payables ageing');
  await noSidewaysScroll(page);

  await go(page, '#/procurement/orders');
  let download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await download).suggestedFilename()).toBe('purchase-orders.csv');

  await go(page, '#/procurement/bills');
  download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await download).suggestedFilename()).toBe('vendor-bills.csv');
  expect(realErrors(errors)).toEqual([]);
});
