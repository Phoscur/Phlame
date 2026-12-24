import { test, expect } from '@playwright/test';
import { speak } from './menu';

test('has title', async ({ page }) => {
  await page.goto('/');

  // Expect a title "to contain" a substring.
  await expect(page).toHaveTitle(/Phlame/);
});

test('i18n', async ({ page }) => {
  await page.goto('/');
  // Expects the heading to exist
  await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible();

  await speak(page, 'Deutsch');

  // Expects the heading to be translated
  await expect(page.getByRole('heading', { name: 'Übersicht' })).toBeVisible();
});
