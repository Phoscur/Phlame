import { expect, test, type Page } from '@playwright/test';
import { arrive, know, own, wider } from './game';
import { closeMenu, openMenu } from './menu';

const found = (page: Page) => page.getByRole('button', { name: 'Found a colony' });
const planets = (page: Page) => page.locator('ph-planet');

for (const width of [390, 1280]) {
  test(`a press founds a second planet, and it stays, at ${width} px`, async ({ page }) => {
    await arrive(page, width);
    await expect(found(page)).toHaveCount(0);

    await know(page, 'tech-astrophysics', 1);
    await expect(found(page)).toHaveAttribute('aria-disabled', 'true');
    await found(page).click({ force: true });
    await expect(planets(page)).toHaveCount(1);

    await own(page, 50_000);
    await found(page).click();
    await expect(planets(page)).toHaveCount(2);
    await expect(found(page)).toHaveCount(0);
    const stocks = page.locator('ph-resources');
    await expect(stocks.nth(0)).toContainText('40,000');
    await expect(stocks.nth(1)).toContainText('500');
    expect(await wider(page)).toBe(0);

    await page.reload();
    await expect(planets(page)).toHaveCount(2);
    await expect(planets(page).nth(0).locator('h2').first()).toHaveText('Planet 1');
    await expect(planets(page).nth(1).locator('h2').first()).toHaveText('Planet 2');
  });
}

test('the new planet takes orders, and the links in the menu lead to it', async ({ page }) => {
  await arrive(page, 390);
  await know(page, 'tech-astrophysics', 1);
  await own(page, 50_000);
  await found(page).click();
  await page.getByRole('button', { name: 'Planet 2', exact: true }).click();
  const colony = page.getByRole('region', { name: 'Planet 2' });
  await expect(colony).toBeInViewport({ ratio: 0.9 });

  await colony.getByRole('button', { name: /^Upgrade Metal Mine/ }).click();
  await expect(colony.locator('.buildingQueue li')).toHaveCount(1);

  await openMenu(page);
  await page.locator('#menu').getByRole('link', { name: 'Technologies' }).click();
  await closeMenu(page);
  await expect(colony.getByRole('heading', { name: 'Technologies' })).toBeInViewport();
});
