// Marketing: a captured lead with a high score becomes an MQL, nobody without consent is mailed, a campaign is sent.
import { expect, test } from '@playwright/test';
import { freshDemo, go, realErrors, signIn } from './helpers';

test('lead capture, MQL, consent-safe campaign send, ROI', async ({ page }) => {
  const errors = await freshDemo(page);
  await signIn(page, 'u-minh');
  await go(page, '#/marketing/leads');
  await page.getByRole('button', { name: 'Capture lead' }).first().click();
  await page.getByLabel('Name').fill('Nguyen Hung');
  await page.getByLabel('Company').fill('Kim Long Plastics');
  await page.getByLabel('Employees').fill('300');
  await page.getByLabel('Site visits').fill('5');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('row', { name: /Nguyen Hung/ })).toContainText('MQL');
  await expect(page.getByRole('row', { name: /Dang Phuc/ })).not.toContainText('MQL'); // no consent

  // the MQL lands in the CRM as a lead
  await go(page, '#/crm/contacts');
  await expect(page.getByText('Nguyen Hung').locator('visible=true').first()).toBeVisible();

  await go(page, '#/marketing/campaigns');
  await expect(page.getByRole('button', { name: /Send to/ })).toBeVisible();
  const label = await page.getByRole('button', { name: /Send to/ }).innerText();
  expect(Number(label.replace(/\D/g, ''))).toBeGreaterThan(0);
  await page.getByRole('button', { name: /Send to/ }).click();
  await expect(page.getByRole('row', { name: /IoT gateway launch mail/ })).toContainText('Sent');
  await go(page, '#/marketing/reports');
  await page.getByLabel('Attribution model').selectOption('first');
  await go(page, '#/marketing');
  expect(realErrors(errors)).toEqual([]);
});
