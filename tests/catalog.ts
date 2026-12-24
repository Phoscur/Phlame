import { expect, type Locator, type Page } from '@playwright/test';

/** one component after the other, so that the length of the whole catalog does not matter */
export async function eachComponent(
  page: Page,
  look: (entry: Locator, title: string) => Promise<unknown>,
) {
  const picker = page.getByRole('combobox', { name: 'Component' });
  const titles = (await picker.locator('option').allTextContents()).slice(1);
  expect(titles.length).toBeGreaterThan(0);
  for (const title of titles) {
    await picker.selectOption({ label: title });
    const entry = page.locator('.catalog-entry').filter({ visible: true });
    await expect(entry.getByRole('heading', { name: title, exact: true, level: 2 })).toBeVisible();
    await look(entry, title);
  }
}
