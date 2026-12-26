import { test, expect, type Page } from '@playwright/test';

const nameBegins = 131;

async function visitPictures(page: Page) {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/catalog.html');
  await page
    .getByRole('combobox', { name: 'Component' })
    .selectOption({ label: 'Building pictures' });
  const scenes = page.locator('.phb:visible');
  await expect(scenes).toHaveCount(84);
  return scenes;
}

test('nothing of a building stands before the moon', async ({ page }) => {
  const scenes = await visitPictures(page);
  const covered = await scenes.evaluateAll((all) =>
    all.flatMap((scene) => {
      scene.scrollIntoView({ block: 'center' });
      const moon = scene.querySelector('.sun')!.getBoundingClientRect();
      const inTheWay = [0.15, 0.3, 0.5, 0.7, 0.85].flatMap((down) =>
        [0.15, 0.3, 0.5, 0.7, 0.85].flatMap((right) =>
          document
            .elementsFromPoint(moon.x + moon.width * right, moon.y + moon.height * down)
            .filter((part) => part.matches('path, circle, ellipse'))
            .filter((part) => !part.closest('.land') && !part.matches('.veil, .gl')),
        ),
      );
      return inTheWay.length > 0 ? [scene.querySelector('title')!.textContent] : [];
    }),
  );
  expect(covered).toEqual([]);
});

test('the solar tables end above the name, and every signal mast stands on the ground', async ({
  page,
}) => {
  const scenes = await visitPictures(page);
  const sunk = await scenes.evaluateAll(
    (all, nameBegins) =>
      all.flatMap((scene) => {
        const top = scene.getBoundingClientRect().y;
        const lowest = (parts: string, least: number) =>
          [...scene.querySelectorAll(parts)].filter(
            (part) => part.getBoundingClientRect().bottom - top > least,
          );
        const parts = [
          ...lowest('.cell, .cell ~ .b', nameBegins),
          ...lowest('.mast', nameBegins - 7),
        ];
        return parts.length > 0 ? [scene.querySelector('title')!.textContent] : [];
      }),
    nameBegins,
  );
  expect(sunk).toEqual([]);
});
