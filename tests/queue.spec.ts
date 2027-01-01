import { test, expect, type Page } from '@playwright/test';
import { arrive, later, own, tick, wider } from './game';
import { allowInterruptions, closeMenu, openMenu } from './menu';
import { staticGame } from '../playwright.config';

const queue = (page: Page) => page.locator('ph-queue');
const orders = (page: Page) => page.locator('.buildingQueue > li');
const list = (page: Page) => page.locator('#buildings');
/** where the buildings begin in the page, however far it is scrolled */
const listTop = (page: Page) =>
  list(page).evaluate((e) => Math.round(e.getBoundingClientRect().y + window.scrollY));
const upgrades = (page: Page) => page.locator('.buildingList .phlame-grade-btn');
const shown = (page: Page) => orders(page).filter({ visible: true });
const strip = (page: Page) => queue(page).locator('.queue-strip');
const slots = (page: Page) => strip(page).getByRole('button');
const opened = (page: Page) => queue(page).locator('.queue-detail').filter({ visible: true });
const cancel = (page: Page) => opened(page).getByRole('button', { name: /^Cancel/ });

async function build(page: Page, ...rows: number[]) {
  const before = await orders(page).count();
  for (const [index, row] of rows.entries()) {
    await upgrades(page).nth(row).click();
    await expect(orders(page)).toHaveCount(before + index + 1);
  }
}

const places = async (page: Page) => ({
  queue: (await queue(page).boundingBox())!,
  list: (await list(page).boundingBox())!,
});

test('on a wide screen the queue is a column beside the buildings', async ({ page }) => {
  await arrive(page, 1280);
  const alone = (await list(page).boundingBox())!;
  await expect(queue(page)).toBeVisible();
  await expect(queue(page)).toHaveText(/^\s*Build queue\s*0 \/ 5\s*Research\s*0 \/ 1\s*$/);
  await expect(queue(page).getByRole('button')).toHaveCount(0);
  await build(page, 0, 3, 2);

  const beside = await places(page);
  expect(beside.queue.x).toBeGreaterThan(beside.list.x + beside.list.width);
  expect(beside.queue.y).toBe(beside.list.y);
  expect(beside.list, 'the first order moves no building').toEqual(alone);
  const tops = await orders(page).evaluateAll((all) => all.map((e) => e.getBoundingClientRect().y));
  expect(tops).toEqual([...new Set(tops)].sort((a, b) => a - b));
  await expect(shown(page)).toHaveCount(3);
  await expect(strip(page)).toBeHidden();
});

test('the first orders move no building where the figures of a system are wide', async ({
  page,
}) => {
  await arrive(page, 1280);
  await page.addStyleTag({
    content: ":root { --font-mono: 'Courier New', 'Liberation Mono' !important; }",
  });
  const alone = await list(page).boundingBox();
  await build(page, 0, 3, 2);
  expect(await list(page).boundingBox()).toEqual(alone);
});

test('on a phone the queue is one strip with a slot for every order the planet can take', async ({
  page,
}) => {
  await arrive(page, 390);
  await expect(queue(page)).toBeHidden();
  const without = await listTop(page);
  await build(page, 0);
  const one = await places(page);
  expect(one.queue.height).toBeLessThanOrEqual(60);
  expect(one.queue.y + one.queue.height).toBeLessThanOrEqual(one.list.y);
  await build(page, 3, 2, 1);
  await expect(strip(page)).toHaveAccessibleName('Build queue, 4 of 5');
  await expect(queue(page).getByRole('heading')).toHaveCount(0);
  await expect(shown(page)).toHaveCount(0);
  await expect(slots(page)).toHaveCount(4);
  await build(page, 0);
  await expect(slots(page)).toHaveCount(5);
  expect((await places(page)).queue.height, 'more orders take no more height').toBe(
    one.queue.height,
  );

  const boxes = await strip(page)
    .locator('li')
    .evaluateAll((all) => all.map((e) => e.getBoundingClientRect()));
  expect(new Set(boxes.map(({ y }) => y)).size).toBe(1);
  expect(new Set(boxes.map(({ width }) => Math.round(width))).size).toBe(1);
  expect(boxes.at(-1)!.right).toBeLessThanOrEqual(390);
  expect(await wider(page)).toBe(0);

  for (let left = 5; left > 0; left--) {
    await slots(page).first().click();
    await cancel(page).click();
    await expect(slots(page)).toHaveCount(left - 1);
  }
  expect(await listTop(page)).toBe(without);
});

test('a slot opens one line below the strip, and only one at a time', async ({ page }) => {
  await arrive(page, 390);
  await later(page);
  await build(page, 0, 3);
  await page.clock.fastForward(tick);
  const [metal, solar] = [slots(page).nth(0), slots(page).nth(1)];
  await expect(metal).toHaveAccessibleName('Metal Mine to level 6, done in 10s');
  await expect(solar).toHaveAccessibleName('Solar Plant to level 6, done in 40s');
  await expect(opened(page)).toHaveCount(0);

  await metal.click();
  await expect(metal).toHaveAttribute('aria-expanded', 'true');
  await expect(opened(page)).toContainText('Metal Mine');
  await expect(opened(page)).toContainText('Building');
  await expect(cancel(page)).toHaveCount(0);

  await solar.click();
  await expect(metal).toHaveAttribute('aria-expanded', 'false');
  await expect(opened(page)).toHaveCount(1);
  await expect(opened(page)).toContainText(/Solar Plant.*Level 6.*Waiting.*done in.*40s/s);
  const row = await strip(page).boundingBox();
  expect((await opened(page).boundingBox())!.y).toBeGreaterThanOrEqual(row!.y + row!.height);
  expect((await cancel(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect((await solar.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect((await solar.boundingBox())!.width).toBeGreaterThanOrEqual(44);

  await opened(page).getByText('Waiting').click();
  await expect(opened(page), 'its own text is no way out').toHaveCount(1);
  await solar.click();
  await expect(opened(page)).toHaveCount(0);
  await expect(solar).toBeFocused();
});

test('Escape and leaving close the line below the strip', async ({ page }) => {
  await arrive(page, 390);
  await build(page, 0, 3);
  await slots(page).nth(1).focus();
  await page.keyboard.press('Enter');
  await expect(opened(page)).toHaveCount(1);
  await page.keyboard.press('Tab');
  await expect(cancel(page)).toBeFocused();
  await expect(opened(page)).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(opened(page)).toHaveCount(0);
  await expect(slots(page).nth(1)).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(opened(page)).toHaveCount(1);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(queue(page).locator(':focus')).toHaveCount(0);
  await expect(opened(page)).toHaveCount(0);
});

test('a tick leaves the opened order open and the focus where it is', async ({ page }) => {
  await arrive(page, 390);
  await later(page);
  await build(page, 0, 3, 2);
  const liquid = slots(page).filter({ has: page.locator('[data-type=mine-liquid]') });
  await liquid.click();
  await page.keyboard.press('Tab');
  await expect(cancel(page)).toBeFocused();
  await page.clock.fastForward(tick);
  await expect(slots(page).first()).toHaveAccessibleName(/done in/);
  await expect(opened(page)).toContainText('Liquid Synthesizer');
  await expect(cancel(page)).toBeFocused();
  await page.clock.fastForward(2 * tick);
  await expect(slots(page)).toHaveCount(2);
  await expect(opened(page)).toContainText('Liquid Synthesizer');
  await expect(liquid).toHaveAttribute('aria-expanded', 'true');
  await expect(cancel(page)).toBeFocused();
});

test('an opened order that starts stays open without Cancel and keeps the focus', async ({
  page,
}) => {
  await arrive(page, 390);
  await later(page);
  await build(page, 0, 3);
  await slots(page).nth(1).click();
  await page.keyboard.press('Tab');
  await expect(cancel(page)).toBeFocused();
  await page.clock.fastForward(3 * tick);
  await expect(slots(page)).toHaveCount(1);
  await expect(opened(page)).toContainText(/Solar Plant.*Building/s);
  await expect(cancel(page)).toHaveCount(0);
  await expect(slots(page).first()).toBeFocused();
});

test('when the opened order ends, its line closes and the next slot has the focus', async ({
  page,
}) => {
  await arrive(page, 390);
  await later(page);
  await build(page, 0, 3);
  await page.clock.fastForward(tick);
  await slots(page).first().click();
  await expect(opened(page)).toContainText('Metal Mine');
  await page.clock.fastForward(2 * tick);
  await expect(slots(page)).toHaveCount(1);
  await expect(opened(page)).toHaveCount(0);
  await expect(slots(page).first()).toHaveAccessibleName(/^Solar Plant/);
  await expect(slots(page).first()).toBeFocused();
  await expect(slots(page).first()).toHaveAttribute('aria-expanded', 'false');
});

test('a cancel leaves the focus in the strip, and the last one hands it to the buildings', async ({
  page,
}) => {
  await arrive(page, 390);
  await build(page, 0, 3);
  await slots(page).nth(1).click();
  await cancel(page).click();
  await expect(slots(page)).toHaveCount(1);
  await expect(slots(page).first()).toBeFocused();
  await expect(opened(page)).toHaveCount(0);
  await slots(page).first().click();
  await cancel(page).click();
  await expect(queue(page)).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Buildings' })).toBeFocused();
});

test('a slot has the colour of its resource, and the running one says so by its progress', async ({
  page,
}) => {
  await arrive(page, 390);
  await later(page);
  await build(page, 0, 3, 0);
  await page.clock.fastForward(tick);
  const looks = () =>
    slots(page).evaluateAll((all) =>
      all.map((slot) => {
        const { borderTopColor, boxShadow } = getComputedStyle(slot);
        const progress = slot.querySelector('.queue-progress');
        return {
          border: borderTopColor,
          strong: boxShadow !== 'none',
          progress: progress && getComputedStyle(progress).backgroundColor,
        };
      }),
    );
  await expect(slots(page).first().locator('.queue-progress')).toBeVisible();
  const [running, solar, metal] = await looks();
  expect(running).toEqual({ border: metal.border, strong: true, progress: metal.border });
  expect(metal).toEqual({ border: metal.border, strong: false, progress: null });
  expect(solar.border).not.toBe(metal.border);
});

for (const width of [320, 366])
  test(`eight slots take a second line at ${width} px and never scroll`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`${staticGame}catalog.html`);
    const eight = page.locator('ph-queue', { has: page.locator('[aria-label$="6 of 8"]') });
    await expect(eight.locator('.queue-strip > li')).toHaveCount(8);
    const lines = await eight.locator('.queue-strip').evaluate((strip) => {
      const tops = [...strip.children].map((slot) => slot.getBoundingClientRect().y);
      return { count: new Set(tops).size, spills: strip.scrollWidth > strip.clientWidth };
    });
    expect(lines).toEqual({ count: 2, spills: false });
  });

test('the layout follows the room beside the open menu, not the window', async ({ page }) => {
  await arrive(page, 1100);
  await build(page, 0, 3, 2);
  const closed = await places(page);
  expect(closed.queue.x).toBeGreaterThan(closed.list.x + closed.list.width);

  await openMenu(page);
  await expect
    .poll(async () => {
      const { queue, list } = await places(page);
      return queue.y + queue.height <= list.y;
    })
    .toBe(true);
  await expect(slots(page)).toHaveCount(3);
  await expect(shown(page)).toHaveCount(0);
  expect(await wider(page)).toBe(0);
  await closeMenu(page);
  await expect(strip(page)).toBeHidden();
  await expect(shown(page)).toHaveCount(3);
});

test('a started order shows its progress and no cancel, the next one takes its place', async ({
  page,
}) => {
  await arrive(page, 1280);
  await later(page);
  await build(page, 2, 3);
  await page.clock.fastForward(tick);
  const [first, second] = [orders(page).nth(0), orders(page).nth(1)];
  await expect(first).toContainText('1m');
  await expect(first.getByRole('button')).toHaveCount(0);
  await expect(second).toContainText(/Waiting.*done in/s);
  const width = async () => (await first.locator('.building-progress').boundingBox())!.width;
  const early = await width();
  expect(early).toBeGreaterThan(0);
  await page.clock.fastForward(tick);
  await expect(first).toContainText('50s');
  expect(await width()).toBeGreaterThan(early);
  await page.clock.fastForward(6 * tick);
  await expect(orders(page)).toHaveCount(1);
  await expect(first).toContainText('Solar Plant');
  await expect(first).toContainText('Building');
});

test('an order that lacks stock says so and when it is done', async ({ page }) => {
  await arrive(page, 390);
  await later(page);
  await own(page, 0);
  await build(page, 0);
  const slot = slots(page).first();
  await expect(slot).toHaveAccessibleName('Metal Mine to level 6, lacks stock, done in 1m');
  await slot.click();
  await expect(opened(page)).toContainText(/Lacks stock.*1m/s);
  await page.clock.fastForward(tick);
  await expect(opened(page)).toContainText(/Lacks stock.*50s/s);
});

test('after a cancel no other order holds the focus', async ({ page }) => {
  await arrive(page, 1280);
  await build(page, 0, 3);
  await queue(page).getByRole('button', { name: 'Cancel Metal Mine, level 2' }).focus();
  await page.keyboard.press('Enter');
  await expect(orders(page)).toHaveCount(1);
  await expect(queue(page).getByRole('heading', { name: 'Build queue' })).toBeFocused();
});

test('every slot and its line fit at 320 px, in German', async ({ page }) => {
  await arrive(page, 320, 'de');
  await own(page, 0);
  await build(page, 2, 1, 0, 3, 0);
  await expect(slots(page)).toHaveCount(5);
  for (const slot of await slots(page).all()) {
    await slot.click();
    await expect(opened(page)).toHaveCount(1);
    const spilling = await queue(page).evaluate((queue) =>
      [...queue.querySelectorAll('.queue-time, .queue-level, .queue-detail, .queue-detail *')]
        .filter((part) => part.checkVisibility())
        .filter((part) => {
          const place = part.closest('.queue-slot, .queue-detail')!.getBoundingClientRect();
          const box = part.getBoundingClientRect();
          return (
            box.right > place.right ||
            box.left < place.left ||
            (part.scrollWidth > part.clientWidth + 1 && part.clientWidth > 0)
          );
        })
        .map((part) => part.outerHTML),
    );
    expect(spilling).toEqual([]);
  }
  const tops = await slots(page).evaluateAll((all) => all.map((e) => e.getBoundingClientRect().y));
  expect(new Set(tops).size).toBe(1);
  expect(await wider(page)).toBe(0);
});

test('a research waits for its laboratory, then takes the place beside the build queue', async ({
  page,
}) => {
  await arrive(page, 320);
  await own(page, 10_000);
  const next = page.locator('.technologyList .phlame-grade-btn[data-type=tech-energy]');
  await expect(next).toHaveAccessibleName('locked: Research Energy Technology, level 1');
  await page.locator('.buildingList .phlame-grade-btn[data-type=lab]').click();
  await expect(slots(page)).toHaveCount(1);
  await page.clock.fastForward(40 * tick);
  await expect(next).toHaveAccessibleName('Research Energy Technology, level 1');

  await next.click();
  const research = page.locator('.research-strip').getByRole('button');
  await expect(research).toHaveAccessibleName('Energy Technology to level 1, done in 40s');
  await expect(next).toHaveAttribute('aria-disabled', 'true');
  await build(page, 0);
  const [mine, energy] = [await slots(page).first().boundingBox(), await research.boundingBox()];
  expect(energy!.y).toBe(mine!.y);
  expect(await wider(page)).toBe(0);

  await research.click();
  await cancel(page).click();
  await expect(research).toHaveCount(0);
  await expect(slots(page)).toHaveCount(1);
  await next.click();
  await page.clock.fastForward(60 * tick);
  await expect(page.locator('.technologyList .building-level').first()).toHaveText('Level 1');
});

test('a laboratory keeps its level during a research until the player allows both', async ({
  page,
}) => {
  await arrive(page, 1280);
  await own(page, 10_000);
  const laboratory = page.locator('.buildingList .phlame-grade-btn[data-type=lab]');
  await laboratory.click();
  await page.clock.fastForward(40 * tick);
  await page.locator('.technologyList .phlame-grade-btn[data-type=tech-energy]').click();
  await expect(laboratory).toHaveAccessibleName('In research: Upgrade Laboratory to level 2');
  await expect(laboratory).toHaveAttribute('aria-disabled', 'true');

  await allowInterruptions(page);
  await expect(laboratory).toHaveAccessibleName('Upgrade Laboratory to level 2');
  await laboratory.click();
  await expect(shown(page)).toHaveText(/Laboratory/);
  await expect(page.locator('.researchQueue > li')).toContainText('Waits for the laboratory');

  await page.reload();
  await expect(page.locator('.researchQueue > li')).toContainText('Energy Technology');
  await openMenu(page);
  await expect(page.locator('.interruptions-toggle')).toHaveAttribute('aria-pressed', 'true');
});

test('on a wide screen the research stands below the build queue', async ({ page }) => {
  await arrive(page, 1280);
  const headings = queue(page).getByRole('heading');
  await expect(headings).toHaveText(['Build queue', 'Research']);
  const [build, research] = await Promise.all((await headings.all()).map((h) => h.boundingBox()));
  expect(research!.x).toBe(build!.x);
  expect(research!.y).toBeGreaterThan(build!.y);
});

test('a focused cancel stays with its order when the one before is done', async ({ page }) => {
  await arrive(page, 1280);
  await later(page);
  await build(page, 0, 3, 2);
  const cancel = queue(page).getByRole('button', { name: 'Cancel Liquid Synthesizer, level 5' });
  await cancel.focus();
  await page.clock.fastForward(3 * tick);
  await expect(orders(page)).toHaveCount(2);
  await expect(cancel).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(orders(page)).toHaveCount(1);
  await expect(orders(page)).toContainText('Solar Plant');
});

test('the order that fills the queue leaves the focus where it is, and says why no more go', async ({
  page,
}) => {
  await arrive(page, 1280);
  await later(page);
  await build(page, 0, 0, 0, 0);
  const next = upgrades(page).first();
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(orders(page)).toHaveCount(5);
  await expect(next).toBeFocused();
  await expect(next.locator('.building-done')).toHaveText('Queue full');
  await expect(next).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Enter');
  await page.clock.fastForward(tick);
  await expect(orders(page).first()).toContainText('Building');
  await expect(orders(page)).toHaveCount(5);
});

test('a second click while an order is on its way orders nothing', async ({ page }) => {
  await arrive(page, 1280);
  await later(page);
  await upgrades(page)
    .first()
    .evaluate((button: HTMLElement) => {
      button.click();
      button.click();
    });
  await expect(orders(page)).toHaveCount(1);
  await page.clock.fastForward(tick);
  await expect(orders(page).first()).toContainText('Building');
  await expect(orders(page)).toHaveCount(1);
  await build(page, 3);
});
