import { test, expect } from '@playwright/test';
import { staticGame as game } from '../playwright.config';

/* The screens a reviewer looks at — the checked-in, reviewable replacement for ad-hoc
 * screenshot scripts (see PLAN-CONTAINERS.md). CI uploads exactly these files as the
 * `screens` artifact (.github/workflows/playwright.yml); in the containerized playwright
 * runner `screenshots/` is a mounted artifact sink.
 *
 *   npm run screenshot:docker
 */
test.skip(
  () => test.info().project.name !== 'chromium',
  'one browser takes the pictures, or the three overwrite each other',
);
test.use({ viewport: { width: 1280, height: 720 } });

test('capture home screen', async ({ page }) => {
  await page.goto(game);
  await expect(page.getByRole('heading', { name: 'Planet', exact: true })).toBeVisible();
  // the tick only counts once the elements run
  await expect(page.locator('ph-tick .tick')).toHaveText(/^\[\d+\]$/);
  await page.screenshot({ path: 'screenshots/home.png', fullPage: true });
});

test('capture the catalog and its open modal', async ({ page }) => {
  await page.goto('/catalog.html');
  await expect(page.getByRole('heading', { name: 'Phlame catalog', exact: true })).toBeVisible();
  const openModal = page.locator('app-modal[open] .modal');
  await expect(openModal).toBeVisible();
  await page.screenshot({ path: 'screenshots/catalog.png', fullPage: true });

  await page.getByRole('combobox', { name: 'Component' }).selectOption({ label: 'Modal' });
  await expect(page.getByRole('heading', { name: 'Icons', exact: true })).toBeHidden();
  await expect(openModal).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: 'screenshots/modal.png' });
});
