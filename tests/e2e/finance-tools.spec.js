// Finance: management report, sortable and exportable lists, payment reminder text.
import { expect, test } from '@playwright/test';
import { freshDemo, go, noSidewaysScroll, realErrors, signIn } from './helpers';

test('finance report, export, sort and payment reminder', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors = await freshDemo(page);
  await signIn(page, 'u-trang');
  const main = page.locator('main');

  await go(page, '#/finance/reports');
  await expect(main).toContainText('Management finance report');
  await expect(main).toContainText('Receivables ageing');
  await expect(main).toContainText('Harbor Logistics'); // owes money in the seed
  await page.getByRole('button', { name: 'This month' }).click();
  await expect(main).toContainText('Revenue by month');
  await noSidewaysScroll(page);

  await go(page, '#/finance/invoices');
  const first = async () => (await page.locator('tbody tr').first().locator('td').first().innerText()).trim().split('\n')[0];
  await page.getByRole('button', { name: 'Total', exact: true }).click(); // ascending by total
  const a = await first();
  await page.getByRole('button', { name: 'Total', exact: true }).click(); // descending
  expect(await first()).not.toBe(a);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await download).suggestedFilename()).toBe('invoices.csv');

  await go(page, '#/finance/payments');
  await page.getByRole('button', { name: 'Receipt', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Export CSV' })).toBeVisible();

  await go(page, '#/finance/receivables');
  await page.getByRole('button', { name: /Copy payment reminder Harbor Logistics/ }).click();
  await expect(page.locator('body')).toContainText('Payment reminder copied');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('Dear Harbor Logistics');
  expect(text).toContain('HD-2026-0003');
  expect(realErrors(errors)).toEqual([]);
});
