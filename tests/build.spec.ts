import { test, expect, type Page } from '@playwright/test';
import { tick } from './game';

/**
 * The server's clock goes on, so a tick may end right after the order. A laboratory takes two: the
 * first order of a mine takes one, and could be done before it is seen in the queue.
 */
const orderLaboratory = (page: Page) =>
  page.getByRole('button', { name: 'Build Laboratory' }).click();

test('queue build action', async ({ page }) => {
  page.on('console', (msg) => console.log(msg.text()));
  await page.clock.install();
  await page.goto('/');
  await expect(page.locator('#planet h2')).toBeVisible();

  const queue = page.locator('.buildingQueue li');
  await orderLaboratory(page);
  await expect(queue.filter({ hasText: 'Laboratory' })).toBeVisible();

  await page.reload();
  await page.clock.install();
  await expect(queue.filter({ hasText: 'Laboratory' })).toBeVisible();

  await page.clock.fastForward(5 * tick);
  await expect(queue).toHaveCount(0);

  await page.reload();
  await page.clock.install();
  await expect(
    page.locator('.buildingList li').filter({ hasText: 'Laboratory Level 1' }),
  ).toBeVisible();
});

test('a cancelled build stays cancelled after a reload', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await expect(page.locator('#planet h2')).toBeVisible();

  const queue = page.locator('.buildingQueue li');
  await orderLaboratory(page);
  await expect(queue.filter({ hasText: 'Laboratory' })).toBeVisible();
  await page.getByRole('button', { name: 'Upgrade Metal Mine' }).click();
  await expect(queue.filter({ hasText: 'Metal Mine' })).toBeVisible();

  const cancelled = page.waitForResponse(
    (r) => r.url().includes('/actions') && r.request().method() === 'POST' && r.status() === 201,
  );
  await queue.filter({ hasText: 'Metal Mine' }).getByRole('button', { name: 'Cancel' }).click();
  await cancelled;
  await expect(queue.filter({ hasText: 'Metal Mine' })).toHaveCount(0);

  await page.reload();
  await page.clock.install();
  await expect(queue.filter({ hasText: 'Laboratory' })).toBeVisible();
  await expect(queue.filter({ hasText: 'Metal Mine' })).toHaveCount(0);
  await expect(queue).toHaveCount(1);
});
