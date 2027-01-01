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

interface Hand {
  /** what every resource of every planet stands at */
  amount?: number;
  technology?: { type: string; level: number };
  /** the levels of buildings, on every planet */
  buildings?: Record<string, number>;
}

/** changes the stored game by hand, and starts it again */
async function tamper(page: Page, hand: Hand) {
  await page.evaluate(({ amount, technology, buildings = {} }) => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('phlame:'))!;
    return navigator.locks.request(key, () => {
      const { empire, ...save } = JSON.parse(localStorage.getItem(key)!);
      for (const planet of empire.entities) {
        for (const building of planet.phelopments)
          building.level = buildings[building.type] ?? building.level;
        if (amount === undefined) continue;
        planet.stock.resources = ['metallic', 'crystalline', 'liquid'].map((type) => ({
          type,
          amount,
        }));
      }
      for (const known of empire.research.phelopments)
        if (known.type === technology?.type) known.level = technology!.level;
      localStorage.setItem(key, JSON.stringify({ ...save, empire }));
    });
  }, hand);
  await page.reload();
  await expect(cells(page)).toHaveCount(4);
}

/** the stored game with other amounts in its stock */
export const own = (page: Page, amount: number) => tamper(page, { amount });

/** the stored game with a technology at a level */
export const know = (page: Page, type: string, level: number) =>
  tamper(page, { technology: { type, level } });

/** the stored game some levels later, where the next one takes a mine more than a tick */
export const later = (page: Page) =>
  tamper(page, {
    amount: 10_000,
    buildings: { 'mine-metallic': 5, 'mine-crystalline': 5, 'mine-liquid': 4, 'power-solar': 5 },
  });

/** how far the page can be moved to the side */
export const wider = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
