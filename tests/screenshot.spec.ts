import { test, expect } from '@playwright/test';
import { staticGame as game } from '../playwright.config';
import { components, previewWidths, showComponent, showWidth } from './catalog';
import { arrive, know, later, own, tick, visitPlanets } from './game';
import { allowInterruptions, openMenu, openSandbox, sandboxToggle } from './menu';

/* The screens a reviewer looks at — the checked-in, reviewable replacement for ad-hoc
 * screenshot scripts (see PLAN-CONTAINERS.md). CI uploads these files as the
 * `screens` artifact (.github/workflows/playwright.yml); in the containerized playwright
 * runner `screenshots/` is a mounted artifact sink.
 *
 *   npm run screenshot:docker
 */
test.use({ viewport: { width: 1280, height: 720 } });

test('capture home screen', async ({ page }) => {
  await page.goto(game);
  await expect(page.locator('#planet h2')).toBeVisible();
  // the tick only counts once the elements run
  await expect(page.locator('ph-tick .tick')).toHaveText(/^[\d,]+$/);
  await page.screenshot({ path: 'screenshots/home.png', fullPage: true });
});

for (const appearance of ['night', 'day']) {
  for (const width of [390, 1280]) {
    test(`capture the game by ${appearance} at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.clock.setFixedTime(new Date('2026-12-24T18:00:00Z'));
      await page.addInitScript((a) => localStorage.setItem('appearance', a), appearance);
      await page.goto(game);
      await page.getByRole('button', { name: 'Upgrade' }).first().click();
      await expect(page.locator('.buildingQueue li')).toHaveCount(1);
      await page.screenshot({ path: `screenshots/${appearance}-${width}.png`, fullPage: true });
    });
  }
}

for (const [width, height] of [
  [1440, 900],
  [1920, 1080],
]) {
  test(`capture three planets beside the open menu at ${width} px`, async ({ page }) => {
    await visitPlanets(page, width, height);
    await openMenu(page);
    await expect(page.locator('.planet-column').last()).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `screenshots/planets-${width}.png` });
  });
}

test('capture two planets and an opened order on a phone', async ({ page }) => {
  await visitPlanets(page, 390);
  await page.screenshot({ path: 'screenshots/planets-390-first.png' });
  await page.locator('.queue-slot').nth(2).click();
  await expect(page.locator('.queue-detail').nth(2)).toBeVisible();
  await page.screenshot({ path: 'screenshots/planets-390-order.png' });
  await page.locator('.planet-names button').nth(1).click();
  await expect(page.locator('.planet-column').nth(1)).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: 'screenshots/planets-390-second.png' });
});

for (const width of [390, 1440]) {
  test(`capture one planet with a queue at ${width} px`, async ({ page }) => {
    await arrive(page, width);
    for (const building of ['Metal Mine', 'Solar Plant', 'Crystal Mine']) {
      await page.getByRole('button', { name: `Upgrade ${building}` }).click();
    }
    await expect(page.locator('.buildingQueue li')).toHaveCount(3);
    await page.screenshot({ path: `screenshots/one-planet-${width}.png` });
  });
}

test('capture the strip of orders on a phone', async ({ page }) => {
  await arrive(page, 390);
  await later(page);
  for (const building of ['Metal Mine', 'Solar Plant', 'Crystal Mine']) {
    await page.getByRole('button', { name: `Upgrade ${building}` }).click();
  }
  await page.clock.fastForward(10_000);
  await expect(page.locator('.queue-slot[data-running]')).toHaveCount(1);
  await page.locator('ph-queue .queue-row').screenshot({ path: 'screenshots/orders-390.png' });
});

for (const width of [390, 1280]) {
  test(`capture an unfolded card at ${width} px`, async ({ page }) => {
    await arrive(page, width);
    await page.getByRole('button', { name: 'Metal Mine', exact: true }).click();
    await expect(page.locator('.building-fold')).toBeVisible();
    await page.screenshot({ path: `screenshots/unfolded-${width}.png`, fullPage: true });
  });
}

for (const width of previewWidths)
  for (const title of components)
    test(`capture ${title} at ${width} px`, async ({ page }) => {
      await page.goto('/catalog.html');
      const entry = await showComponent(page, title);
      await showWidth(page, width);
      await entry.screenshot({
        path: `screenshots/catalog/${title}-${width}.png`,
        scale: 'css',
      });
    });

for (const width of [390, 1280]) {
  test(`capture the founding of a colony at ${width} px`, async ({ page }) => {
    await arrive(page, width);
    await know(page, 'tech-astrophysics', 1);
    await page.screenshot({ path: `screenshots/colony-too-dear-${width}.png` });
    await own(page, 50_000);
    await page.screenshot({ path: `screenshots/colony-offer-${width}.png` });
    await page.getByRole('button', { name: 'Found a colony' }).click();
    await expect(page.locator('ph-planet')).toHaveCount(2);
    await page.screenshot({ path: `screenshots/colony-founded-${width}.png` });
  });
}

for (const width of [390, 1280]) {
  test(`capture the sandbox in the menu at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await openMenu(page);
    await expect(sandboxToggle(page)).toBeVisible();
    await page.screenshot({ path: `screenshots/sandbox-closed-${width}.png` });
    await openSandbox(page);
    await page.screenshot({ path: `screenshots/sandbox-open-${width}.png` });
  });
}

for (const width of [390, 1280]) {
  test(`capture the eye in the menu that shows far buildings at ${width} px`, async ({ page }) => {
    await arrive(page, width);
    await openMenu(page);
    await page.getByRole('button', { name: 'Show buildings that are far off' }).click();
    await page.screenshot({
      path: `screenshots/far-buildings-${width}.png`,
      fullPage: width > 390,
    });
  });
}

for (const width of [390, 1280]) {
  test(`capture a planet that gets a name at ${width} px`, async ({ page }) => {
    await arrive(page, width);
    const planet = page.locator('#planet');
    await page.getByRole('button', { name: 'Rename the planet' }).click();
    await page.getByRole('textbox', { name: 'Name of the planet' }).fill('Alpha Centauri Bb');
    await planet.screenshot({ path: `screenshots/rename-asks-${width}.png` });
    await page.keyboard.press('Enter');
    await expect(planet.locator('h2')).toHaveText('Alpha Centauri Bb');
    await planet.screenshot({ path: `screenshots/rename-by-keyboard-${width}.png` });
    await page.getByRole('button', { name: 'Rename the planet' }).blur();
    await planet.screenshot({ path: `screenshots/rename-done-${width}.png` });
  });
}

/** one by one, small enough for the description of a pull request */
for (const title of [
  'Planet panel',
  'Unfolded building card',
  'Building pictures',
  'Technology emblems',
  'Technology cards',
] as const) {
  for (const width of [390, 1280]) {
    test(`capture every state of ${title} at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/catalog.html');
      const states = (await showComponent(page, title)).locator('figure');
      for (const state of await states.all()) {
        const name = (await state.locator('figcaption').innerText()).trim();
        await state
          .locator('catalog-specimen > *')
          .first()
          .screenshot({ path: `screenshots/states/${title}/${name}-${width}.png` });
      }
    });
  }
}

for (const width of [390, 1440]) {
  test(`capture the open menu at ${width} px`, async ({ page }) => {
    await arrive(page, width);
    await openMenu(page);
    await expect(page.locator('.menu-pace')).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `screenshots/menu-${width}.png` });
  });

  test(`capture a research that waits for its laboratory at ${width} px`, async ({ page }) => {
    await arrive(page, width);
    await later(page);
    const order = (name: RegExp) => page.getByRole('button', { name }).first().click();
    await order(/^(Build|Upgrade) Laboratory/);
    await page.clock.fastForward(30 * tick);
    await order(/^Research Energy Technology/);
    await page.clock.fastForward(2 * tick);
    const refused = page.getByRole('button', { name: /^In research: .*Laboratory/ });
    await expect(refused).toHaveCount(1);
    await refused.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `screenshots/lab-during-research-off-${width}.png` });
    await allowInterruptions(page);
    await expect(refused).toHaveCount(0);
    await order(/^(Build|Upgrade) Laboratory/);
    await order(/^Upgrade Metal Mine/);
    await page.clock.fastForward(tick);
    if (width < 900) await page.locator('.research-strip .queue-slot').click();
    const rests = page.getByText('Waits for the laboratory');
    await expect(rests.filter({ visible: true })).toHaveCount(1);
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: `screenshots/research-rests-${width}.png` });
  });
}

test('capture the open modal of the catalog', async ({ page }) => {
  await page.goto('/catalog.html');
  await showComponent(page, 'Modal');
  await expect(page.getByRole('heading', { name: 'Icons', exact: true })).toBeHidden();
  await expect(page.locator('app-modal[open] .modal')).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: 'screenshots/modal.png' });
});
