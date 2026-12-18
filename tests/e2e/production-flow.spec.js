// Production: run MRP, turn the result into orders, then take an order from release to finished goods.
import { expect, test } from '@playwright/test';
import { freshDemo, go, realErrors, signIn } from './helpers';

test('MRP creates orders and an order runs to completion', async ({ page }) => {
  const errors = await freshDemo(page);
  await signIn(page, 'u-thinh');
  await go(page, '#/production/planning');
  await page.getByRole('button', { name: 'Run MRP' }).click();
  await expect(page.getByText('Net requirements')).toBeVisible();
  await expect(page.getByText('Planned orders', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Create orders and purchase proposals' }).click();

  await go(page, '#/production/orders');
  await expect(page.getByRole('cell', { name: 'MO-0005' })).toBeVisible();

  // a new order for 10 gateways: release, issue materials, start, report every operation, complete
  await page.getByRole('button', { name: 'New order' }).first().click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Quantity').fill('10');
  await form.getByRole('button', { name: 'Save' }).click();
  const order = page.getByRole('dialog');
  const head = order.getByRole('heading', { name: /^MO-\d+/ });
  await expect(head).toBeVisible();
  const number = (await head.innerText()).split(' ')[0];
  await order.getByRole('button', { name: 'Release' }).click();
  await order.getByRole('button', { name: 'Issue materials' }).click();
  await order.getByRole('button', { name: 'Start production' }).click();
  await page.keyboard.press('Escape');
  await go(page, '#/production/shopfloor');
  for (let i = 0; i < 3; i++) {
    const card = page.locator(`[data-order="${number}"]`);
    await card.getByRole('button', { name: 'Report' }).first().click();
    const dlg = page.getByRole('dialog');
    await dlg.getByLabel('Run time (min)').fill('100');
    await dlg.getByLabel('Planned shift time (min)').fill('120');
    await dlg.getByRole('button', { name: 'Report' }).click();
  }
  await go(page, '#/production/orders');
  await page.getByRole('cell', { name: number }).click();
  await page.getByLabel('Good output').fill('10');
  await page.getByRole('button', { name: 'Complete and receive' }).click();
  await go(page, '#/production/reports');
  await expect(page.getByText('Variance of finished orders')).toBeVisible();
  await expect(page.getByRole('cell', { name: number })).toBeVisible();
  // finished goods go to Quality's quarantine with an open final inspection
  await go(page, '#/quality/lots');
  await expect(page.getByRole('row', { name: new RegExp(`${number}-GW-G1`) })).toContainText('Quarantine');
  // and the good quantity is received into Inventory under the same code
  await go(page, '#/inventory/moves');
  await expect(page.getByText(new RegExp(`Production · ${number}`))).toBeVisible();
  // the MRP's purchase proposals arrive in Purchasing as draft requests
  await go(page, '#/procurement/requests');
  await expect(page.getByText(/MRP: /).first()).toBeVisible();
  expect(realErrors(errors)).toEqual([]);
});
