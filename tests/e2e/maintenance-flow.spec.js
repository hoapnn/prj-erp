// Maintenance & IoT: a sensor spike opens a corrective order, which is worked and closed; due PM plans become orders.
import { expect, test } from '@playwright/test';
import { freshDemo, go, realErrors, signIn } from './helpers';

test('sensor alert opens a work order that is repaired and closed', async ({ page }) => {
  const errors = await freshDemo(page);
  await signIn(page, 'u-quan');
  await go(page, '#/maintenance/iot');
  const card = page.locator('[data-device="dv2"]');
  await expect(card).toContainText('readings to the limit'); // the oven drifts towards 85 °C
  await card.getByRole('button', { name: 'Simulate spike' }).click();
  await card.getByRole('button', { name: 'Simulate spike' }).click();
  await page.getByRole('tab', { name: 'Alerts' }).click();
  await expect(page.getByRole('cell', { name: 'Reflow oven' })).toHaveCount(1); // one alert, not one per reading

  await go(page, '#/maintenance/workorders');
  await page.getByRole('row', { name: /IoT alert/ }).first().click();
  await page.getByRole('button', { name: 'Start work' }).click();
  await page.getByLabel('Downtime (min)').fill('90');
  await page.getByLabel('Labour hours').fill('2');
  await page.getByRole('button', { name: 'Finish: machine runs again' }).click();
  await page.getByRole('row', { name: /IoT alert/ }).first().click();
  await page.getByRole('button', { name: 'Close order' }).click();
  await expect(page.getByRole('row', { name: /IoT alert/ }).first()).toContainText('Closed');

  await go(page, '#/maintenance/pm');
  await page.getByRole('button', { name: 'Generate due orders' }).click();
  await go(page, '#/maintenance/workorders');
  await expect(page.getByRole('row', { name: /Schedule/ }).first()).toBeVisible();
  await go(page, '#/maintenance/reports');
  await expect(page.getByRole('cell', { name: 'Reflow oven' })).toBeVisible();
  expect(realErrors(errors)).toEqual([]);
});
