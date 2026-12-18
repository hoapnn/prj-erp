// Projects: report page and CSV exports of the project list and tasks.
import { expect, test } from '@playwright/test';
import { freshDemo, go, noSidewaysScroll, realErrors, signIn } from './helpers';

test('projects report and exports', async ({ page }) => {
  const errors = await freshDemo(page);
  await signIn(page, 'u-mai');
  const main = page.locator('main');

  await go(page, '#/projects/reports');
  await expect(main).toContainText('Project reports');
  await expect(main).toContainText('Progress against the calendar');
  await expect(main).toContainText('Utilisation by person');
  await noSidewaysScroll(page);

  await go(page, '#/projects/list');
  let download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await download).suggestedFilename()).toBe('projects.csv');

  await go(page, '#/projects/tasks');
  await page.getByRole('button', { name: 'Everyone' }).click();
  download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  expect((await download).suggestedFilename()).toBe('tasks.csv');
  expect(realErrors(errors)).toEqual([]);
});
