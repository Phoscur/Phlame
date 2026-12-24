import { test, expect } from '@playwright/test';

const previewWidths = [390, 1280, 2560] as const;
const gameRoutes = /^\/(empires|sum)(\/|$)/;

test('the catalog shows every registry entry at every preview width, offline from the game', async ({
  page,
}, testInfo) => {
  const gameRequests: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (gameRoutes.test(pathname)) gameRequests.push(pathname);
  });
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto('/catalog.html');
  await expect(page.getByRole('heading', { name: 'Phlame catalog', exact: true })).toBeVisible();

  const picker = page.getByRole('combobox', { name: 'Component' });
  const titles = (await picker.locator('option').allTextContents()).slice(1);
  expect(titles.length).toBeGreaterThanOrEqual(13);
  await expect(page.locator('.catalog-entry')).toHaveCount(titles.length);
  for (const title of titles) {
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  }
  await expect(page.locator('app-modal[open] .modal')).toBeVisible();

  await picker.selectOption({ label: 'Planet panel' });
  await expect(page.getByRole('heading', { name: 'Planet panel', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Icons', exact: true })).toBeHidden();
  await picker.selectOption({ label: 'All components' });

  for (const width of previewWidths) {
    await page.setViewportSize({ width, height: 900 });
    await page.getByRole('button', { name: `${width} px` }).click();
    await expect(page.getByRole('button', { name: `${width} px` })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.screenshot({
      path: `screenshots/catalog-${testInfo.project.name}-${width}.png`,
      fullPage: true,
    });
  }

  expect(gameRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('a specimen keeps its language to itself', async ({ page }) => {
  await page.goto('/catalog.html');
  const [first, second] = [page.locator('app-root').nth(0), page.locator('app-root').nth(1)];

  for (const specimen of [first, second]) {
    await expect(specimen.getByRole('heading', { name: 'Home' })).toBeVisible();
    await specimen.getByRole('button', { name: 'English' }).click();
    await specimen.getByRole('button', { name: 'Deutsch' }).click();
    await expect(specimen.getByRole('heading', { name: 'Übersicht' })).toBeVisible();
  }
});
