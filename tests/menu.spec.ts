import { test, expect, type Page } from '@playwright/test';
import { staticGame } from '../playwright.config';
import { arrive, tick } from './game';
import {
  closeMenu,
  languageChoice,
  menuButton,
  openMenu,
  openSandbox,
  sandboxToggle,
  speak,
} from './menu';

const phone = { width: 390, height: 844 };
const desktop = { width: 1280, height: 720 };

const menu = (page: Page) => page.locator('#menu');
const page$ = (page: Page) => page.locator('main');
const focusIsInTheMenu = (page: Page) =>
  page.evaluate(() => document.getElementById('menu')!.contains(document.activeElement));

const games = [
  { name: 'served', address: '/', scripts: '**/main.ts*' },
  { name: 'static', address: staticGame, scripts: '**/*.js' },
];

for (const { name, address, scripts } of games) {
  test.describe(`the side menu of the ${name} game`, () => {
    test('fills a phone, starts closed there and gives the focus back to its button', async ({
      page,
    }) => {
      await page.setViewportSize(phone);
      await page.goto(address);
      const button = menuButton(page);
      await expect(button).toHaveAttribute('aria-expanded', 'false');
      await expect(menu(page)).toBeHidden();

      await button.click();
      await expect(button).toHaveAttribute('aria-expanded', 'true');
      expect(await menu(page).boundingBox()).toEqual({ x: 0, y: 0, ...phone });
      await expect(page$(page)).toHaveAttribute('inert', '');

      await languageChoice(page).focus();
      await page.keyboard.press('Escape');
      await expect(menu(page)).toBeHidden();
      await expect(button).toBeFocused();
      await expect(button).toHaveAttribute('aria-expanded', 'false');
      await expect(page$(page)).not.toHaveAttribute('inert');

      await button.click();
      await page.reload();
      await expect(button).toHaveAttribute('aria-expanded', 'false');
      await expect(menu(page)).toBeHidden();
    });

    test('lets Tab in only while it is open', async ({ page }) => {
      await page.setViewportSize(desktop);
      await page.goto(address);
      const button = menuButton(page);
      await button.focus();
      for (let step = 0; step < 4; step++) {
        await page.keyboard.press('Tab');
        expect(await focusIsInTheMenu(page)).toBe(false);
      }
      await button.focus();
      await page.keyboard.press('Enter');
      await expect(button).toHaveAttribute('aria-expanded', 'true');
      await languageChoice(page).focus();
      expect(await focusIsInTheMenu(page)).toBe(true);
    });

    test('stays open on a desktop, beside the page, from the first paint on', async ({ page }) => {
      await page.setViewportSize(desktop);
      await page.goto(address);
      await expect(menu(page)).toBeHidden();
      await openMenu(page);
      const besideTheMenu = (await page.locator('#planet').boundingBox())!;
      const edge = (await menu(page).boundingBox())!;
      expect(besideTheMenu.x).toBeGreaterThanOrEqual(edge.x + edge.width);

      await page.reload();
      await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'true');
      expect(await page.locator('#planet').boundingBox()).toEqual(besideTheMenu);

      await page.route(scripts, (route) => route.abort());
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('data-menu', 'open');
      if (name === 'served') {
        await expect(menu(page)).toBeVisible();
        expect(await page.locator('#planet').boundingBox()).toEqual(besideTheMenu);
      }
    });
  });
}

test('Escape closes the open question first and the menu after it', async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto(staticGame);
  await openMenu(page);
  const logout = page.locator('app-modal[name=logout]');
  await logout.locator('.open-modal').click();
  await expect(logout.locator('.cancel')).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(logout.locator('.modal')).toBeHidden();
  await expect(menu(page)).toBeVisible();
  await expect(logout.locator('.open-modal')).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(menu(page)).toBeHidden();
});

test('a change of language keeps the menu open and the focus on the choice', async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto(staticGame);
  await speak(page, 'Deutsch');
  await expect(page.getByRole('button', { name: 'Spielstand exportieren' })).toBeVisible();
  await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(languageChoice(page)).toBeFocused();
  await expect(languageChoice(page)).toHaveValue('de');
  await expect(page$(page)).toHaveAttribute('inert', '');
});

test('a link in the menu leads a phone to the page', async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto(staticGame);
  await openMenu(page);
  await menu(page).getByRole('link', { name: 'Buildings' }).click();
  await expect(menu(page)).toBeHidden();
  await expect(page.locator('#buildings')).toBeInViewport();
});

test('a menu left open on a desktop does not cover the page once it is narrow', async ({
  page,
}) => {
  await page.setViewportSize(desktop);
  await page.goto(staticGame);
  await openMenu(page);
  await page.setViewportSize(phone);
  await expect(menu(page)).toBeHidden();
  await page.setViewportSize(desktop);
  await expect(menu(page)).toBeVisible();
});

test('the sandbox holds the slider, and closing it brings the present back', async ({ page }) => {
  await page.setViewportSize(desktop);
  await page.clock.install();
  await page.goto('/');
  await openMenu(page);
  const slider = page.getByRole('slider');
  await expect(sandboxToggle(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(slider).toBeHidden();

  await openSandbox(page);
  await page.reload();
  await expect(sandboxToggle(page)).toHaveAttribute('aria-pressed', 'true');
  const born = Number(await slider.getAttribute('min'));
  await page.clock.runFor(3 * tick);
  await slider.fill(`${born}`);
  const clock = page.locator('ph-tick .tick');
  await expect(clock).toHaveText(born.toLocaleString('en'));

  await sandboxToggle(page).click();
  await page.clock.runFor(1000);
  await expect(slider).toBeHidden();
  const now = async () => Number((await clock.innerText()).replaceAll(',', ''));
  expect(await now()).toBeGreaterThanOrEqual(born + 3);
});

for (const width of [390, 1280]) {
  test(`the eye shows the buildings that are far off, at ${width} px`, async ({ page }) => {
    await arrive(page, width);
    const nanites = page.getByRole('button', { name: 'Nanite Factory', exact: true });
    const eye = page.getByRole('button', { name: 'Show buildings that are far off' });
    await expect(page.getByRole('button', { name: 'Robotics Factory', exact: true })).toBeVisible();
    await expect(nanites).toBeHidden();

    await openMenu(page);
    await expect(eye).toHaveAttribute('aria-pressed', 'false');
    await eye.click();
    await expect(eye).toHaveAttribute('aria-pressed', 'true');
    await closeMenu(page);
    await expect(nanites).toBeVisible();

    await page.reload();
    await expect(nanites).toBeVisible();
    await openMenu(page);
    await eye.click();
    await closeMenu(page);
    await expect(nanites).toBeHidden();
  });
}
