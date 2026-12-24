import { test, expect, type Page } from '@playwright/test';
import { arrive, own, tick, wider } from './game';
import { closeMenu, openMenu } from './menu';

const queue = (page: Page) => page.locator('ph-queue');
const rail = (page: Page) => queue(page).getByRole('list');
const orders = (page: Page) => rail(page).getByRole('listitem');
const list = (page: Page) => page.locator('#buildings');
const upgrades = (page: Page) => page.locator('.buildingList .phlame-grade-btn');
const back = (page: Page) => queue(page).locator('.queue-back');
const forward = (page: Page) => queue(page).locator('.queue-forward');
const scrolled = (page: Page) => rail(page).evaluate((e) => e.scrollLeft);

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
  await expect(queue(page)).toHaveText(/^\s*Build queue\s*0 \/ 5\s*$/);
  await expect(queue(page).getByRole('button')).toHaveCount(0);
  await build(page, 0, 3, 2);

  const beside = await places(page);
  expect(beside.queue.x).toBeGreaterThan(beside.list.x + beside.list.width);
  expect(beside.queue.y).toBe(beside.list.y);
  expect(beside.list, 'the first order moves no building').toEqual(alone);
  const tops = await orders(page).evaluateAll((all) => all.map((e) => e.getBoundingClientRect().y));
  expect(tops).toEqual([...new Set(tops)].sort((a, b) => a - b));
  await expect(forward(page)).toBeHidden();
  await expect(rail(page)).not.toHaveAttribute('tabindex');
});

test('no wide gap stands between the name and the cost', async ({ page }) => {
  await arrive(page, 1280);
  const gaps = () =>
    page.locator('.buildingList > li').evaluateAll((rows) =>
      rows.map((row) => {
        const name = row.querySelector('h3 button')!.getBoundingClientRect();
        return row.querySelector('.building-cost')!.getBoundingClientRect().x - name.right;
      }),
    );
  expect(Math.max(...(await gaps()))).toBeLessThan(180);
  await build(page, 0);
  expect(Math.max(...(await gaps()))).toBeLessThan(180);
});

test('on a phone it is a rail whose height does not grow, and an empty one takes no room', async ({
  page,
}) => {
  await arrive(page, 390);
  await expect(queue(page)).toBeHidden();
  const without = (await list(page).boundingBox())!.y;
  await build(page, 0);
  const one = await places(page);
  expect(one.queue.y + one.queue.height).toBeLessThanOrEqual(one.list.y);
  await build(page, 3, 2, 1, 0);
  const five = await places(page);
  expect(five.queue.height).toBe(one.queue.height);
  expect(await wider(page)).toBe(0);

  const cancels = queue(page).getByRole('button', { name: /^Cancel/ });
  for (let left = 5; left > 0; left--) {
    await cancels.first().click();
    await expect(orders(page)).toHaveCount(left - 1);
  }
  expect((await list(page).boundingBox())!.y).toBe(without);
});

test('the layout follows the room beside the open menu, not the window', async ({ page }) => {
  await page.addInitScript(() =>
    addEventListener('error', ({ message }) => (document.title += message)),
  );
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
  await expect(forward(page)).toBeVisible();
  expect(await wider(page)).toBe(0);
  await closeMenu(page);
  await expect(forward(page)).toBeHidden();
  expect(await page.title(), 'the queue does not resize itself').not.toContain('ResizeObserver');
});

test('the buttons and the arrow keys move the rail, and a tick does not', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await arrive(page, 390);
  await build(page, 0, 3, 2);
  await expect(back(page)).toHaveAttribute('aria-disabled', 'true');
  await expect(forward(page)).toHaveAttribute('aria-disabled', 'false');
  await forward(page).click();
  await expect.poll(() => scrolled(page)).toBeGreaterThan(200);
  await expect(back(page)).toHaveAttribute('aria-disabled', 'false');

  const there = await scrolled(page);
  await page.clock.fastForward(tick);
  await expect(orders(page).first()).toContainText('Building');
  expect(await scrolled(page)).toBe(there);

  await rail(page).focus();
  await page.keyboard.press('ArrowRight');
  await expect(forward(page)).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(back(page)).toHaveAttribute('aria-disabled', 'true');
  await expect.poll(() => scrolled(page)).toBe(0);
});

test('the rail scrolls by itself, so a finger can move it', async ({ page }) => {
  await arrive(page, 390);
  await build(page, 0, 3);
  const how = await rail(page).evaluate((e) => {
    const { overflowX, touchAction } = getComputedStyle(e);
    return { overflowX, touchAction, longer: e.scrollWidth > e.clientWidth };
  });
  expect(how).toEqual({ overflowX: 'auto', touchAction: 'auto', longer: true });
});

test('a started order shows its progress and no cancel, the next one takes its place', async ({
  page,
}) => {
  await arrive(page, 1280);
  await build(page, 0, 3);
  await page.clock.fastForward(tick);
  const [first, second] = [orders(page).nth(0), orders(page).nth(1)];
  await expect(first).toContainText('30s');
  await expect(first.getByRole('button')).toHaveCount(0);
  await expect(second).toContainText('Starts in');
  const width = async () => (await first.locator('.building-progress').boundingBox())!.width;
  const early = await width();
  expect(early).toBeGreaterThan(0);
  await page.clock.fastForward(tick);
  await expect(first).toContainText('20s');
  expect(await width()).toBeGreaterThan(early);
  await page.clock.fastForward(3 * tick);
  await expect(orders(page)).toHaveCount(1);
  await expect(first).toContainText('Solar Plant');
  await expect(first).toContainText('Building');
});

test('an order that lacks stock says so and when it starts', async ({ page }) => {
  await arrive(page, 390);
  await own(page, 0);
  await build(page, 0);
  await expect(orders(page)).toContainText('Lacks stock');
  await expect(orders(page)).toContainText('50s');
  await page.clock.fastForward(tick);
  await expect(orders(page)).toContainText('40s');
});

test('after a cancel no other order holds the focus', async ({ page }) => {
  await arrive(page, 1280);
  await build(page, 0, 3);
  await queue(page).getByRole('button', { name: 'Cancel Metal Mine, level 2' }).focus();
  await page.keyboard.press('Enter');
  await expect(orders(page)).toHaveCount(1);
  await expect(queue(page).getByRole('heading')).toBeFocused();
});

test('every order fits its card at 320 px, in German', async ({ page }) => {
  await arrive(page, 320, 'de');
  await own(page, 0);
  await build(page, 2, 1, 0);
  const spilling = await orders(page).evaluateAll(
    (all) =>
      all.filter((card) => {
        const end = card.getBoundingClientRect().right;
        return (
          card.scrollWidth > card.clientWidth ||
          [...card.querySelectorAll('p, span, button')].some(
            (part) => part.getBoundingClientRect().right > end,
          )
        );
      }).length,
  );
  expect(spilling).toBe(0);
  const heights = await orders(page).evaluateAll((all) => all.map((e) => e.clientHeight));
  expect(Math.max(...heights)).toBeLessThan(100);
  expect(await wider(page)).toBe(0);
});

test('a focused cancel stays with its order when the one before is done', async ({ page }) => {
  await arrive(page, 1280);
  await build(page, 0, 3, 2);
  const cancel = queue(page).getByRole('button', { name: 'Cancel Liquid Synthesizer, level 1' });
  await cancel.focus();
  await page.clock.fastForward(5 * tick);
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
  await build(page, 0, 0, 0, 0);
  const next = upgrades(page).first();
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(orders(page)).toHaveCount(5);
  await expect(next).toBeFocused();
  await expect(next).toHaveText('Queue full');
  await expect(next).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Enter');
  await page.clock.fastForward(tick);
  await expect(orders(page).first()).toContainText('Building');
  await expect(orders(page)).toHaveCount(5);
});

test('a second click while an order is on its way orders nothing', async ({ page }) => {
  await arrive(page, 1280);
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
