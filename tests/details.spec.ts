import { test, expect, type Page } from '@playwright/test';
import { arrive, own, tick, wider } from './game';

const card = (page: Page, index: number) => page.locator('.buildingList > li').nth(index);
const nameOf = (page: Page, index: number) => card(page, index).locator('h3 button');
const fold = (page: Page) => page.locator('.building-fold');
const button = (page: Page, name: string) => fold(page).getByRole('button', { name, exact: true });
const levelOf = (page: Page, index: number) => card(page, index).locator('.building-level');

test('the name folds the details out below its card, and in again, and keeps the focus', async ({
  page,
}) => {
  await arrive(page, 390);
  const name = nameOf(page, 1);
  const before = (await card(page, 1).boundingBox())!;
  await name.focus();
  await page.keyboard.press('Enter');
  await expect(name).toHaveAttribute('aria-expanded', 'true');
  await expect(name).toBeFocused();
  const scene = (await card(page, 1).locator('.building-scene').boundingBox())!;
  expect(scene.height).toBe(before.height);
  expect((await fold(page).boundingBox())!.y).toBe(scene.y + scene.height);

  await page.keyboard.press('Enter');
  await expect(fold(page)).toHaveCount(0);
  await expect(name).toHaveAttribute('aria-expanded', 'false');
  await expect(name).toBeFocused();
});

test('the picture folds them out too, one card at a time, and Escape folds them in', async ({
  page,
}) => {
  await arrive(page, 1280);
  const beside = (await card(page, 1).boundingBox())!;
  await card(page, 0)
    .locator('.building-picture')
    .click({ position: { x: 40, y: 40 } });
  await expect(card(page, 0).locator('.building-fold')).toBeVisible();
  expect((await card(page, 1).boundingBox())!.height, 'its neighbour stays').toBe(beside.height);

  await nameOf(page, 3).click();
  await expect(fold(page)).toHaveCount(1);
  await expect(card(page, 3).locator('.building-fold')).toBeVisible();

  await button(page, 'Destroy').focus();
  await page.keyboard.press('Escape');
  await expect(fold(page)).toHaveCount(0);
  await expect(nameOf(page, 3)).toBeFocused();
});

test('the fold stays open and current while ticks pass', async ({ page }) => {
  await arrive(page, 1280);
  await own(page, 0);
  await nameOf(page, 0).click();
  const missing = fold(page).locator('.building-missing');
  const next = fold(page).locator('.building-scaling tbody tr').nth(1);
  await expect(missing).toContainText('Missing: 90 metal, 22 crystal');
  await expect(next).toContainText(/^2/);
  await button(page, 'Destroy').focus();
  await page.clock.fastForward(tick);
  await expect(missing).toContainText('Missing: 57 metal');
  await expect(button(page, 'Destroy')).toBeFocused();
  await page.clock.fastForward(4 * tick);
  await expect(missing).toHaveCount(0);

  await card(page, 0).getByRole('button', { name: 'Upgrade' }).click();
  await expect(levelOf(page, 0)).toHaveText('Level 1 → 2');
  await expect(next).toContainText(/^3/);
  await page.clock.fastForward(8 * tick);
  await expect(levelOf(page, 0)).toHaveText('Level 2');
});

test('a building is destroyed only by a second, deliberate step', async ({ page }) => {
  await arrive(page, 390);
  await nameOf(page, 1).click();
  const [ask, confirm, keep] = ['Destroy', 'Destroy now', 'Keep it'].map((n) => button(page, n));
  await expect(confirm).toBeHidden();

  await ask.click();
  await expect(keep).toBeFocused();
  await expect(ask).toHaveAttribute('aria-expanded', 'true');
  await page.clock.fastForward(tick);
  await expect(confirm).toBeVisible();
  await keep.click();
  await expect(confirm).toBeHidden();
  await expect(ask).toBeFocused();

  await ask.click();
  await page.keyboard.press('Escape');
  await nameOf(page, 1).click();
  await expect(ask).toBeVisible();
  await expect(confirm).toBeHidden();
  await expect(page.locator('.buildingQueue li')).toHaveCount(0);

  await ask.click();
  await confirm.click();
  await expect(levelOf(page, 1)).toHaveText('Level 1 → 0');
  await expect(nameOf(page, 1)).toBeFocused();
  await page.clock.fastForward(20 * tick);
  await expect(levelOf(page, 1)).toHaveText('Level 0');
  await expect(page.getByRole('img', { name: 'Crystal Mine, not built' })).toBeVisible();
});

test('two quick clicks on the last step destroy once, and the energy stays a number', async ({
  page,
}) => {
  await arrive(page, 1280);
  await nameOf(page, 1).click();
  await button(page, 'Destroy').click();
  await button(page, 'Destroy now').evaluate((confirm: HTMLElement) => {
    confirm.click();
    confirm.click();
  });
  await expect(page.locator('.buildingQueue li')).toHaveCount(1);
  await page.clock.fastForward(20 * tick);
  await expect(levelOf(page, 1)).toHaveText('Level 0');
  await expect(page.locator('.energy-balance')).toHaveText(/^\+?\d+$/);
});

test('the last downgrade turns into Destroy, and the focus does not stay on it', async ({
  page,
}) => {
  await arrive(page, 1280);
  await card(page, 0).locator('.phlame-grade-btn').click();
  await nameOf(page, 0).click();
  await button(page, 'Downgrade').focus();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Destroy')).toBeVisible();
  await expect(nameOf(page, 0)).toBeFocused();
  await expect(levelOf(page, 0)).toHaveText('Level 1');
  await expect(page.locator('.buildingQueue li')).toHaveCount(2);
});

for (const width of [390, 320]) {
  test(`the fold fits ${width} px in German, with everything it can say`, async ({ page }) => {
    await arrive(page, width, 'de');
    await own(page, 0);
    await nameOf(page, 0).click();
    const ask = button(page, 'Abreißen');
    const target = (await ask.boundingBox())!;
    expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(44);
    await ask.click();
    await expect(button(page, 'Jetzt abreißen')).toBeVisible();
    const spills = await fold(page).evaluate((all) =>
      [all, ...all.querySelectorAll('*')]
        .filter((part) => part.scrollWidth > part.clientWidth && part.clientWidth > 1)
        .map((part) => part.className),
    );
    expect(spills).toEqual([]);
    expect(await wider(page)).toBe(0);
  });
}

test('the way down is a symbol on a phone, and a symbol with its word in a wide place', async ({
  page,
}) => {
  await arrive(page, 390);
  await nameOf(page, 0).click();
  const word = button(page, 'Destroy').locator('span');
  expect((await word.boundingBox())!.width).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 1280, height: 844 });
  expect((await word.boundingBox())!.width).toBeGreaterThan(40);
});

test('a mine works at the output the player sets, also after the page was loaded again', async ({
  page,
}) => {
  await arrive(page, 390);
  const output = fold(page).getByRole('combobox', { name: 'Output' });
  const share = card(page, 0).locator('.building-speed');
  await nameOf(page, 0).click();
  await expect(output).toHaveValue('100');
  await output.selectOption('0%');
  await expect(share).toHaveText('Output 0%');
  await expect(fold(page).locator('.building-stopped')).toBeVisible();
  await page.clock.runFor(3 * tick);
  await expect(output, 'a tick leaves it as it was set').toHaveValue('0');

  await page.reload();
  await expect(share).toHaveText('Output 0%');
  await nameOf(page, 0).click();
  await output.selectOption('100%');
  await expect(share).toHaveCount(0);
});
