import { test, expect, type Page } from '@playwright/test';
import { staticGame } from '../playwright.config';

const night = 'rgb(16, 24, 32)';
const day = 'rgb(244, 242, 233)';

const ground = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const menu = (page: Page) => page.locator('app-i18n-select');

async function choose(page: Page, language: string, appearance: string) {
  await menu(page).getByRole('button', { name: language, exact: true }).click();
  await menu(page).getByRole('button', { name: appearance, exact: true }).click();
}

const games = [
  { name: 'served', address: '/', scripts: '**/main.ts*' },
  { name: 'static', address: staticGame, scripts: '**/*.js' },
];

for (const { name, address, scripts } of games) {
  test(`the ${name} game keeps the chosen day and paints it before any module runs`, async ({
    page,
  }) => {
    await page.goto(address);
    await expect(menu(page)).toBeVisible();
    expect(await ground(page)).toBe(night);
    await choose(page, 'English', 'Day');
    expect(await ground(page)).toBe(day);

    await page.route(scripts, (route) => route.abort());
    await page.reload();
    expect(await ground(page)).toBe(day);
  });

  test(`the ${name} game follows the system once told to`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto(address);
    await expect(menu(page)).toBeVisible();
    expect(await ground(page)).toBe(night);
    await choose(page, 'English', 'System');
    expect(await ground(page)).toBe(day);
    await page.emulateMedia({ colorScheme: 'dark' });
    expect(await ground(page)).toBe(night);
  });
}

test('the choice is no part of the save and survives a change of language', async ({ page }) => {
  await page.goto(staticGame);
  await expect(menu(page)).toBeVisible();
  const saves = () =>
    page.evaluate(() =>
      Object.entries({ ...localStorage }).filter(([key]) => key.startsWith('phlame:')),
    );
  const before = await saves();
  expect(before).toHaveLength(1);
  await choose(page, 'English', 'Day');
  expect(await saves()).toEqual(before);

  await menu(page).getByRole('button', { name: 'Deutsch', exact: true }).click();
  await menu(page).getByRole('button', { name: 'Deutsch', exact: true }).click();
  await expect(menu(page).getByRole('button', { name: 'Tag', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(await ground(page)).toBe(day);
});

test('the catalog switches between night and day', async ({ page }) => {
  await page.goto('/catalog.html');
  const bar = page.getByRole('group', { name: 'Appearance' }).first();
  await bar.getByRole('button', { name: 'Day', exact: true }).click();
  expect(await ground(page)).toBe(day);
  await bar.getByRole('button', { name: 'Night', exact: true }).click();
  expect(await ground(page)).toBe(night);
});
