import { readFile } from 'node:fs/promises';
import { test, expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import { staticGame as game } from '../playwright.config';
import {
  closeMenu,
  languageChoice,
  menuButton,
  openMenu,
  openSandbox,
  speak as choose,
} from './menu';

test.use({ viewport: { width: 390, height: 844 } });

const words = {
  en: {
    exportSave: 'Export save',
    logout: 'Logout',
    cancel: 'Cancel',
    upgrade: 'Upgrade',
    level: 'Level',
    waits: 'starts in',
    language: 'English',
    other: 'Deutsch',
    mines: ['Metal Mine', 'Crystal Mine', 'Liquid Synthesizer', 'Solar Plant'],
    stock: '10,000',
    stockAfterATick: '10,033',
  },
  de: {
    exportSave: 'Spielstand exportieren',
    logout: 'Ausloggen',
    cancel: 'Abbrechen',
    upgrade: 'ausbauen',
    level: 'Stufe',
    waits: 'beginnt in',
    language: 'Deutsch',
    other: 'English',
    mines: ['Metallmine', 'Kristallmine', 'Gas-Synthetisierer', 'Solarkraftwerk'],
    stock: '10.000',
    stockAfterATick: '10.033',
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
  if (lang === 'de') await choose(page, 'Deutsch');
  await closeMenu(page);
  await expect(languageChoice(page)).toHaveCount(0);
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
    await expectWithinTheScreen(menuButton(page));
    await openMenu(page);
    const entries = await session.locator('button:visible').all();
    expect(entries).toHaveLength(3);
    for (const entry of entries) await expectWithinTheScreen(entry);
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
    await openMenu(page);
    const choice = languageChoice(page);
    await expectWithinTheScreen(choice);
    await expect(choice.locator('option:checked')).toHaveText(word.language);
    await expectNoSidewaysScrolling(page);
    await choice.selectOption({ label: word.other });
    await expect(choice.locator('option:checked')).toHaveText(word.other);
    await expect(page.getByRole('button', { name: word.exportSave })).toHaveCount(0);
  });

  test(`the slider goes back in time on a phone (${lang})`, async ({ page }) => {
    // the tested dev server offers the sandbox, the static game does not (src/app/sandbox.ts)
    await page.clock.install();
    await page.goto('/');
    await speak(page, lang);
    await page.clock.pauseAt(new Date(Date.now() + 4 * tick));
    await openSandbox(page);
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
    const upgrade = page.getByRole('button', { name: word.upgrade });
    const slots = page.locator('.queue-strip').getByRole('button');
    await upgrade.first().click();
    await expect(slots).toHaveCount(1);
    await upgrade.nth(1).click();
    await expect(slots).toHaveCount(2);
    await page.clock.fastForward(tick);

    const waiting = page.locator('.queue-strip').getByRole('button', { name: word.waits });
    await expect(waiting).toHaveCount(1);
    const cancel = page.locator('ph-queue').getByRole('button', { name: word.cancel });
    await slots.first().click();
    await expect(slots.first()).toHaveAttribute('aria-expanded', 'true');
    await expect(cancel).toHaveCount(0);
    await waiting.click();
    await cancel.scrollIntoViewIfNeeded();
    await expectWithinTheScreen(cancel);
    await expectNoSidewaysScrolling(page);
    await picture(page, testInfo, `one build runs, one waits (${lang})`);
    await cancel.click();
    await expect(slots).toHaveCount(1);
    await expect(slots).toHaveAccessibleName(new RegExp(`${word.level} 2`, 'i'));
  });
}
