import { readFile } from 'node:fs/promises';
import { test, expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import { staticGame as game } from '../playwright.config';

test.use({ viewport: { width: 390, height: 844 } });

const words = {
  en: {
    exportSave: 'Export save',
    logout: 'Logout',
    cancel: 'Cancel',
    upgrade: 'Upgrade',
    level: 'Level',
    language: 'English',
    other: 'Deutsch',
    mines: ['Metal Mine', 'Crystal Mine', 'Liquid Synthesizer', 'Solar Plant'],
    stock: '10,000',
    stockAfterATick: '10,030',
  },
  de: {
    exportSave: 'Spielstand exportieren',
    logout: 'Ausloggen',
    cancel: 'Abbrechen',
    upgrade: 'Ausbauen',
    level: 'Stufe',
    language: 'Deutsch',
    other: 'English',
    mines: ['Metallmine', 'Kristallmine', 'Gas-Synthetisierer', 'Solarkraftwerk'],
    stock: '10.000',
    stockAfterATick: '10.030',
  },
} as const;

const start = new Date('2026-12-24T18:00:00Z');
const tick = 10_000;

async function open(page: Page, lang: keyof typeof words) {
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + tick / 10));
  await page.goto(game);
  await speak(page, lang);
}

async function speak(page: Page, lang: keyof typeof words) {
  if (lang === 'de') {
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await page.getByRole('button', { name: 'Deutsch', exact: true }).click();
  }
  await expect(page.getByRole('button', { name: words[lang].language, exact: true })).toBeVisible();
}

async function expectWithinTheScreen(control: Locator) {
  await expect(control).toBeVisible();
  const box = (await control.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
}

async function expectNoSidewaysScrolling(page: Page) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(390);
}

async function picture(page: Page, testInfo: TestInfo, name: string) {
  const body = await page.screenshot({ fullPage: true });
  await testInfo.attach(name, { body, contentType: 'image/png' });
}

for (const lang of ['en', 'de'] as const) {
  const word = words[lang];

  test(`the Session menu opens, exports and asks before logout on a phone (${lang})`, async ({
    page,
  }, testInfo) => {
    await open(page, lang);
    const session = page.locator('app-session');
    await expectWithinTheScreen(session.getByRole('button', { name: 'Session', exact: true }));
    await session.getByRole('button', { name: 'Session', exact: true }).click();
    for (const entry of await session.locator('#dropdown button:visible').all()) {
      await expectWithinTheScreen(entry);
    }
    await expectNoSidewaysScrolling(page);
    await picture(page, testInfo, `the open Session menu (${lang})`);

    const leaving = page.waitForEvent('download');
    await session.getByRole('button', { name: word.exportSave }).click();
    expect(await readFile(await (await leaving).path(), 'utf8')).toContain('"universe"');

    await session.getByRole('button', { name: word.logout }).click();
    await expectWithinTheScreen(session.locator('app-modal[name=logout] .modal'));
    await expectNoSidewaysScrolling(page);
    await picture(page, testInfo, `logout asks (${lang})`);
    const cancel = session.locator('app-modal[name=logout] .cancel');
    await expectWithinTheScreen(cancel);
    await cancel.click();
    await expect(session.locator('app-modal[name=logout] .modal')).toBeHidden();
  });

  test(`the language menu switches on a phone (${lang})`, async ({ page }) => {
    await open(page, lang);
    const menu = page.locator('app-i18n-select');
    const button = menu.getByRole('button', { name: word.language, exact: true });
    await expectWithinTheScreen(button);
    await button.click();
    const other = menu.getByRole('button', { name: word.other, exact: true });
    await expectWithinTheScreen(other);
    await expectNoSidewaysScrolling(page);
    await other.click();
    await expect(menu.getByRole('button', { name: word.other, exact: true })).toBeVisible();
    await expect(menu.getByRole('button', { name: word.language, exact: true })).toBeHidden();
  });

  test(`the slider goes back in time on a phone (${lang})`, async ({ page }) => {
    // the dev server shows the slider, the static game does not (src/app/time-slider.ts)
    await page.clock.install();
    await page.goto('/');
    await speak(page, lang);
    await page.clock.pauseAt(new Date(Date.now() + 4 * tick));
    const slider = page.getByRole('slider');
    await expectWithinTheScreen(slider);
    await expectWithinTheScreen(page.locator('ph-tick-slider .playPause'));
    const label = page.locator('ph-tick-slider .tick');
    await expectWithinTheScreen(label);
    const [first, last] = [await slider.getAttribute('min'), await slider.getAttribute('max')];
    expect(Number(last)).toBeGreaterThan(Number(first));
    await expect(label).toHaveText(`[${last}]`);

    await slider.click({ position: { x: 2, y: 2 } });
    await page.clock.runFor(1000);
    await expect(label).toHaveText(`[${first}]`);
    await expectNoSidewaysScrolling(page);
  });

  test(`a phone shows whole building names and whole amounts (${lang})`, async ({
    page,
  }, testInfo) => {
    await open(page, lang);
    const metal = page.locator('.resource-amount').first();
    await expect(metal).toHaveText(word.stock);
    await page.reload();
    await expect(metal).toBeVisible();
    await page.clock.fastForward(tick);
    await expect(metal).toHaveText(word.stockAfterATick);
    const rows = page.locator('.buildingList li');
    for (const [index, name] of word.mines.entries()) {
      const label = rows.nth(index).locator('.building-name');
      await expect(label).toContainText(name);
      expect(await label.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
      for (const button of await rows.nth(index).getByRole('button').all()) {
        await expectWithinTheScreen(button);
      }
    }
    await expectNoSidewaysScrolling(page);
    await picture(page, testInfo, `the planet (${lang})`);
  });

  test(`only a waiting build offers Cancel (${lang})`, async ({ page }, testInfo) => {
    await open(page, lang);
    const upgrade = page.getByRole('button', { name: word.upgrade, exact: true });
    const queue = page.locator('.buildingQueue li');
    await upgrade.first().click();
    await expect(queue).toHaveCount(1);
    await upgrade.nth(1).click();
    await expect(queue).toHaveCount(2);
    await page.clock.fastForward(tick);

    const cancel = (row: number) =>
      queue.nth(row).getByRole('button', { name: word.cancel, exact: true });
    await expect(cancel(0)).toHaveCount(0);
    await expectWithinTheScreen(cancel(1));
    await expectNoSidewaysScrolling(page);
    await picture(page, testInfo, `one build runs, one waits (${lang})`);
    await cancel(1).click();
    await expect(queue).toHaveCount(1);
    await expect(queue).toContainText(`${word.level} 2`);
  });
}
