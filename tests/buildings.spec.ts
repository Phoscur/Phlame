import { test, expect, type Page } from '@playwright/test';
import { arrive, later, own, tick, wider } from './game';

const rows = (page: Page) => page.locator('.buildingList > li:visible');
const rowOf = (page: Page, name: string) =>
  rows(page).filter({ has: page.getByRole('heading', { name }) });
/** what the planet has all it needs for */
const possible = (page: Page) =>
  rows(page).locator('.phlame-grade-btn[aria-disabled=false]').count();
const picture = (page: Page, title: string) => page.getByRole('img', { name: title, exact: true });

const boxes = (page: Page) =>
  rows(page).evaluateAll((all) =>
    all.map((card) => {
      const { x, y, width, height } = card.getBoundingClientRect();
      const picture = card.querySelector('.building-picture')!.getBoundingClientRect();
      const fills =
        picture.x === x &&
        picture.y === y &&
        picture.width === width &&
        picture.bottom >= y + height;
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
        const boxOf = (part: string) => row.querySelector(part)!.getBoundingClientRect();
        const [scene, name, level, price, button] = [
          '.building-scene',
          'h3 button',
          '.building-level',
          '.building-price',
          '.phlame-grade-btn',
        ].map(boxOf);
        return (
          name.right > button.left ||
          level.right > price.left ||
          price.bottom > button.top ||
          price.right > scene.right ||
          button.right > scene.right
        );
      })
      .map((row) => row.textContent),
  );

test('a picture follows the queue, and a tick leaves the others alone', async ({ page }) => {
  await arrive(page, 1280);
  await later(page);
  await mark(page);
  await rowOf(page, 'Metal Mine').getByRole('button', { name: 'Upgrade' }).click();
  await expect(rowOf(page, 'Metal Mine')).toContainText('Level 5 → 6');
  await expect(picture(page, 'Metal Mine, level 5, running')).toBeVisible();

  await page.clock.fastForward(tick);
  await expect(picture(page, 'Metal Mine, level 5, under construction')).toBeVisible();
  const [ordered, ...others] = await marked(page);
  expect(ordered).toBe(false);
  expect(others).not.toContain(false);

  await page.clock.fastForward(5 * tick);
  await expect(picture(page, 'Metal Mine, level 6, running')).toBeVisible();
  expect((await marked(page)).slice(1)).not.toContain(false);
});

test('the button of the next level keeps the focus over a click and a tick', async ({ page }) => {
  await arrive(page, 1280);
  await later(page);
  const next = rowOf(page, 'Metal Mine').locator('.phlame-grade-btn');
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(next).toHaveAccessibleName('Upgrade Metal Mine to level 7');
  await page.clock.fastForward(tick);
  await expect(picture(page, 'Metal Mine, level 5, under construction')).toBeVisible();
  await expect(next).toBeFocused();
});

test('the button says when the level would be done, and marks a stock that is too small', async ({
  page,
}) => {
  await arrive(page, 390);
  await later(page);
  const done = rows(page).locator('.building-done');
  const short = rows(page).locator('.building-done.text-short');
  await expect(short).toHaveCount(0);
  await expect(done.first()).toHaveText('20s');
  await own(page, 0);
  await expect(short).toHaveCount(await possible(page));
  await expect(done.first()).toHaveText(/^(\d+[hms] ?)+$/);
  await expect(done.first()).not.toHaveText('20s');
  await expect(rows(page).locator('.building-price .building-time').first()).toContainText('20s');
});

test('two cards stand in a row of 744 px, and one on a phone, filled by their pictures', async ({
  page,
}) => {
  await arrive(page, 1280);
  const wide = await boxes(page);
  expect(wide.map(({ width, height, fills }) => [width, height, fills])).toEqual(
    wide.map(() => [366, 196, true]),
  );
  expect(wide.map(({ x }) => x === wide[0].x)).toEqual(wide.map((_, i) => i % 2 === 0));
  expect([wide[1].y, wide[3].y]).toEqual([wide[0].y, wide[2].y]);

  await page.setViewportSize({ width: 390, height: 844 });
  const phone = await boxes(page);
  expect(phone.map(({ x, width, fills }) => [x, width, fills])).toEqual(
    phone.map(() => [12, 366, true]),
  );
  await expect(rows(page).locator('.building-time:visible')).toHaveCount(await rows(page).count());
  const [scene, price] = await Promise.all(
    ['.building-scene', '.building-price'].map((part) =>
      rows(page).first().locator(part).boundingBox(),
    ),
  );
  expect(price!.y - scene!.y, 'the price stands at the top right').toBe(8);
  expect(scene!.x + scene!.width - price!.x - price!.width).toBe(10);
});

test('the buttons of all cards have one size, and every name one line', async ({ page }) => {
  await arrive(page, 1280, 'de');
  const heights = (part: string) =>
    rows(page)
      .locator(part)
      .evaluateAll((all) => [...new Set(all.map((one) => one.getBoundingClientRect().height))]);
  const sizes = (part: string) =>
    rows(page)
      .locator(part)
      .evaluateAll((all) => [
        ...new Set(all.map((one) => `${one.clientWidth} x ${one.getBoundingClientRect().height}`)),
      ]);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await sizes('.phlame-grade-btn')).toEqual(['124 x 44']);
    expect(await heights('h3 button')).toEqual([24]);
  }
});

test('the text of a card is dark with a light outline by day', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('appearance', 'day'));
  await arrive(page, 390);
  const metal = rowOf(page, 'Metal Mine');
  const panel = 'rgb(255, 254, 246)';
  await expect(metal.locator('.phlame-grade-btn')).toHaveCSS('background-color', panel);
  for (const text of ['.building-level', '.building-price', 'h3 button']) {
    await expect(metal.locator(text)).toHaveCSS('color', 'rgb(25, 47, 55)');
    const outline = await metal.locator(text).evaluate((e) => getComputedStyle(e).textShadow);
    expect(outline).toContain(panel);
  }
});

for (const width of [390, 320]) {
  test(`no row spills over at ${width} px, in German and with a wait`, async ({ page }) => {
    await arrive(page, width, 'de');
    await own(page, 0);
    await expect(rows(page).locator('.building-done.text-short')).toHaveCount(await possible(page));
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
  const builtAndRunning = async () =>
    (await moving(page)).flatMap((moves, i) => (moves ? [i] : []));
  await expect.poll(builtAndRunning).toEqual([0, 1, 3]);
  const solar = 3;
  const mineAndSolar = async () => {
    const all = await moving(page);
    return [all[0], all[solar]];
  };
  await page.setViewportSize({ width: 390, height: 500 });
  await expect.poll(mineAndSolar).toEqual([true, false]);
  await rows(page).nth(solar).scrollIntoViewIfNeeded();
  await expect.poll(mineAndSolar).toEqual([false, true]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await moving(page)).not.toContain(true);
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
