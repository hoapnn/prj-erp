// Field service: open a ticket from a serial (cover is looked up), dispatch the suggested technician, finish the visit, close.
import { expect, test } from '@playwright/test';
import { freshDemo, go, realErrors, signIn } from './helpers';

test('ticket from a serial is dispatched, repaired, signed and closed', async ({ page }) => {
  const errors = await freshDemo(page);
  await signIn(page, 'u-quan');
  await go(page, '#/service/tickets');
  await page.getByRole('row', { name: /FS-0003/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Chargeable');
  await page.getByRole('button', { name: 'Dispatch' }).first().click();
  await page.getByRole('button', { name: 'Arrived on site' }).click();
  await page.getByLabel('Labour hours').fill('2');
  await page.getByLabel('Part used').selectOption('SNS-T1');
  await expect(page.getByTestId('preview')).toContainText('Chargeable');
  await expect(page.getByRole('button', { name: 'Finish visit' })).toBeDisabled();
  await page.getByLabel('Customer signs (name)').fill('Tran An');
  await page.getByRole('button', { name: 'Finish visit' }).click();
  await page.getByRole('row', { name: /FS-0003/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Invoiced');
  await page.getByRole('button', { name: 'Close ticket' }).click();
  await expect(page.getByRole('row', { name: /FS-0003/ })).toContainText('Closed');
  // a chargeable visit waits in Finance's invoice queue
  await signIn(page, 'u-trang');
  await go(page, '#/finance');
  await expect(page.getByText(/FS-0003/).first()).toBeVisible();
  await signIn(page, 'u-quan');
  await go(page, '#/service/base');
  await expect(page.getByRole('row', { name: /GW-24-00101/ })).toContainText('Warranty');
  await go(page, '#/service/field');
  await go(page, '#/service/reports');
  expect(realErrors(errors)).toEqual([]);
});
