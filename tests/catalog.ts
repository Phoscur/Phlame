import { expect, type Page } from '@playwright/test';

/** as the catalog lists them; `the catalog shows every registry entry` holds the two together */
export const components = [
  'Game page',
  'Several planets',
  'Planet panel',
  'Planet pictures',
  'Queue of orders',
  'Stock',
  'Building pictures',
  'Technology emblems',
  'Technology cards',
  'Unfolded building card',
  'Colony offer',
  'Icons',
  'Colour tokens',
  'Modal',
  'Side menu',
  'Language and appearance',
  'Session entries',
  'Save that moves to other rules',
  'Clock',
  'Percent',
  'Tick',
  'Light of the tick',
  'Tick slider',
] as const;

export const previewWidths = [390, 1280, 2560] as const;

export const componentPicker = (page: Page) => page.getByRole('combobox', { name: 'Component' });

/** shows one component alone */
export async function showComponent(page: Page, title: (typeof components)[number]) {
  await componentPicker(page).selectOption({ label: title });
  const entry = page.locator('.catalog-entry').filter({ visible: true });
  await expect(entry.getByRole('heading', { name: title, exact: true, level: 2 })).toBeVisible();
  return entry;
}

/** gives the window and the components in it one of the widths the catalog offers */
export async function showWidth(page: Page, width: (typeof previewWidths)[number]) {
  await page.setViewportSize({ width, height: 900 });
  const preview = page.getByRole('button', { name: `${width} px` });
  await preview.click();
  await expect(preview).toHaveAttribute('aria-pressed', 'true');
}
