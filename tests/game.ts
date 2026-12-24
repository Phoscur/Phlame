import { expect, type Page } from '@playwright/test';
import { staticGame } from '../playwright.config';

const start = new Date('2026-12-24T18:00:00Z');
export const tick = 10_000;

const cells = (page: Page) => page.locator('ph-resources').getByRole('listitem');

/** a first visit to the static game, whose clock stands until a test moves it */
export async function arrive(page: Page, width: number, lang = 'en') {
  await page.setViewportSize({ width, height: 844 });
  await page.context().addCookies([{ name: 'lang', value: lang, url: staticGame }]);
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + tick / 10));
  await page.goto(staticGame);
  await expect(cells(page)).toHaveCount(4);
}

/** three planets side by side, which only the catalog has */
export async function visitPlanets(page: Page, width: number, height = 844) {
  await page.setViewportSize({ width, height });
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + tick / 10));
  await page.goto(`${staticGame}catalog.html?page=several-planets`);
  await expect(page.locator('ph-tick .tick')).toHaveText('1');
}

/** the stored game with other amounts in its stock */
export async function own(page: Page, amount: number) {
  await page.evaluate((amount) => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('phlame:'))!;
    return navigator.locks.request(key, () => {
      const save = JSON.parse(localStorage.getItem(key)!);
      for (const planet of save.empire.entities)
        for (const resource of planet.stock.resources) resource.amount = amount;
      localStorage.setItem(key, JSON.stringify(save));
    });
  }, amount);
  await page.reload();
  await expect(cells(page)).toHaveCount(4);
}

/** how far the page can be moved to the side */
export const wider = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
