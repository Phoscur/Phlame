import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test as base, expect, type Page, type TestInfo } from '@playwright/test';
/* The static build (`npm run build:static`) under a sub-path, from a plain file server:
 * playwright.config.ts builds and serves it. */
import { staticGame as game } from '../playwright.config';
import { components, showComponent } from './catalog';
import { later } from './game';
import { openMenu, sandboxToggle, speak } from './menu';

const buildFolder = 'dist/static';

function isStaticFile(method: string, address: string): boolean {
  const { origin, pathname } = new URL(address);
  if (method !== 'GET' || !`${origin}${pathname}`.startsWith(game)) return false;
  const file = pathname.slice(new URL(game).pathname.length) || 'index.html';
  return existsSync(join(buildFolder, file));
}

const test = base.extend<{ staticFilesOnly: void }>({
  staticFilesOnly: [
    async ({ page }, use) => {
      const others: string[] = [];
      page.on('request', (request) => {
        const address = request.url();
        if (/^(data|blob|about):/.test(address)) return;
        if (!isStaticFile(request.method(), address)) others.push(`${request.method()} ${address}`);
      });
      await use();
      expect(others, 'requests that are not for a static file').toEqual([]);
    },
    { auto: true },
  ],
});

const planet = (page: Page) => page.locator('#planet h2');
const queue = (page: Page) => page.locator('.buildingQueue li');
const upgrade = (page: Page) => page.getByRole('button', { name: 'Upgrade' }).first();
const lostHint = (page: Page) => page.getByText(/Logout to start a fresh one/);

async function metal(page: Page) {
  const row = page.locator('ph-resources');
  const amount = await row.locator('.resource-amount').first().textContent();
  const rate = await row.locator('.resource-rate').first().textContent();
  return { amount: Number(amount!.replaceAll(',', '')), rate: Number(rate) };
}

/** for the reviewer: attached to the test in the playwright-report artifact */
async function picture(page: Page, testInfo: TestInfo, name: string) {
  const body = await page.screenshot({ fullPage: true });
  await testInfo.attach(name, { body, contentType: 'image/png' });
}

async function logout(page: Page) {
  await openMenu(page);
  await page.locator('app-session .open-modal').click();
  await page.locator('app-session .submit').click();
}

/** a whole tick on the timeline, so that elapsed seconds are elapsed ticks */
const start = new Date('2026-12-24T18:00:00Z');
const tick = 10_000;

test('a page whose scripts a deploy has replaced says so instead of staying blank', async ({
  page,
}) => {
  const hint = page.getByText('Phlame has not started');
  await page.route('**/*.js', (route) => route.fulfill({ status: 404 }));
  await page.goto(game);
  await expect(hint).toBeVisible();

  await page.unroute('**/*.js');
  await page.reload();
  await expect(planet(page)).toBeVisible();
  await expect(hint).toHaveCount(0);
});

/** no tick passes in any tab, so no order is done before the test has looked at it */
const standStill = (page: Page) => page.clock.setFixedTime(start);

test('a player upgrades a mine, leaves, and finds it where the ticks put it', async ({
  page,
}, testInfo) => {
  await page.clock.install({ time: start });
  await page.goto(game);
  await expect(planet(page)).toBeVisible();
  await later(page);

  await upgrade(page).click();
  await page.clock.fastForward(3 * tick);
  await expect(queue(page)).toHaveCount(0);

  await upgrade(page).click();
  await expect(queue(page).filter({ hasText: /Level 7.*Starts now/ })).toBeVisible();
  // the build fetches its cost with the first tick
  await page.clock.fastForward(tick);
  await expect(queue(page).filter({ hasText: /Level 7.*Building.*30s/ })).toBeVisible();
  const building = await metal(page);
  expect(building.amount).toBeLessThan(10_000 + 4 * building.rate);
  expect(building.rate).toBeGreaterThan(0);

  await page.goto('about:blank');
  await page.clock.fastForward(2 * tick);
  await page.goto(game);
  await expect(queue(page).filter({ hasText: /Level 7.*Building.*10s/ })).toBeVisible();
  expect((await metal(page)).amount).toBe(building.amount + 2 * building.rate);
  await picture(page, testInfo, 'the game from static files');

  await page.goto('about:blank');
  await page.clock.fastForward(3 * tick);
  await page.goto(game);
  await expect(
    page.locator('.buildingList li').filter({ hasText: 'Metal Mine Level 7' }),
  ).toBeVisible();
  await expect(queue(page)).toHaveCount(0);
  const built = await metal(page);
  expect(built.rate).toBeGreaterThan(building.rate);
  expect(built.amount).toBe(building.amount + 3 * building.rate + 2 * built.rate);
});

test('a player gets no sandbox, the catalog shows it', async ({ page }) => {
  await page.goto(game);
  await expect(page.locator('ph-tick .tick')).toHaveText(/^[\d,]+$/);
  await expect(page.locator('ph-tick-slider')).toHaveCount(0);
  await expect(page.getByRole('slider')).toHaveCount(0);
  await openMenu(page);
  await expect(sandboxToggle(page)).toHaveCount(0);

  await page.goto(`${game}catalog.html`);
  await expect(page.locator('ph-tick-slider').getByRole('slider')).toBeVisible();
});

test('the catalog ships beside the game', async ({ page }) => {
  await page.goto(`${game}catalog.html`);
  await expect(page.getByRole('heading', { name: 'Phlame catalog', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Planet panel', exact: true })).toBeVisible();
  await expect(page.locator('app-modal[open] .modal')).toBeVisible();
  for (const title of components) await showComponent(page, title);
});

test('a cancelled build stays cancelled after a reload', async ({ page }) => {
  await standStill(page);
  await page.goto(game);
  await upgrade(page).click();
  await expect(queue(page)).toHaveCount(1);
  await upgrade(page).click();
  await expect(queue(page)).toHaveCount(2);
  await queue(page).last().getByRole('button', { name: 'Cancel' }).click();
  await expect(queue(page)).toHaveCount(1);

  await page.reload();
  await expect(planet(page)).toBeVisible();
  await expect(queue(page)).toHaveCount(1);
});

test('logout drops the save once it is confirmed, and a new game begins', async ({ page }) => {
  await page.goto(game);
  const empire = page.locator('empire-ctx');
  const first = await empire.getAttribute('id');
  await page.reload();
  await expect(empire).toHaveAttribute('id', first!);

  await logout(page);
  await expect(empire).not.toHaveAttribute('id', first!);
  await expect(empire).toHaveAttribute('id', /^E-/);
});

/** a tab that has not heard yet what the others wrote */
const hearNothing = () =>
  window.addEventListener('storage', (event) => event.stopImmediatePropagation());

test('two tabs that order at once lose no command', async ({ page, context }) => {
  await standStill(page);
  await page.goto(game);
  await expect(planet(page)).toBeVisible();
  const other = await context.newPage();
  await other.addInitScript(hearNothing);
  await other.goto(game);
  await expect(planet(other)).toBeVisible();

  // this tab takes a second between reading the save and writing it
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (!key.startsWith('phlame:')) return write.call(this, key, value);
      write.call(this, 'writing', 'yes');
      const end = performance.now() + 1000;
      while (performance.now() < end);
      write.call(this, key, value);
    };
  });
  const first = upgrade(page).click();
  await other.waitForFunction(() => localStorage.getItem('writing') === 'yes');
  await Promise.all([first, upgrade(other).click()]);

  for (const tab of [page, other]) await expect(queue(tab)).toHaveCount(2);
  await other.reload();
  await expect(queue(other)).toHaveCount(2);
});

test('a tab that still sees the save from before a command keeps that command', async ({
  page,
  context,
}) => {
  await standStill(page);
  await page.goto(game);
  await expect(planet(page)).toBeVisible();
  const other = await context.newPage();
  await other.addInitScript(hearNothing);
  await other.goto(game);
  await expect(planet(other)).toBeVisible();

  const before = await other.evaluate(() => Object.entries({ ...localStorage }));
  await upgrade(page).click();
  await expect(queue(page)).toHaveCount(1);
  await page.close();
  await other.evaluate((entries) => {
    for (const [key, value] of entries) localStorage.setItem(key, value);
  }, before);

  await upgrade(other).click();
  await expect(queue(other)).toHaveCount(2);
  await other.reload();
  await expect(queue(other)).toHaveCount(2);
});

test('a command shows in the other tab at once, and neither is loaded again', async ({
  page,
  context,
}) => {
  await standStill(page);
  await page.goto(game);
  await expect(planet(page)).toBeVisible();
  const other = await context.newPage();
  await other.goto(game);
  await expect(planet(other)).toBeVisible();
  const loads = { page: 0, other: 0 };
  page.on('load', () => loads.page++);
  other.on('load', () => loads.other++);

  await upgrade(page).click();
  await expect(queue(other)).toHaveCount(1);
  await upgrade(other).click();
  await expect(queue(other)).toHaveCount(2);
  await expect(queue(page)).toHaveCount(2);
  await expect.poll(() => loads).toEqual({ page: 0, other: 0 });
});

test('a stale logout keeps the empire another tab began', async ({ page, context }) => {
  await page.addInitScript(hearNothing);
  await page.goto(game);
  const empire = (tab: Page) => tab.locator('empire-ctx');
  const first = (await empire(page).getAttribute('id'))!;
  const other = await context.newPage();
  await other.goto(game);
  await expect(empire(other)).toHaveAttribute('id', first);
  await logout(other);
  await expect(empire(other)).not.toHaveAttribute('id', first);
  const second = (await empire(other).getAttribute('id'))!;
  await expect(empire(page)).toHaveAttribute('id', first);

  await logout(page);
  await expect(empire(page)).toHaveAttribute('id', second);
  await other.reload();
  await expect(empire(other)).toHaveAttribute('id', second);
});

const beforeTheOriginalNumbers = readFileSync(
  'src/app/engine/fixtures/before-the-original-numbers.json',
  'utf8',
);

for (const width of [390, 1280]) {
  test(`a save from other rules waits until the player plays on, at ${width} px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    // it was played in the first hours of 1970, when the ticks began
    await page.clock.install({ time: new Date('1970-01-01T01:50:00Z') });
    await page.goto(game);
    await expect(planet(page)).toBeVisible();
    await page.evaluate((text) => {
      const key = Object.keys(localStorage).find((k) => k.startsWith('phlame:'))!;
      return navigator.locks.request(key, () => localStorage.setItem(key, text));
    }, beforeTheOriginalNumbers);
    const stored = () =>
      page.evaluate(() => {
        const key = Object.keys(localStorage).find((k) => k.startsWith('phlame:'))!;
        return localStorage.getItem(key)!;
      });
    await page.reload();

    const dialog = page.getByRole('dialog', { name: 'The rules of the game have changed' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('listitem').filter({ hasText: /185,729 → / })).toBeVisible();
    await picture(page, testInfo, `a save that moves at ${width} px`);

    const [file] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'Export old save' }).click(),
    ]);
    expect(readFileSync(await file.path(), 'utf8')).toBe(beforeTheOriginalNumbers);

    // the planet starts without liquid now, so the laboratory waits for the synthesizer
    const laboratory = dialog.getByRole('listitem').filter({ hasText: /Laboratory 1.* later/ });
    const inTheOrderOfTheLog = await laboratory.textContent();
    await dialog.getByRole('checkbox', { name: 'Put my orders in a better order' }).check();
    await expect(laboratory).not.toHaveText(inTheOrderOfTheLog!);
    await picture(page, testInfo, `a save that moves in a better order at ${width} px`);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    expect(await stored()).toBe(beforeTheOriginalNumbers);

    await dialog.getByRole('button', { name: 'Play on' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(planet(page)).toBeVisible();
    await expect(lostHint(page)).toHaveCount(0);
    const commands = (text: string) =>
      (JSON.parse(text) as { empire: { log: object[] } }).empire.log;
    expect(commands(await stored())).toHaveLength(commands(beforeTheOriginalNumbers).length);
    await upgrade(page).click();
    await expect
      .poll(async () => commands(await stored()).length)
      .toBe(commands(beforeTheOriginalNumbers).length + 1);
  });
}

test('a broken save is kept and the player is pointed to Logout', async ({ page }, testInfo) => {
  await page.goto(game);
  await expect(planet(page)).toBeVisible();
  // under the lock: after the look the page takes at the save once it has started
  const spoil = () => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('phlame:'))!;
    return navigator.locks.request(key, () => localStorage.setItem(key, '{"version":1}'));
  };
  const stored = () =>
    Object.keys(localStorage)
      .filter((key) => key.startsWith('phlame:'))
      .map((key) => localStorage.getItem(key));
  await page.evaluate(spoil);
  await page.reload();
  await expect(lostHint(page)).toBeVisible();

  await upgrade(page).click();
  await expect(queue(page)).toHaveCount(0);
  await page.reload();
  await expect(lostHint(page)).toBeVisible();
  expect(await page.evaluate(stored)).toEqual(['{"version":1}']);
  await picture(page, testInfo, 'a broken save');

  await speak(page, 'Deutsch');
  await expect(page.getByText(/Über Menü → Ausloggen/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Übersicht' })).toBeVisible();

  await logout(page);
  await expect(page.getByText(/Über Menü → Ausloggen/)).toHaveCount(0);
  await expect(planet(page)).toBeVisible();
});
