// Quality: a rejected inspection blocks the lot and opens an NCR, which gets a CAPA; a passing one releases the lot.
import { expect, test } from '@playwright/test';
import { freshDemo, go, realErrors, signIn } from './helpers';

test('inspection result drives the lot status and the NCR', async ({ page }) => {
  const errors = await freshDemo(page);
  await signIn(page, 'u-thinh');
  await go(page, '#/quality/inspections');
  await page.getByRole('cell', { name: 'QI-0004' }).click();
  await page.getByLabel('Defective pieces found').fill('3');
  await expect(page.getByText(/3 defective, accept up to 1: Rejected/)).toBeVisible();
  await page.getByRole('button', { name: 'Record result' }).click();

  await go(page, '#/quality/ncr');
  await expect(page.getByRole('cell', { name: 'NCR-0003' })).toBeVisible();
  await page.getByRole('row', { name: /NCR-0003/ }).getByRole('button', { name: 'New CAPA' }).click();
  await page.getByLabel('Root cause').fill('Marking process drift');
  await page.getByPlaceholder('New action').fill('Supplier 8D report');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: /CAPA/ }).click();
  await expect(page.getByRole('cell', { name: 'CAPA-0002' })).toBeVisible();

  // the other incoming lot passes
  await go(page, '#/quality/inspections');
  await page.getByRole('cell', { name: 'QI-0003' }).click();
  await page.getByRole('button', { name: 'Record result' }).click();
  await go(page, '#/quality/lots');
  await expect(page.getByRole('row', { name: /ENC-2611-C/ })).toContainText('Unrestricted');
  await expect(page.getByRole('row', { name: /MCU-2611-D/ })).toContainText('Blocked');
  await go(page, '#/quality/spc');
  await expect(page.getByText('Signals').first()).toBeVisible();
  expect(realErrors(errors)).toEqual([]);
});
