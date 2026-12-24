import { test, expect, type Page } from '@playwright/test';
import { staticGame } from '../playwright.config';

const start = new Date('2026-12-24T18:00:00Z');
const tick = 10_000;

const header = (page: Page) => page.locator('ph-resources');
const cells = (page: Page) => header(page).getByRole('listitem');

async function arrive(page: Page, width: number, lang = 'en') {
  await page.setViewportSize({ width, height: 844 });
  await page.context().addCookies([{ name: 'lang', value: lang, url: staticGame }]);
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + tick / 10));
  await page.goto(staticGame);
  await expect(cells(page)).toHaveCount(4);
}

/** the stored game with other amounts in its stock */
async function own(page: Page, amount: number) {
  await page.evaluate((amount) => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('phlame:'))!;
    return navigator.locks.request(key, () => {
      const save = JSON.parse(localStorage.getItem(key)!);
      for (const planet of save.empire.entities)
        for (const resource of planet.stock.resources) resource.amount = amount;
      localStorage.setItem(key, JSON.stringify(save));
    });
  }, amount);
  await page.reload();
  await expect(cells(page)).toHaveCount(4);
}

const wider = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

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
  const rate = page.getByText('+30 per tick');
  await expect(rate).toBeHidden();
  await metal.click();
  await expect(rate).toBeVisible();
  await expect(metal).toHaveAttribute('aria-expanded', 'true');

  await page.clock.fastForward(tick);
  await expect(metal).toContainText('10,030');
  await expect(rate).toBeVisible();
  await expect(metal).toBeFocused();

  await header(page)
    .getByRole('button', { name: /^Energy/ })
    .click();
  await expect(rate).toBeHidden();
  await expect(page.getByText('20 of 20 used')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('20 of 20 used')).toBeHidden();
});

test('energy is a balance with its sign', async ({ page }) => {
  await arrive(page, 1280);
  const balance = header(page).locator('.energy-balance');
  await expect(balance).toHaveText('0');
  await page.locator('.phlame-grade-btn[data-type=mine-metallic][data-direction=up]').click();
  await page.clock.fastForward(5 * tick);
  await expect(balance).toHaveText(/^-\d+$/);
});
