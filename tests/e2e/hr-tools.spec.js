// HR: report page, sortable and exportable employee list and leave export.
import { expect, test } from '@playwright/test';
import { freshDemo, go, noSidewaysScroll, realErrors, signIn } from './helpers';

test('hr report, employee sort and export', async ({ page }) => {
  const errors = await freshDemo(page);
  await signIn(page, 'u-han');
  const main = page.locator('main');

  await go(page, '#/hr/reports');
  await expect(main).toContainText('HR reports');
  await expect(main).toContainText('Headcount by department');
  await expect(main).toContainText('Contracts due'); // probation and fixed-term contracts end within 60 days in the seed
  await expect(main).toContainText('Payroll cost by run'); // HR admin sees labour cost
  await noSidewaysScroll(page);

  await go(page, '#/hr/employees');
  const firstName = async () => (await page.locator('tbody tr').first().locator('td').nth(1).innerText()).split('\n')[0].trim();
  await page.getByRole('button', { name: 'Employee', exact: true }).click(); // A to Z
  const a = await firstName();
  await page.getByRole('button', { name: 'Employee', exact: true }).click(); // Z to A
  expect(await firstName()).not.toBe(a);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await download).suggestedFilename()).toBe('employees.csv');

  await go(page, '#/hr/leave');
  await expect(page.getByRole('button', { name: 'Export CSV' })).toBeVisible();
  expect(realErrors(errors)).toEqual([]);
});
