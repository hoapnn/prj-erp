// Insight: the executive page loads from the warehouse, drill-down goes three levels, the ETL rejects bad rows.
import { expect, test } from '@playwright/test';
import { freshDemo, go, realErrors, signIn } from './helpers';

test('executive view, drill-down and ETL quality gate', async ({ page }) => {
  const errors = await freshDemo(page);
  await signIn(page, 'u-thinh');
  await go(page, '#/insight');
  await expect(page.getByText('Unusual months')).toBeVisible();
  await expect(page.getByText(/z -?\d/).first()).toBeVisible(); // the weak month 20 stands out

  await go(page, '#/insight/explore');
  await page.getByRole('button', { name: 'South' }).click();
  await page.getByRole('button', { name: 'Direct' }).click();
  await expect(page.getByRole('button', { name: 'Gateway' })).toBeVisible();
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Central' })).toBeVisible();

  await go(page, '#/insight/forecast');
  await expect(page.getByTestId('mape')).toContainText('%');
  await go(page, '#/insight/risk');
  await expect(page.getByRole('row', { name: /Hoa Sen Cold Storage/ })).toContainText('high');

  await go(page, '#/insight/etl');
  await page.getByRole('button', { name: /Load staging/ }).click();
  await expect(page.getByTestId('etl-msg')).toContainText('rejected');
  await expect(page.getByTestId('etl-msg')).toContainText('2 rejected'); // blank channel and negative amount
  expect(realErrors(errors)).toEqual([]);
});
