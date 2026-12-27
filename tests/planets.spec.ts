import { test, expect, type Locator, type Page } from '@playwright/test';
import { arrive, tick, visitPlanets, wider } from './game';
import { closeMenu, menuButton, openMenu, speak } from './menu';

const row = (page: Page) => page.locator('.planet-columns');
const columns = (page: Page) => page.locator('.planet-column');
const names = (page: Page) => page.getByRole('navigation', { name: /^Planet(s|en)$/ });
const inView = (page: Page) => names(page).locator('[aria-current=true]');
const upgrades = (column: Locator) => column.locator('.buildingList .phlame-grade-btn:visible');
const slot = (column: Locator) => column.locator('.queue-slot').last();

const wholeColumns = (page: Page) =>
  row(page).evaluate((e) => {
    const { left, right } = e.getBoundingClientRect();
    return [...e.children]
      .map((column) => column.getBoundingClientRect())
      .map((box, index) => ({ box, number: index + 1 }))
      .filter(({ box }) => box.left >= left - 1 && box.right <= right + 1)
      .map(({ number }) => number);
  });

const addAPlanet = (page: Page) =>
  row(page).evaluate((e) => {
    const another = e.lastElementChild!.cloneNode() as Element;
    another.id = `another-${e.children.length}`;
    e.append(another);
  });

const scrolledDown = (column: Locator) => column.evaluate((e) => e.scrollTop);

const placeInColumn = async (column: Locator, part: Locator) => {
  const [stock, box] = [column.locator('header'), part];
  const bar = (await stock.boundingBox())!;
  return (await box.boundingBox())!.y - (bar.y + bar.height);
};

test('three planets fit beside the open menu at 1440 px, and four at 1920 px', async ({ page }) => {
  await visitPlanets(page, 1440);
  await openMenu(page);
  await expect.poll(() => wholeColumns(page)).toEqual([1, 2, 3]);
  await expect(names(page)).toBeHidden();
  const widths = await columns(page).evaluateAll((all) =>
    all.map((e) => Math.round(e.getBoundingClientRect().width)),
  );
  expect(widths).toEqual([400, 400, 400]);

  await addAPlanet(page);
  await expect(names(page)).toBeVisible();
  expect(await wholeColumns(page)).toEqual([1, 2, 3]);

  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect(names(page)).toBeHidden();
  expect(await wholeColumns(page)).toEqual([1, 2, 3, 4]);
  await addAPlanet(page);
  await expect(names(page)).toBeVisible();
  expect(await wholeColumns(page)).toEqual([1, 2, 3, 4]);
});

test('a phone shows one planet, and a sideways move stops on a planet', async ({ page }) => {
  await visitPlanets(page, 390);
  expect(await wholeColumns(page)).toEqual([1]);
  expect((await columns(page).first().boundingBox())!.width).toBe(390);
  await expect(inView(page)).toHaveText('Planet 1');

  await row(page).evaluate((e) => e.scrollBy({ left: 260 }));
  await expect.poll(() => row(page).evaluate((e) => e.scrollLeft)).toBe(390);
  expect(await wholeColumns(page)).toEqual([2]);
  await expect(inView(page)).toHaveText('Planet 2');
});

test('the row of names leads to a planet by click and by key', async ({ page }) => {
  await visitPlanets(page, 390);
  await names(page).getByRole('button', { name: 'Planet 3' }).click();
  await expect.poll(() => wholeColumns(page)).toEqual([3]);
  await expect(inView(page)).toHaveText('Planet 3');
  await names(page).getByRole('button', { name: 'Planet 2' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => wholeColumns(page)).toEqual([2]);
  await expect(inView(page)).toHaveText('Planet 2');
});

test('the last planet can be chosen where it never reaches the left edge', async ({ page }) => {
  await visitPlanets(page, 900);
  expect(await wholeColumns(page)).toEqual([1, 2]);
  await names(page).getByRole('button', { name: 'Planet 3' }).click();
  await expect.poll(() => wholeColumns(page)).toEqual([2, 3]);
  await page.clock.fastForward(tick);
  await expect(columns(page).last().locator('.resource-amount').first()).not.toHaveText('10,000');
  await expect(inView(page)).toHaveText('Planet 3');
});

test('each stock stays at the top of its own planet', async ({ page }) => {
  await visitPlanets(page, 1440, 500);
  const top = (await row(page).boundingBox())!.y;
  for (const [index, down] of [120, 0, 150].entries()) {
    await columns(page)
      .nth(index)
      .evaluate((e, top) => e.scrollTo(0, top), down);
  }
  await expect
    .poll(() => Promise.all([0, 1, 2].map((n) => scrolledDown(columns(page).nth(n)))))
    .toEqual([120, 0, 150]);
  for (const column of await columns(page).all()) {
    expect((await column.locator('header').boundingBox())!.y).toBe(top);
  }
  const page$ = await page.evaluate(() => {
    const { scrollWidth, clientWidth, scrollHeight, clientHeight } = document.documentElement;
    return { sideways: scrollWidth - clientWidth, down: scrollHeight - clientHeight };
  });
  expect(page$).toEqual({ sideways: 0, down: 0 });
});

for (const width of [390, 900, 1440]) {
  test(`no stock lies under the button of the menu at ${width} px`, async ({ page }) => {
    await visitPlanets(page, width);
    await closeMenu(page);
    const button = (await menuButton(page).boundingBox())!;
    for (const [index, column] of (await columns(page).all()).entries()) {
      const name = names(page).getByRole('button').nth(index);
      if (await name.isVisible()) await name.click();
      await expect.poll(() => wholeColumns(page)).toContain(index + 1);
      const covered = await column
        .locator('.stock')
        .evaluateAll(
          (cells, { x, y, width, height }) =>
            cells
              .map((cell) => cell.getBoundingClientRect())
              .filter(
                (c) => c.left < x + width && c.right > x && c.top < y + height && c.bottom > y,
              ).length,
          button,
        );
      expect(covered).toBe(0);
    }
  });
}

test('the size of the stock and the title follow the column, not the window', async ({ page }) => {
  await visitPlanets(page, 1440);
  const sizes = () =>
    columns(page)
      .first()
      .evaluate((column) =>
        ['.resource-amount', '[data-link-target=planet] h2', '[data-link-target=buildings] h2'].map(
          (part) => getComputedStyle(column.querySelector(part)!).fontSize,
        ),
      );
  expect(await sizes()).toEqual(['14px', '36px', '20px']);
  await page.setViewportSize({ width: 3840, height: 900 });
  await expect.poll(sizes).toEqual(['20px', '60px', '24px']);
});

test('a tick moves nothing, takes no focus and closes nothing', async ({ page }) => {
  await visitPlanets(page, 390, 600);
  await names(page).getByRole('button', { name: 'Planet 2' }).click();
  await expect.poll(() => wholeColumns(page)).toEqual([2]);
  const second = columns(page).nth(1);
  await upgrades(second).nth(0).click();
  await upgrades(second).nth(3).click();
  await slot(second).click();
  await expect(slot(second)).toHaveAttribute('aria-expanded', 'true');
  const line = second.locator('.queue-detail').filter({ visible: true });
  await expect(line).toHaveCount(1);
  const metal = second.locator('.stock').first();
  await second.evaluate((e) => e.scrollTo(0, 150));
  await expect.poll(() => scrolledDown(second)).toBe(150);

  const amount = await metal.locator('.resource-amount').textContent();
  await page.clock.fastForward(tick);
  await expect(metal.locator('.resource-amount')).not.toHaveText(amount!);
  expect(await scrolledDown(second)).toBe(150);
  expect(await wholeColumns(page)).toEqual([2]);
  await expect(slot(second)).toBeFocused();
  await expect(slot(second)).toHaveAttribute('aria-expanded', 'true');
  await expect(line).toHaveCount(1);
  await metal.click();
  await expect(line).toHaveCount(0);
  await page.clock.fastForward(tick);
  await expect(metal).toBeFocused();
  await expect(metal).toHaveAttribute('aria-expanded', 'true');
  await expect(inView(page)).toHaveText('Planet 2');
});

test('the links in the menu lead to the planet in view, below its stock', async ({ page }) => {
  await visitPlanets(page, 390, 500);
  await names(page).getByRole('button', { name: 'Planet 3' }).click();
  await expect.poll(() => wholeColumns(page)).toEqual([3]);
  const third = columns(page).nth(2);
  for (const [link, target] of [
    ['Buildings', 'buildings'],
    ['Planet', 'planet'],
  ]) {
    await openMenu(page);
    await page.locator('#menu').getByRole('link', { name: link }).click();
    const part = third.locator(`#${target}`);
    await expect.poll(() => placeInColumn(third, part)).toBeLessThan(40);
    expect(await placeInColumn(third, part)).toBeGreaterThanOrEqual(0);
    expect(await wholeColumns(page)).toEqual([3]);
  }
  const twice = await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map(({ id }) => id);
    return ids.filter((id, index) => ids.indexOf(id) !== index);
  });
  expect(twice).toEqual([]);
});

test('a click in a planet makes it the one the menu leads to', async ({ page }) => {
  await visitPlanets(page, 1440);
  await openMenu(page);
  await columns(page).nth(2).getByRole('heading', { name: 'Buildings' }).click();
  await expect(columns(page).nth(2).locator('#buildings')).toHaveCount(1);
  await expect(page.locator('#buildings')).toHaveCount(1);
});

function isFocusInTheClear() {
  const control = document.activeElement!;
  const column = control.closest('.planet-column')!;
  const isTheScrollerItself = control === column;
  if (isTheScrollerItself || control.closest('header')) return true;
  const box = control.getBoundingClientRect();
  const stock = column.querySelector('header')!.getBoundingClientRect();
  return box.top >= stock.bottom - 1 && box.left >= 0 && box.right <= innerWidth;
}

test('the keyboard walks back through every planet, and no stock covers its control', async ({
  page,
}) => {
  await visitPlanets(page, 390, 500);
  const last = upgrades(columns(page).nth(2)).last();
  await last.focus();
  await expect.poll(() => wholeColumns(page)).toEqual([3]);
  const seen = new Set<string>();
  for (let steps = 0; steps < 60; steps++) {
    await page.keyboard.press('Shift+Tab');
    const planet = await page.evaluate(() => document.activeElement!.closest('.planet-column')?.id);
    if (!planet) break;
    await expect
      .poll(() => page.evaluate(isFocusInTheClear), { message: `step ${steps} in ${planet}` })
      .toBe(true);
    seen.add(planet);
  }
  expect([...seen]).toEqual(['catalog-deficit', 'catalog-resting', 'catalog-running']);
});

test('Tab into the next planet shows the whole of it, also when a part was in view', async ({
  page,
}) => {
  await visitPlanets(page, 900);
  await upgrades(columns(page).nth(1)).last().focus();
  await page.keyboard.press('Tab');
  const next = columns(page).nth(2);
  if (await next.evaluate((e) => e === document.activeElement)) await page.keyboard.press('Tab');
  await expect(next.locator('.stock').first()).toBeFocused();
  await expect.poll(() => wholeColumns(page)).toEqual([2, 3]);
  await expect(inView(page)).toHaveText('Planet 3');
});

test('another language and another width keep the planet in view', async ({ page }) => {
  await visitPlanets(page, 390);
  await names(page).getByRole('button', { name: 'Planet 2' }).click();
  await expect.poll(() => wholeColumns(page)).toEqual([2]);
  await page.setViewportSize({ width: 640, height: 390 });
  await expect.poll(() => wholeColumns(page)).toEqual([2]);
  await speak(page, 'Deutsch');
  await closeMenu(page);
  await expect(names(page)).toHaveAccessibleName('Planeten');
  await expect.poll(() => wholeColumns(page)).toEqual([2]);
  await expect(inView(page)).toHaveText('Planet 2');
  expect(await wider(page)).toBe(0);
});

test('an order goes to the planet it was given on', async ({ page }) => {
  await visitPlanets(page, 1440);
  const orders = (index: number) => columns(page).nth(index).locator('.buildingQueue > li');
  await expect(orders(0)).toHaveCount(4);
  await expect(columns(page).nth(1).locator('ph-queue')).toBeHidden();
  await upgrades(columns(page).nth(1)).first().click();
  await expect(orders(1)).toHaveCount(1);
  await expect(orders(0)).toHaveCount(4);
  await expect(orders(2)).toHaveCount(0);
});

for (const width of [320, 1280]) {
  test(`a planet takes the name it is given, and keeps it, at ${width} px`, async ({ page }) => {
    await arrive(page, width);
    const name = page.locator('#planet h2');
    const pencil = page.getByRole('button', { name: 'Rename the planet' });
    const field = page.getByRole('textbox', { name: 'Name of the planet' });
    const { x, y, height } = (await name.boundingBox())!;
    await page.mouse.click(x + 5, y + height / 2);
    await expect(name).toBeHidden();
    await expect(field).toBeFocused();
    await field.fill('Alpha Centauri Bb IV');
    await page.clock.runFor(tick);
    await expect(field, 'a tick leaves the draft alone').toHaveValue('Alpha Centauri Bb IV');
    expect(await wider(page)).toBe(0);
    await page.keyboard.press('Enter');
    await expect(name).toHaveText('Alpha Centauri Bb IV');
    const lines = (h2: Element) => {
      const text = document.createRange();
      text.selectNodeContents(h2);
      return new Set([...text.getClientRects()].map(({ top }) => Math.round(top))).size;
    };
    expect(await name.evaluate(lines), 'more would be cut off').toBeLessThanOrEqual(3);
    await expect(pencil).toBeFocused();
    await expect(pencil).toBeInViewport({ ratio: 1 });
    const focused = await name.screenshot();
    await pencil.blur();
    const left = await name.screenshot();
    expect(left.equals(focused), 'the name shows where the keyboard is').toBe(false);

    await page.reload();
    await expect(name).toHaveText('Alpha Centauri Bb IV');
  });
}
