import { test, expect, type Page } from '@playwright/test';
import { arrive, own, tick, wider } from './game';

const rows = (page: Page) => page.locator('.buildingList > li');
const rowOf = (page: Page, name: string) =>
  rows(page).filter({ has: page.getByRole('heading', { name }) });
const picture = (page: Page, title: string) => page.getByRole('img', { name: title, exact: true });

const boxes = (page: Page) =>
  rows(page).evaluateAll((all) =>
    all.map((card) => {
      const { x, y, width, height } = card.getBoundingClientRect();
      const picture = card.querySelector('.building-picture')!.getBoundingClientRect();
      const fills = picture.x === x && picture.y === y && picture.width === width;
      return { x, y, width, height, fills };
    }),
  );

const moving = (page: Page) =>
  rows(page).evaluateAll((all) =>
    all.map(
      (card) =>
        document
          .getAnimations()
          .filter(({ playState }) => playState === 'running')
          .filter((a) => card.contains((a.effect as KeyframeEffect).target)).length > 0,
    ),
  );

/** marks the pictures on the page, and counts later which of them are still the same nodes */
const mark = (page: Page) =>
  page
    .locator('.buildingList .phb')
    .evaluateAll((all) => all.forEach((scene) => scene.setAttribute('data-marked', '')));
const marked = (page: Page) =>
  page
    .locator('.buildingList .phb')
    .evaluateAll((all) => all.map((scene) => scene.hasAttribute('data-marked')));

const spilling = (page: Page) =>
  rows(page).evaluateAll((all) =>
    all
      .filter((row) => {
        const rightOf = (part: Element) => part.getBoundingClientRect().right;
        const end = rightOf(row) + 0.5;
        const button = row.querySelector('.phlame-grade-btn')!.getBoundingClientRect().left + 0.5;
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
  const next = rowOf(page, 'Metal Mine').locator('.phlame-grade-btn');
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(next).toHaveAccessibleName('Upgrade Metal Mine to level 3');
  await page.clock.fastForward(tick);
  await expect(picture(page, 'Metal Mine, level 1, under construction')).toBeVisible();
  await expect(next).toBeFocused();
});

test('a wait shows only while the stock is too small', async ({ page }) => {
  await arrive(page, 390);
  const wait = rows(page).locator('.building-wait');
  await expect(wait).toHaveCount(0);
  await own(page, 0);
  await expect(wait).toHaveCount(4);
  await expect(wait.first()).toHaveText(/^\s*Could start in\s+(\d+[hms] ?)+$/);
});

test('two cards stand in a row of 744 px, and one on a phone, filled by their pictures', async ({
  page,
}) => {
  await arrive(page, 1280);
  const wide = await boxes(page);
  expect(wide.map(({ width, height, fills }) => [width, height, fills])).toEqual(
    Array(4).fill([366, 214, true]),
  );
  expect(wide.map(({ x }) => x === wide[0].x)).toEqual([true, false, true, false]);
  expect([wide[1].y, wide[3].y]).toEqual([wide[0].y, wide[2].y]);

  await page.setViewportSize({ width: 390, height: 844 });
  const phone = await boxes(page);
  expect(phone.map(({ x, width, fills }) => [x, width, fills])).toEqual(
    Array(4).fill([12, 366, true]),
  );
  await expect(rows(page).locator('.building-time:visible')).toHaveCount(4);
});

test('the text of a card is light on dark ground by day too', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('appearance', 'day'));
  await arrive(page, 390);
  const metal = rowOf(page, 'Metal Mine');
  const light = 'rgb(241, 241, 229)';
  await expect(metal.locator('.building-name')).toHaveCSS('color', light);
  await expect(page.getByRole('heading', { name: 'Buildings' })).not.toHaveCSS('color', light);
});

for (const width of [390, 320]) {
  test(`no row spills over at ${width} px, in German and with a wait`, async ({ page }) => {
    await arrive(page, width, 'de');
    await own(page, 0);
    await expect(rows(page).locator('.building-wait')).toHaveCount(4);
    await rowOf(page, 'Metallmine').locator('.phlame-grade-btn').click();
    await expect(rowOf(page, 'Metallmine')).toContainText('Stufe 1 → 2');
    expect(await spilling(page)).toEqual([]);
    expect(await wider(page)).toBe(0);
  });
}

test('only a running building in view moves, and none for those who ask for less motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await arrive(page, 1280);
  await expect.poll(() => moving(page)).toEqual([true, true, false, true]);
  const firstAndLast = async () => (await moving(page)).filter((_, i) => i % 3 === 0);
  await page.setViewportSize({ width: 390, height: 500 });
  await expect.poll(firstAndLast).toEqual([true, false]);
  await rows(page).last().scrollIntoViewIfNeeded();
  await expect.poll(firstAndLast).toEqual([false, true]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await moving(page)).toEqual([false, false, false, false]);
});

test('what moves is a layer above the still picture, and a tick does not restart it', async ({
  page,
}) => {
  await arrive(page, 1280);
  const movements = () =>
    page.evaluate(() =>
      document
        .getAnimations()
        .map(({ effect, startTime }) => ({ effect: effect as KeyframeEffect, startTime }))
        .filter(({ effect }) => effect.target?.closest('.phb'))
        .map(({ effect, startTime }) => ({
          partOf: effect.target!.parentElement!.className,
          startTime,
        })),
    );
  await expect.poll(async () => (await movements()).every((m) => m.startTime !== null)).toBe(true);
  const before = await movements();
  expect(before.length).toBeGreaterThan(0);
  expect(new Set(before.map(({ partOf }) => partOf))).toEqual(new Set(['phb']));
  const metal = page.locator('.resource-amount').first();
  const stock = await metal.textContent();
  await page.clock.fastForward(tick);
  await expect(metal).not.toHaveText(stock!);
  expect(await movements()).toEqual(before);
});
