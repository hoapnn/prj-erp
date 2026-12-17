// Master data quality: the page lists problems and blocks a duplicate Tax ID before anything is created.
import { expect, test } from '@playwright/test';
import { freshDemo, go, realErrors, signIn } from './helpers';

test('master data check blocks a duplicate tax id', async ({ page }) => {
  const errors = await freshDemo(page);
  await signIn(page, 'u-long');
  await go(page, '#/admin/mdm');
  await expect(page.getByRole('heading', { name: 'Master data quality' })).toBeVisible();
  await page.getByLabel('Name').fill('Viettel IDC Branch');
  await page.getByLabel('Tax ID').fill('0104831030');
  await expect(page.getByTestId('mdm-result')).toContainText('Cannot be created');
  await expect(page.getByTestId('mdm-result')).toContainText('Same Tax ID as Viettel IDC');
  await page.getByLabel('Tax ID').fill('0100000001');
  await expect(page.getByTestId('mdm-result')).toContainText('Can be created');
  await go(page, '#/admin/access');
  expect(realErrors(errors)).toEqual([]);
});
