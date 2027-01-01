import { expect, type Locator, type Page } from '@playwright/test';

/** the button of the side menu, in either language */
export const menuButton = (root: Page | Locator) => root.getByRole('button', { name: /^Men[uü]$/ });

/** a phone and a first visit start with a closed menu, a second one on a desktop may not */
export async function openMenu(root: Page | Locator) {
  const button = menuButton(root);
  await expect(button, 'the menu runs').toHaveAttribute('aria-expanded', /./);
  if ((await button.getAttribute('aria-expanded')) === 'false') await button.click();
}

export async function closeMenu(root: Page | Locator) {
  const button = menuButton(root);
  await expect(button, 'the menu runs').toHaveAttribute('aria-expanded', /./);
  if ((await button.getAttribute('aria-expanded')) === 'true') await button.click();
}

export const sandboxToggle = (root: Page | Locator) =>
  root.getByRole('button', { name: 'Sandbox', exact: true });

export async function openSandbox(page: Page) {
  await openMenu(page);
  await sandboxToggle(page).click();
  await expect(sandboxToggle(page)).toHaveAttribute('aria-pressed', 'true');
}

export const interruptionsToggle = (root: Page | Locator) =>
  root.getByRole('button', { name: 'Extend laboratory during research' });

export async function allowInterruptions(page: Page) {
  await openMenu(page);
  await interruptionsToggle(page).click();
  await expect(interruptionsToggle(page)).toHaveAttribute('aria-pressed', 'true');
  await closeMenu(page);
}

export const languageChoice = (root: Page | Locator) =>
  root.getByRole('combobox', { name: /^(Language|Sprache)$/ });

export const appearanceChoice = (root: Page | Locator) =>
  root.getByRole('combobox', { name: /^(Appearance|Darstellung)$/ });

export async function speak(root: Page | Locator, language: 'English' | 'Deutsch') {
  await openMenu(root);
  await languageChoice(root).selectOption({ label: language });
}
