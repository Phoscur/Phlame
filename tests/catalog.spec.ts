import { test, expect } from '@playwright/test';
import { componentPicker, components, showComponent } from './catalog';
import { speak } from './menu';

const previewWidths = [390, 1280, 2560] as const;
const gameRoutes = /^\/(empires|ready)(\/|$)/;

for (const width of previewWidths)
  for (const title of components)
    test(`${title} has its picture at ${width} px`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/catalog.html');
      const entry = await showComponent(page, title);
      const preview = page.getByRole('button', { name: `${width} px` });
      await preview.click();
      await expect(preview).toHaveAttribute('aria-pressed', 'true');
      await entry.screenshot({
        path: `screenshots/catalog-${testInfo.project.name}-${width}/${title}.png`,
        scale: 'css',
      });
    });

test('the catalog shows every registry entry, offline from the game', async ({ page }) => {
  const gameRequests: string[] = [];
  page.on('request', (request) => {
    const { pathname } = new URL(request.url());
    if (gameRoutes.test(pathname)) gameRequests.push(pathname);
  });
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto('/catalog.html');
  await expect(page.getByRole('heading', { name: 'Phlame catalog', exact: true })).toBeVisible();

  const picker = componentPicker(page);
  await expect(picker.locator('option')).toHaveText(['All components', ...components]);
  await expect(page.locator('.catalog-entry')).toHaveCount(components.length);
  for (const title of components) {
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  }
  await expect(page.locator('app-modal[open] .modal')).toBeVisible();

  await picker.selectOption({ label: 'Planet panel' });
  await expect(page.getByRole('heading', { name: 'Planet panel', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Icons', exact: true })).toBeHidden();
  await picker.selectOption({ label: 'All components' });

  expect(gameRequests).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('a specimen keeps its language to itself', async ({ page }) => {
  await page.goto('/catalog.html');
  const [first, second] = [page.locator('app-root').nth(0), page.locator('app-root').nth(1)];

  for (const specimen of [first, second]) {
    await expect(specimen.getByRole('heading', { name: 'Home' })).toBeVisible();
    await speak(specimen, 'Deutsch');
    await expect(specimen.getByRole('heading', { name: 'Übersicht' })).toBeVisible();
  }
});
