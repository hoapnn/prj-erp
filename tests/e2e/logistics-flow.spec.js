// Logistics: receive goods with a putaway suggestion, pick an order by FEFO, plan trips, dispatch and confirm delivery.
import { expect, test } from '@playwright/test';
import { freshDemo, go, realErrors, signIn } from './helpers';

test('goods in, FEFO pick, trip plan, dispatch and e-POD', async ({ page }) => {
  const errors = await freshDemo(page);
  await signIn(page, 'u-quan');
  await go(page, '#/logistics/stock');
  await page.getByRole('button', { name: 'Receive goods' }).first().click();
  await expect(page.getByText('Putaway suggestion')).toBeVisible();
  await page.getByLabel('Lot').fill('L24-9999');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('row', { name: /L24-9999/ })).toBeVisible();
  await page.getByRole('row', { name: /L24-0910/ }).click();
  await expect(page.getByRole('dialog')).toContainText('SH-0001');
  await page.keyboard.press('Escape');

  await go(page, '#/logistics/picking');
  await expect(page.getByRole('row', { name: /SO-1001/ })).toContainText('L24-0910'); // earliest expiry first
  await page.getByRole('row', { name: /SO-1001/ }).getByRole('button', { name: 'Pick order' }).click();
  await expect(page.getByRole('row', { name: /SO-1001/ })).toContainText('Picked');
  await page.getByRole('row', { name: /SO-1003/ }).getByRole('button', { name: 'Pick order' }).click(); // coffee: 120 wanted, 90 usable (quarantine skipped)
  await expect(page.getByRole('row', { name: /SO-1003/ })).toContainText('Backorder');

  await go(page, '#/logistics/transport');
  await page.getByRole('button', { name: 'Plan trips' }).click();
  await expect(page.getByText('trip(s) planned')).toBeVisible();
  while (await page.getByRole('button', { name: 'Dispatch' }).count()) await page.getByRole('button', { name: 'Dispatch' }).first().click();
  await page.getByRole('row', { name: /SH-0002/ }).click();
  await page.getByLabel('Received by').fill('Le Binh');
  await page.getByRole('button', { name: 'Confirm delivery' }).click();
  await expect(page.getByRole('row', { name: /SH-0002/ })).toContainText('Le Binh');

  await go(page, '#/logistics/counts');
  await page.getByLabel('Counted L24-1105').fill('199');
  await page.getByRole('row', { name: /L24-1105/ }).getByRole('button', { name: 'Post count' }).click();
  await go(page, '#/logistics');
  expect(realErrors(errors)).toEqual([]);
});
