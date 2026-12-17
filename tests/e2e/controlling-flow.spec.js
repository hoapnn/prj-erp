// Controlling: the budget check, a blocked posting that needs a reason, allocation and profitability.
import { expect, test } from '@playwright/test';
import { freshDemo, go, realErrors, signIn } from './helpers';

test('budget check blocks a posting until a reason is given, then allocation and CO-PA', async ({ page }) => {
  const errors = await freshDemo(page);
  await signIn(page, 'u-thinh');
  await go(page, '#/controlling/budget');
  await page.getByLabel('Amount').fill('1');
  await expect(page.getByTestId('check')).toContainText('Within budget');
  await page.getByLabel('Amount').fill('900000000');
  await expect(page.getByTestId('check')).toContainText('Over budget');

  await go(page, '#/controlling/postings');
  await page.getByRole('button', { name: 'New posting' }).first().click();
  await page.getByLabel('Cost centre').selectOption({ label: 'CC-200 Sales & Marketing' });
  await page.getByLabel('Category').selectOption('marketing');
  await page.getByLabel('Amount').fill('900000000');
  await expect(page.getByTestId('live')).toContainText('Over budget');
  await page.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('give a reason');
  await page.getByLabel('Reason for going over budget').fill('Fair sponsorship approved by CEO');
  await page.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page.getByRole('row', { name: /Fair sponsorship/ })).toBeVisible();

  await go(page, '#/controlling/allocation');
  await page.getByRole('button', { name: 'Allocate' }).first().click();
  await expect(page.getByText('Factory rent and utilities allocated.')).toBeVisible();
  await go(page, '#/controlling/copa');
  await expect(page.getByRole('row', { name: /Gateway/ })).toBeVisible();
  await go(page, '#/controlling/costing');
  await expect(page.getByRole('row', { name: /GW-G2/ })).toContainText('%');
  expect(realErrors(errors)).toEqual([]);
});
