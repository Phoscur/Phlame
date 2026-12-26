import { expect, type Page } from '@playwright/test';

/** as the catalog lists them; `the catalog shows every registry entry` holds the two together */
export const components = [
  'Game page',
  'Several planets',
  'Planet panel',
  'Queue of orders',
  'Stock',
  'Building pictures',
  'Technology emblems',
  'Unfolded building card',
  'Icons',
  'Colour tokens',
  'Modal',
  'Side menu',
  'Language and appearance',
  'Session entries',
  'Clock',
  'Percent',
  'Tick',
  'Light of the tick',
  'Tick slider',
] as const;

export const componentPicker = (page: Page) => page.getByRole('combobox', { name: 'Component' });

/** shows one component alone */
export async function showComponent(page: Page, title: (typeof components)[number]) {
  await componentPicker(page).selectOption({ label: title });
  const entry = page.locator('.catalog-entry').filter({ visible: true });
  await expect(entry.getByRole('heading', { name: title, exact: true, level: 2 })).toBeVisible();
  return entry;
}
