// Smoke: sign in, home, CRM, legacy redirects, admin, account, sign out, operator console and acting as a tenant.
import { expect, test } from '@playwright/test';
import { freshDemo, go, noSidewaysScroll, realErrors } from './helpers';

test('sign in, open apps, sign out, operate another organization', async ({ page }) => {
  const errors = await freshDemo(page);
  await page.getByRole('button', { name: 'Ava Patel' }).first().click();
  await expect(page.locator('main')).toContainText('Your apps');
  await noSidewaysScroll(page);

  await go(page, '#/crm');
  await expect(page).toHaveURL(/#\/crm/);
  await expect(page.locator('main')).toContainText('Ava');

  await page.goto('./#deals');
  await expect(page).toHaveURL(/#\/crm\/deals$/);

  await go(page, '#/admin/users');
  await expect(page.locator('main')).toContainText('Invite');

  await go(page, '#/account');
  await expect(page.locator('main')).toContainText('Personal info');
  await page.getByRole('button', { name: 'Account' }).first().click();
  await page.getByRole('button', { name: 'Sign out' }).first().click();
  await expect(page.getByText('Choose an account')).toBeVisible();

  await page.getByRole('button', { name: 'Nguyễn Hoàng Minh' }).first().click();
  await go(page, '#/console');
  await expect(page.locator('main')).toContainText('Organizations');
  await expect(page.locator('main')).toContainText('An Phú Foods');
  await page.getByRole('button', { name: 'Open as admin' }).first().click();
  await expect(page.locator('body')).toContainText('Managing An Phú Foods JSC');

  await go(page, '#/crm/contacts');
  await expect(page.locator('main')).toContainText('Bách Hóa Xanh');
  await expect(page.locator('main')).not.toContainText('Pinecrest');
  await page.getByRole('button', { name: 'Back to console' }).click();
  await expect(page).toHaveURL(/#\/console/);

  expect(realErrors(errors)).toEqual([]);
});
