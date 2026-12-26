import { test, expect, type Page } from '@playwright/test';
import { arrive, own, tick, wider } from './game';
import { openMenu } from './menu';

const header = (page: Page) => page.locator('ph-resources');
const cells = (page: Page) => header(page).getByRole('listitem');

const spilling = (page: Page) =>
  header(page).evaluate((bar) =>
    [...bar.querySelectorAll('li')]
      .filter((cell) => {
        const box = cell.getBoundingClientRect();
        return [...cell.querySelectorAll('button, button span')].some((part) => {
          const inner = part.getBoundingClientRect();
          return (
            inner.width > 1 &&
            (inner.left < box.left - 0.5 ||
              inner.right > Math.min(box.right, innerWidth) + 0.5 ||
              part.scrollWidth > part.clientWidth + 1)
          );
        });
      })
      .map((cell) => cell.textContent),
  );

test('a phone shows 1.284.000 of everything in one line, in German', async ({ page }) => {
  await arrive(page, 390, 'de');
  await own(page, 1_284_000);
  await expect(header(page).locator('.resource-amount')).toHaveText(Array(3).fill('1.284.000'));
  const tops = await cells(page).evaluateAll((all) => all.map((c) => c.getBoundingClientRect().y));
  expect(new Set(tops).size).toBe(1);
  expect(await spilling(page)).toEqual([]);
  expect(await wider(page)).toBe(0);
});

for (const amount of [1_284_000, 2_000_000_000]) {
  test(`nothing spills over at 320 px with ${amount} of everything`, async ({ page }) => {
    await arrive(page, 320, 'de');
    await own(page, amount);
    expect(await spilling(page)).toEqual([]);
    expect(await wider(page)).toBe(0);
  });
}

test('the stock stands centred in the line and stays there while the page scrolls', async ({
  page,
}) => {
  await arrive(page, 1280);
  const box = (await header(page).getByRole('list').boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - 640)).toBeLessThan(8);
  await page.setViewportSize({ width: 390, height: 400 });
  await page.evaluate(() => window.scrollTo(0, 300));
  await expect.poll(async () => (await header(page).boundingBox())!.y).toBe(0);
});

test('an amount opens its rate, and a tick takes neither it nor the focus away', async ({
  page,
}) => {
  await arrive(page, 390);
  const metal = header(page).getByRole('button', { name: /^Metal/ });
  const rate = page.getByText('+33 per tick');
  await expect(rate).toBeHidden();
  await metal.click();
  await expect(rate).toBeVisible();
  await expect(metal).toHaveAttribute('aria-expanded', 'true');

  await page.clock.fastForward(tick);
  await expect(metal).toContainText('10,033');
  await expect(rate).toBeVisible();
  await expect(metal).toBeFocused();

  await header(page)
    .getByRole('button', { name: /^Energy/ })
    .click();
  await expect(rate).toBeHidden();
  await expect(page.getByText('22 of 22 used')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('22 of 22 used')).toBeHidden();
});

test('energy is a balance with its sign', async ({ page }) => {
  await arrive(page, 1280);
  const balance = header(page).locator('.energy-balance');
  await expect(balance).toHaveText('0');
  await page.locator('.phlame-grade-btn[data-type=mine-metallic][data-direction=up]').click();
  await page.clock.fastForward(5 * tick);
  await expect(balance).toHaveText(/^-\d+$/);
});

const light = (page: Page) => page.locator('header ph-tick-light');
const filled = (page: Page) =>
  light(page).evaluate((strip) => {
    const { width } = strip.getBoundingClientRect();
    const scale = new DOMMatrix(getComputedStyle(strip, '::after').transform).a;
    return { width, share: scale };
  });

test('a light runs below the stock, is full at the end of a tick and begins anew', async ({
  page,
}) => {
  await arrive(page, 390);
  const { width, share } = await filled(page);
  expect(width).toBe(390);
  expect(share).toBeGreaterThanOrEqual(0.1);
  expect(share).toBeLessThan(0.9);

  await light(page).evaluate((strip) =>
    strip.getAnimations({ subtree: true }).forEach((filling) => filling.finish()),
  );
  expect((await filled(page)).share).toBe(1);
  await page.clock.fastForward(tick);
  await expect(header(page).getByRole('button', { name: /^Metal/ })).toContainText('10,033');
  expect((await filled(page)).share).toBeLessThan(0.9);
});

test('the light goes on in steps for whoever asks for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await arrive(page, 390);
  const steps = await light(page).evaluate((strip) =>
    strip.getAnimations({ subtree: true }).map((filling) => filling.effect!.getTiming().easing),
  );
  expect(steps).toEqual(['steps(10)']);
});

const headerEnd = (page: Page) =>
  page.locator('header').evaluate((bar) => bar.getBoundingClientRect().bottom);

test('a control that the browser leaves half under the header comes into view', async ({
  page,
}) => {
  await arrive(page, 390);
  await page.setViewportSize({ width: 390, height: 500 });
  const control = page.locator('#buildings button').first();
  await control.evaluate((button) => {
    const { top, height } = button.getBoundingClientRect();
    const end = document.querySelector('header')!.getBoundingClientRect().bottom;
    window.scrollBy(0, top + height / 2 - end);
  });
  expect((await control.boundingBox())!.y).toBeLessThan(await headerEnd(page));
  await page.keyboard.press('Shift');
  await control.evaluate((button: HTMLElement) => button.focus({ preventScroll: true }));
  expect((await control.boundingBox())!.y).toBeGreaterThanOrEqual(await headerEnd(page));
});

test('the header covers no control that the keyboard goes back to', async ({ page }) => {
  await arrive(page, 390);
  await page.setViewportSize({ width: 390, height: 500 });
  const controls = page.locator('#buildings button:visible');
  await controls.last().focus();
  const steps = (await controls.count()) - 1;
  expect(steps).toBeGreaterThan(5);
  for (let i = 0; i < steps; i++) {
    await page.keyboard.press('Shift+Tab');
    const focused = page.locator('#buildings button:focus');
    await expect(focused).toHaveCount(1);
    expect((await focused.boundingBox())!.y).toBeGreaterThanOrEqual(await headerEnd(page));
  }
});

for (const [width, amount] of [
  [320, 1_284_000],
  [390, 2_000_000_000],
]) {
  test(`the link to the buildings ends below the header at ${width} px with ${amount}`, async ({
    page,
  }) => {
    await arrive(page, width);
    await page.setViewportSize({ width, height: 500 });
    await own(page, amount);
    expect(await headerEnd(page)).toBeGreaterThan(100);
    await openMenu(page);
    await page.getByRole('link', { name: 'Buildings' }).click();
    const below = async () =>
      (await page.locator('#buildings').boundingBox())!.y - (await headerEnd(page));
    await expect.poll(below).toBeLessThan(40);
    expect(await below()).toBeGreaterThanOrEqual(0);
  });
}
