import { test, expect, type Page } from '@playwright/test';
import { arrive, own, tick, wider } from './game';

const rows = (page: Page) => page.locator('.buildingList > li');
const rowOf = (page: Page, name: string) =>
  rows(page).filter({ has: page.getByRole('heading', { name }) });
const picture = (page: Page, title: string) => page.getByRole('img', { name: title, exact: true });

const pictureWidths = (page: Page) =>
  page
    .locator('.building-picture svg')
    .evaluateAll((all) => all.map((svg) => Math.round(svg.getBoundingClientRect().width)));

/** marks the pictures on the page, and counts later which of them are still the same nodes */
const mark = (page: Page) =>
  page
    .locator('.building-picture svg')
    .evaluateAll((all) => all.forEach((svg) => svg.setAttribute('data-marked', '')));
const marked = (page: Page) =>
  page
    .locator('.building-picture svg')
    .evaluateAll((all) => all.map((svg) => svg.hasAttribute('data-marked')));

const spilling = (page: Page) =>
  rows(page).evaluateAll((all) =>
    all
      .filter((row) => {
        const rightOf = (part: Element) => part.getBoundingClientRect().right;
        const end = rightOf(row) + 0.5;
        const button = row.querySelector('button')!.getBoundingClientRect().left + 0.5;
        const price = row.querySelectorAll('.building-cost > span, .building-time, .building-wait');
        return (
          [...price].some((part) => rightOf(part) > button) ||
          [...row.querySelectorAll('h3, p, button')].some((part) => rightOf(part) > end)
        );
      })
      .map((row) => row.textContent),
  );

test('a picture follows the queue, and a tick leaves the others alone', async ({ page }) => {
  await arrive(page, 1280);
  await mark(page);
  await rowOf(page, 'Metal Mine').getByRole('button', { name: 'Upgrade' }).click();
  await expect(rowOf(page, 'Metal Mine')).toContainText('Level 1 → 2');
  await expect(picture(page, 'Metal Mine, level 1, running')).toBeVisible();

  await page.clock.fastForward(tick);
  await expect(picture(page, 'Metal Mine, level 1, under construction')).toBeVisible();
  expect(await marked(page)).toEqual([false, true, true, true]);

  await page.clock.fastForward(5 * tick);
  await expect(picture(page, 'Metal Mine, level 2, running')).toBeVisible();
  expect(await marked(page)).toEqual([false, true, true, true]);
});

test('the button of the next level keeps the focus over a click and a tick', async ({ page }) => {
  await arrive(page, 1280);
  const next = rowOf(page, 'Metal Mine').getByRole('button').first();
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(next).toHaveAccessibleName('Upgrade Metal Mine to level 3');
  await page.clock.fastForward(tick);
  await expect(picture(page, 'Metal Mine, level 1, under construction')).toBeVisible();
  await expect(next).toBeFocused();
});

test('a building can still be destroyed', async ({ page }) => {
  await arrive(page, 390);
  const crystal = rowOf(page, 'Crystal Mine');
  await crystal.getByRole('button', { name: 'Destroy' }).click();
  await page.clock.fastForward(20 * tick);
  await expect(crystal).toContainText('Level 0');
  await expect(picture(page, 'Crystal Mine, level 0, empty site')).toBeVisible();
  await expect(crystal.getByRole('button')).toHaveCount(1);
  await expect(crystal.getByRole('button')).toHaveAccessibleName('Build Crystal Mine, level 1');
});

test('a wait shows only while the stock is too small', async ({ page }) => {
  await arrive(page, 390);
  const wait = rows(page).locator('.building-wait');
  await expect(wait).toHaveCount(0);
  await own(page, 0);
  await expect(wait).toHaveCount(4);
  await expect(wait.first()).toHaveText(/^\s*Time until the stock is enough\s+(\d+[hms] ?)+$/);
});

test('the pictures are large, and the phone shows the build time too', async ({ page }) => {
  await arrive(page, 1280);
  expect(await pictureWidths(page)).toEqual([144, 144, 144, 144]);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await pictureWidths(page)).toEqual([104, 104, 104, 104]);
  await expect(rows(page).locator('.building-time:visible')).toHaveCount(4);
});

for (const width of [390, 320]) {
  test(`no row spills over at ${width} px, in German and with a wait`, async ({ page }) => {
    await arrive(page, width, 'de');
    await own(page, 0);
    await expect(rows(page).locator('.building-wait')).toHaveCount(4);
    await rowOf(page, 'Metallmine').getByRole('button').first().click();
    await expect(rowOf(page, 'Metallmine')).toContainText('Rückbauen');
    expect(await spilling(page)).toEqual([]);
    expect(await wider(page)).toBe(0);
  });
}

test('the pictures stand still for those who ask for less motion', async ({ page }) => {
  const moving = () =>
    page.evaluate(
      () =>
        document
          .getAnimations()
          .filter((a) => ((a.effect as KeyframeEffect).target as Element | null)?.closest('.phb'))
          .length,
    );
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await arrive(page, 1280);
  expect(await moving()).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await moving()).toBe(0);
});
