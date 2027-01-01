import { readFile } from 'node:fs/promises';
import { test, expect, type Page, type TestInfo } from '@playwright/test';
import { openMenu, speak } from './menu';

/* A save leaves the static build as a file and comes back: playwright.config.ts builds and
 * serves it under a sub-path. */
const game = 'http://localhost:4300/Phlame/';

const empire = (page: Page) => page.locator('empire-ctx');
const queue = (page: Page) => page.locator('.buildingQueue li');
const session = (page: Page) => page.locator('app-session');
const refusal = (page: Page) => session(page).getByRole('alert');
const question = (page: Page) => session(page).locator('.save-question .modal');
const metal = (page: Page) => page.locator('ph-resources .resource-amount').first();
const stored = (page: Page) =>
  page.evaluate(() =>
    Object.keys(localStorage)
      .filter((key) => key.startsWith('phlame:'))
      .map((key) => localStorage.getItem(key)),
  );

/** for the reviewer: attached to the test in the playwright-report artifact */
async function picture(page: Page, testInfo: TestInfo, name: string) {
  const body = await page.screenshot();
  await testInfo.attach(name, { body, contentType: 'image/png' });
}

async function exportSave(page: Page) {
  const leaving = page.waitForEvent('download');
  await session(page).getByRole('button', { name: 'Export save' }).click();
  const file = await leaving;
  return { name: file.suggestedFilename(), text: await readFile(await file.path(), 'utf8') };
}

async function importSave(page: Page, text: string, entry = 'Import save') {
  const choosing = page.waitForEvent('filechooser');
  await session(page).getByRole('button', { name: entry }).click();
  await (
    await choosing
  ).setFiles({ name: 'save.json', mimeType: 'application/json', buffer: Buffer.from(text) });
}

async function logout(page: Page) {
  await session(page).getByRole('button', { name: 'Logout' }).click();
  await session(page).locator('app-modal[name=logout] .submit').click();
}

const start = new Date('2026-12-24T18:00:00Z');
const tick = 10_000;

test('a save leaves as a file and the planet comes back as it left', async ({ page }, testInfo) => {
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + tick / 10));
  await page.goto(game);
  const id = (await empire(page).getAttribute('id'))!;
  for (const orders of [1, 2]) {
    await page.getByRole('button', { name: 'Upgrade' }).first().click();
    await expect(queue(page)).toHaveCount(orders);
  }
  await page.clock.fastForward(tick);
  await expect(queue(page).filter({ hasText: /Level 3.*10s/ })).toBeVisible();
  const amount = (await metal(page).textContent())!;

  await openMenu(page);
  const file = await exportSave(page);
  expect(file.name).toMatch(new RegExp(`^phlame-${id}-\\d+\\.json$`));
  await logout(page);
  await expect(empire(page)).not.toHaveAttribute('id', id);
  await expect(queue(page)).toHaveCount(0);
  const other = (await empire(page).getAttribute('id'))!;

  await openMenu(page);
  await importSave(page, file.text);
  await expect(question(page)).toContainText(other);
  await expect(question(page)).toContainText(`${id} (2 orders`);
  await picture(page, testInfo, 'an import asks before it replaces');
  await question(page).getByRole('button', { name: 'Confirm' }).click();

  await expect(empire(page)).toHaveAttribute('id', id);
  await expect(queue(page).filter({ hasText: /Level 3.*10s/ })).toBeVisible();
  await expect(metal(page)).toHaveText(amount);

  // it is a game again, not a picture of one
  await page.getByRole('button', { name: 'Upgrade' }).first().click();
  await expect(queue(page)).toHaveCount(2);
});

test('a refused or cancelled import leaves the stored save as it was', async ({
  page,
}, testInfo) => {
  await page.goto(game);
  await expect(empire(page)).toHaveAttribute('id', /^E-/);
  await openMenu(page);
  const { text } = await exportSave(page);
  const before = await stored(page);
  expect(before).toEqual([text]);

  const { empire: snapshot } = JSON.parse(text);
  const richer = JSON.parse(text);
  richer.empire.entities[0].stock.resources[0].amount += 1;
  const refused: [string, RegExp][] = [
    ['{}', /not a Phlame save/],
    [JSON.stringify(richer), /replaying the orders/],
  ];
  for (const [file, message] of refused) {
    await importSave(page, file);
    await expect(refusal(page)).toHaveText(message);
    await expect(question(page)).toHaveCount(0);
  }
  await picture(page, testInfo, 'an edited save is refused');

  // replay proves the rules, not the names: an empire called like markup stays text
  await importSave(page, text.replaceAll(snapshot.id, '<b class=planted>E</b>'));
  await expect(refusal(page)).toBeHidden();
  await expect(question(page)).toContainText('<b class=planted>E</b>');
  await expect(page.locator('.planted')).toHaveCount(0);
  await question(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(question(page)).toBeHidden();
  expect(await stored(page)).toEqual(before);
});

test('an import from other rules asks how to move on before it does', async ({ page }) => {
  await page.goto(game);
  await expect(empire(page)).toHaveAttribute('id', /^E-/);
  await openMenu(page);
  const { text } = await exportSave(page);
  const older = JSON.parse(text);
  older.empire.entities[0].stock.resources[0].amount += 1;
  const file = JSON.stringify(older).replaceAll(older.universe, 'deadbeef');

  await importSave(page, file);
  await question(page).getByRole('button', { name: 'Confirm' }).click();
  const moving = page.getByRole('dialog', { name: 'The rules of the game have changed' });
  await expect(moving).toBeVisible();
  expect(JSON.parse((await stored(page))[0]!)).toEqual(JSON.parse(file));

  await moving.getByRole('button', { name: 'Play on' }).click();
  await expect(moving).toHaveCount(0);
  expect(JSON.parse((await stored(page))[0]!).universe).toBe(older.universe);
});

test('an import asks again when another tab went on playing', async ({ page, context }) => {
  // this tab has not heard yet what the other one wrote
  await page.addInitScript(() =>
    window.addEventListener('storage', (event) => event.stopImmediatePropagation()),
  );
  // no tick passes in either tab, or the order would be done
  await page.clock.setFixedTime(start);
  await page.goto(game);
  const id = (await empire(page).getAttribute('id'))!;
  await openMenu(page);
  const { text } = await exportSave(page);
  await importSave(page, text);
  await expect(question(page)).not.toContainText('1 order');

  const other = await context.newPage();
  await other.goto(game);
  await other.getByRole('button', { name: 'Upgrade' }).first().click();
  await expect(queue(other)).toHaveCount(1);
  const progress = await stored(other);

  await question(page).getByRole('button', { name: 'Confirm' }).click();
  await expect(question(page)).toContainText('changed in another tab');
  await expect(question(page)).toContainText(`${id} (1 order`);
  expect(await stored(page)).toEqual(progress);

  await question(page).getByRole('button', { name: 'Confirm' }).click();
  await expect(question(page)).toHaveCount(0);
  await expect(queue(page)).toHaveCount(0);
  expect(await stored(page)).toEqual([text]);
});

test('a good file is a way out of a broken save, in German too', async ({ page }) => {
  await page.goto(game);
  const id = (await empire(page).getAttribute('id'))!;
  await openMenu(page);
  const { text } = await exportSave(page);
  // under the lock: after the look the page takes at the save once it has started
  const spoil = () => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('phlame:'))!;
    return navigator.locks.request(key, () => localStorage.setItem(key, '{"version":1}'));
  };
  await page.evaluate(spoil);
  await page.reload();
  await expect(page.getByText(/could not be loaded/)).toBeVisible();
  await openMenu(page);
  expect(await exportSave(page)).toEqual({
    name: 'phlame-broken-save.json',
    text: '{"version":1}',
  });

  await speak(page, 'Deutsch');
  await page.reload();
  await openMenu(page);
  await importSave(page, '{}', 'Spielstand importieren');
  await expect(refusal(page)).toHaveText(/kein Phlame-Spielstand/);
  await importSave(page, text, 'Spielstand importieren');
  await expect(question(page)).toContainText('der nicht geladen werden kann');
  await question(page).getByRole('button', { name: 'Bestätigen' }).click();

  await expect(empire(page)).toHaveAttribute('id', id);
  await expect(page.getByText(/konnte nicht geladen werden/)).toHaveCount(0);
});

test('the served game keeps its save on the server and offers no file', async ({ page }) => {
  await page.goto('/');
  await openMenu(page);
  await expect(session(page).getByRole('button', { name: 'Logout' })).toBeVisible();
  await expect(session(page).getByRole('button', { name: /save/ })).toHaveCount(0);
});
