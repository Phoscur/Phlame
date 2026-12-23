import { test, expect } from '@playwright/test';
import { staticGame } from '../playwright.config';

for (const address of ['/', '/catalog.html', staticGame]) {
  test(`headlines come in our own font, from our own address, at ${address}`, async ({ page }) => {
    const fonts: string[] = [];
    page.on('request', (request) => {
      if (request.resourceType() === 'font') fonts.push(request.url());
    });
    await page.goto(address);
    await expect(page.getByRole('heading', { name: 'Planet', exact: true }).first()).toBeVisible();

    const status = () =>
      page.evaluate(() =>
        [...document.fonts].map((font) => `${font.family.replaceAll('"', '')} ${font.status}`),
      );
    await expect.poll(status).toEqual(['Archivo Black loaded']);
    const { origin } = new URL(page.url());
    expect(fonts.map((font) => new URL(font).origin)).toEqual([origin]);
  });
}
