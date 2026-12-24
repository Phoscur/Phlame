import { test, expect, type Page } from '@playwright/test';
import { arrive, own, tick, wider } from './game';

const dialog = (page: Page) => page.getByRole('dialog');
const row = (page: Page, index: number) => page.locator('.buildingList > li').nth(index);
const nameOf = (page: Page, index: number) => row(page, index).locator('h3 button');

test('the name opens the details, Escape closes them, and the focus comes back', async ({
  page,
}) => {
  await arrive(page, 1280);
  await nameOf(page, 1).focus();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toHaveAccessibleName('Crystal Mine');
  await expect(dialog(page).getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(nameOf(page, 1)).toBeFocused();
});

test('the picture opens them too, and the cross and the backdrop close them', async ({ page }) => {
  await arrive(page, 1280);
  await row(page, 0).locator('.building-picture').click();
  await expect(dialog(page)).toHaveAccessibleName('Metal Mine');
  await dialog(page).getByRole('button', { name: 'Close' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(nameOf(page, 0)).toBeFocused();

  await row(page, 3).locator('.building-picture').click();
  await expect(dialog(page)).toHaveAccessibleName('Solar Plant');
  await dialog(page).getByRole('heading').click();
  await expect(dialog(page)).toBeVisible();
  await page.mouse.click(5, 400);
  await expect(dialog(page)).toBeHidden();
});

test('Tab does not reach the page behind', async ({ page }) => {
  await arrive(page, 1280);
  await nameOf(page, 0).click();
  await expect(dialog(page)).toBeVisible();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    const behind = await page.evaluate(
      () => document.activeElement !== document.body && !document.activeElement?.closest('dialog'),
    );
    expect(behind).toBe(false);
  }
});

test('the details stay open and current while ticks pass', async ({ page }) => {
  await arrive(page, 1280);
  await own(page, 0);
  await nameOf(page, 0).click();
  const missing = dialog(page).locator('.building-missing');
  await expect(missing).toContainText('Missing: 135 metal, 33 crystal');
  const order = dialog(page).getByRole('button', { name: 'Queue level 2' });
  await order.focus();
  await page.clock.fastForward(tick);
  await expect(missing).toContainText('Missing: 105 metal, 13 crystal');
  await expect(order).toBeFocused();
  await page.clock.fastForward(4 * tick);
  await expect(missing).toHaveCount(0);

  await order.click();
  await expect(dialog(page).locator('.building-details-level')).toHaveText('Level 1 → 2');
  await expect(dialog(page).getByRole('button', { name: 'Queue level 3' })).toBeFocused();
  await page.clock.fastForward(8 * tick);
  await expect(dialog(page).locator('.building-details-level')).toHaveText('Level 2');
  await expect(dialog(page).getByRole('img')).toHaveAccessibleName(/^Metal Mine, level 2/);
});

test('a building is destroyed only by a second, deliberate step', async ({ page }) => {
  await arrive(page, 390);
  await nameOf(page, 1).click();
  const ask = dialog(page).getByRole('button', { name: 'Destroy', exact: true });
  const confirm = dialog(page).getByRole('button', { name: 'Destroy now' });
  const keep = dialog(page).getByRole('button', { name: 'Keep it' });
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
  await expect(confirm).toBeHidden();
  await expect(page.locator('.buildingQueue li')).toHaveCount(0);

  await ask.click();
  await confirm.click();
  await expect(dialog(page).locator('.building-details-level')).toHaveText('Level 1 → 0');
  await expect(dialog(page).getByRole('button', { name: 'Close' })).toBeFocused();
  await page.clock.fastForward(20 * tick);
  await expect(dialog(page).locator('.building-details-level')).toHaveText('Level 0');
  await page.keyboard.press('Escape');
  await expect(row(page, 1)).toContainText('Level 0');
  await expect(page.getByRole('img', { name: 'Crystal Mine, level 0, empty site' })).toBeVisible();
});

test('a higher level goes down in one step', async ({ page }) => {
  await arrive(page, 1280);
  await row(page, 0).locator('.phlame-grade-btn').click();
  await nameOf(page, 0).click();
  await dialog(page).getByRole('button', { name: 'Downgrade' }).click();
  await expect(dialog(page).locator('.building-details-level')).toHaveText('Level 1');
  await expect(page.locator('.buildingQueue li')).toHaveCount(2);
});

for (const width of [390, 320]) {
  test(`the details fit ${width} px in German, with everything they can say`, async ({ page }) => {
    await arrive(page, width, 'de');
    await own(page, 0);
    await nameOf(page, 2).click();
    await page.keyboard.press('Escape');
    await nameOf(page, 0).click();
    await dialog(page).getByRole('button', { name: 'Abreißen', exact: true }).click();
    await expect(dialog(page).getByRole('button', { name: 'Jetzt abreißen' })).toBeVisible();
    await dialog(page).evaluate((d) => d.scrollTo(0, d.scrollHeight));
    await expect(dialog(page).getByRole('button', { name: 'Schließen' })).toBeInViewport({
      ratio: 1,
    });
    const box = (await dialog(page).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.height).toBeLessThanOrEqual(844);
    expect(await dialog(page).evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0);
    expect(await wider(page)).toBe(0);
  });
}

test('the page behind is dimmed by a neutral dark, by night and by day', async ({ page }) => {
  await arrive(page, 1280);
  await nameOf(page, 0).click();
  for (const appearance of ['night', 'day']) {
    const [red, green, blue] = await dialog(page).evaluate((d, appearance) => {
      document.documentElement.dataset.appearance = appearance;
      const colour = getComputedStyle(d, '::backdrop').backgroundColor;
      const context = document.createElement('canvas').getContext('2d')!;
      context.fillStyle = colour;
      context.fillRect(0, 0, 1, 1);
      return [...context.getImageData(0, 0, 1, 1).data];
    }, appearance);
    expect([green, blue]).toEqual([red, red]);
    expect(red).toBeLessThan(40);
  }
});

test('two quick clicks on the last step destroy once, and the energy stays a number', async ({
  page,
}) => {
  await arrive(page, 1280);
  await nameOf(page, 1).click();
  await dialog(page).getByRole('button', { name: 'Destroy', exact: true }).click();
  await dialog(page)
    .getByRole('button', { name: 'Destroy now' })
    .evaluate((button: HTMLElement) => {
      button.click();
      button.click();
    });
  await expect(page.locator('.buildingQueue li')).toHaveCount(1);
  await page.clock.fastForward(20 * tick);
  await expect(dialog(page).locator('.building-details-level')).toHaveText('Level 0');
  await expect(page.locator('.energy-balance')).toHaveText(/^\+?\d+$/);
});

test('the last downgrade turns into Destroy, and the focus does not stay on it', async ({
  page,
}) => {
  await arrive(page, 1280);
  await row(page, 0).locator('.phlame-grade-btn').click();
  await nameOf(page, 0).click();
  await dialog(page).getByRole('button', { name: 'Downgrade' }).focus();
  await page.keyboard.press('Enter');
  await expect(dialog(page).getByRole('button', { name: 'Destroy', exact: true })).toBeVisible();
  await expect(dialog(page).getByRole('button', { name: 'Close' })).toBeFocused();
});
