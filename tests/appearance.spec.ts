import { test, expect, type Page } from '@playwright/test';
import { staticGame } from '../playwright.config';
import { appearanceChoice, menuButton, openMenu, speak } from './menu';

const night = 'rgb(16, 24, 32)';
const day = 'rgb(244, 242, 233)';

const ground = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

async function choose(page: Page, appearance: string) {
  await openMenu(page);
  await appearanceChoice(page).selectOption({ label: appearance });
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
    await expect(menuButton(page)).toBeVisible();
    expect(await ground(page)).toBe(night);
    await choose(page, 'Day');
    expect(await ground(page)).toBe(day);

    await page.route(scripts, (route) => route.abort());
    await page.reload();
    expect(await ground(page)).toBe(day);
  });

  test(`the ${name} game follows the system once told to`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto(address);
    await expect(menuButton(page)).toBeVisible();
    expect(await ground(page)).toBe(night);
    await choose(page, 'System');
    expect(await ground(page)).toBe(day);
    await page.emulateMedia({ colorScheme: 'dark' });
    expect(await ground(page)).toBe(night);
  });
}

test('the choice is no part of the save and survives a change of language', async ({ page }) => {
  await page.goto(staticGame);
  await expect(menuButton(page)).toBeVisible();
  const saves = () =>
    page.evaluate(() =>
      Object.entries({ ...localStorage }).filter(([key]) => key.startsWith('phlame:')),
    );
  const before = await saves();
  expect(before).toHaveLength(1);
  await choose(page, 'Day');
  expect(await saves()).toEqual(before);

  await speak(page, 'Deutsch');
  await expect(appearanceChoice(page)).toHaveValue('day');
  await expect(appearanceChoice(page).getByRole('option', { name: 'Tag' })).toHaveCount(1);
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
