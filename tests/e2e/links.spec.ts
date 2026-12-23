import { expect, test } from '@playwright/test';

test('a preview follows the pointer and the keyboard, and Escape closes it', async ({ page }) => {
  await page.goto('/wiki/paper-lantern/');
  const link = page.locator('a.wikilink', { hasText: 'phase of the moon' });
  const card = page.getByRole('tooltip');

  await link.hover();
  await expect(card).toContainText('Moon phase');
  await expect(card).toContainText('How much of the moon appears lit.');
  await expect(card.locator('svg.icon')).toHaveCount(1);
  await expect(link).toHaveAttribute('aria-describedby', 'preview');

  await page.mouse.move(0, 0);
  await expect(card).toBeHidden();

  await link.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(card).toContainText('Moon phase');
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
});

test('the preview stays inside a narrow window', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/wiki/paper-lantern/');
  await page.locator('a.wikilink', { hasText: 'phase of the moon' }).hover();
  const box = (await page.getByRole('tooltip').boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
});

test('no preview on touch screens', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 700 } });
  const page = await context.newPage();
  await page.goto('/wiki/paper-lantern/');
  await page.locator('a.wikilink', { hasText: 'phase of the moon' }).dispatchEvent('pointerover');
  await page.waitForTimeout(300);
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await context.close();
});

test('sprites are hidden from screen readers and stay 16 pixels', async ({ page }) => {
  await page.goto('/wiki/paper-lantern/');
  for (const icon of await page.locator('a.wikilink > .icon, a.page-link > .icon').all()) {
    const box = (await icon.boundingBox())!;
    expect([box.width, box.height]).toEqual([16, 16]);
  }
  await expect(page.locator('a svg.icon:not([aria-hidden="true"])')).toHaveCount(0);
});
