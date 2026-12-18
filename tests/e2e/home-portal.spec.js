// Home business pulse and the VVS portal revenue report with exports.
import { expect, test } from '@playwright/test';
import { freshDemo, go, noSidewaysScroll, realErrors, signIn } from './helpers';

test('home shows the business pulse of the apps a person uses', async ({ page }) => {
  const errors = await freshDemo(page);
  await signIn(page, 'u-thinh');
  const main = page.locator('main');
  await expect(main).toContainText('Business pulse');
  await expect(main).toContainText('Stock value');
  await expect(main).toContainText('Late purchase orders');
  await noSidewaysScroll(page);
  await page.getByRole('button', { name: /Stock value/ }).click();
  await expect(page).toHaveURL(/#\/inventory\/stock/);
  expect(realErrors(errors)).toEqual([]);
});

test('portal revenue report and exports', async ({ page }) => {
  const errors = await freshDemo(page);
  await signIn(page, 'u-minh');
  const main = page.locator('main');
  await go(page, '#/portal/reports');
  await expect(main).toContainText('Revenue reports');
  await expect(main).toContainText('Receivables ageing');
  await expect(main).toContainText('MRR by plan');
  await noSidewaysScroll(page);
  await go(page, '#/portal/tenants');
  let download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await download).suggestedFilename()).toBe('organizations.csv');
  await go(page, '#/portal/invoices');
  download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await download).suggestedFilename()).toBe('invoices.csv');
  expect(realErrors(errors)).toEqual([]);
});
