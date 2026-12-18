// Sales: reports page, sortable and exportable lists, customer panel, duplicate order, delivery note.
import { expect, test } from '@playwright/test';
import { freshDemo, go, noSidewaysScroll, realErrors, signIn } from './helpers';

test('sales reports, export, sort, customer panel and duplicate order', async ({ page }) => {
  const errors = await freshDemo(page);
  await signIn(page, 'ava');

  await go(page, '#/sales/reports');
  const main = page.locator('main');
  await expect(main).toContainText('Sales reports');
  await expect(main).toContainText('Booked revenue');
  await expect(main).toContainText('Northwind Studio'); // top customer of the seed
  await page.getByRole('button', { name: 'This month' }).click();
  await expect(main).toContainText('Summit Partners');
  await expect(main).not.toContainText('Northwind Studio'); // ordered in October
  await noSidewaysScroll(page);

  await go(page, '#/sales/orders');
  const firstRowNumber = async () => (await page.locator('tbody tr').first().locator('td').first().innerText()).trim();
  await page.getByRole('button', { name: 'Order', exact: true }).click(); // sort by number, ascending
  expect(await firstRowNumber()).toBe('DH-2026-0001');
  await page.getByRole('button', { name: 'Order', exact: true }).click(); // descending
  expect(await firstRowNumber()).toBe('DH-2026-0004');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('sales-orders.csv');

  // duplicate: a new draft with the same lines opens in the panel
  await page.locator('tbody tr', { hasText: 'DH-2026-0003' }).click();
  await page.getByRole('button', { name: 'Duplicate' }).click();
  await expect(page.locator('aside[aria-label="DH-2026-0005"]')).toBeVisible();
  await expect(page.locator('aside[aria-label="DH-2026-0005"]')).toContainText('Atlas Retail');

  await go(page, '#/sales/customers');
  await page.locator('tbody tr', { hasText: 'Atlas Retail' }).click();
  await expect(page.locator('aside[aria-label="Atlas Retail"]')).toContainText('DH-2026-0003');
  await expect(page.locator('aside[aria-label="Atlas Retail"]')).toContainText('DH-2026-0005');

  await go(page, '#/sales/deliveries');
  await expect(page.getByRole('button', { name: /Print delivery note GH-2026-0001/ })).toBeVisible();
  expect(realErrors(errors)).toEqual([]);
});
