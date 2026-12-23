import { expect, test } from '@playwright/test';

test('a preview follows the pointer and the keyboard, and Escape closes it', async ({ page, browserName }) => {
  // Safari only tabs to links with Option held, unless the reader asked otherwise.
  const alt = browserName === 'webkit' ? 'Alt+' : '';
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
  await page.keyboard.press(`${alt}Shift+Tab`);
  await page.keyboard.press(`${alt}Tab`);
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
    // Firefox measures in fractions of a pixel.
    expect(box.width).toBeCloseTo(16, 2);
    expect(box.height).toBeCloseTo(16, 2);
  }
  await expect(page.locator('a svg.icon:not([aria-hidden="true"])')).toHaveCount(0);
});

test("a page's own icon sits on the line of its link, like a drawn sprite", async ({ page }) => {
  await page.goto('/wiki/paper-lantern/');
  const own = page.locator('.article-body a.wikilink:has(> img.icon)').first();
  const drawn = page.locator('.article-body a.wikilink:has(> svg.icon)').first();
  const offset = (link: typeof own) =>
    link.evaluate((el) => {
      const icon = el.querySelector('.icon')!.getBoundingClientRect();
      const line = el.getClientRects()[0]!;
      return { x: icon.x - line.x, y: icon.y - line.y };
    });
  const [a, b] = [await offset(own), await offset(drawn)];
  expect(Math.abs(a.x - b.x)).toBeLessThan(1);
  expect(Math.abs(a.y - b.y)).toBeLessThan(1);
});

test('a logo is served from its own file and drawn in the frame', async ({ page }) => {
  await page.goto('/item/postbox-service/');
  const use = page.locator('.infobox-icon svg.icon use');
  await expect(use).toHaveAttribute('href', '/logos/postbox-service.svg#logo');
  expect((await page.request.get('/logos/postbox-service.svg')).ok()).toBe(true);
  // An unloaded reference has an empty box.
  await expect.poll(() => use.evaluate((el) => (el as SVGUseElement).getBBox().width)).toBeGreaterThan(0);
  // And it is painted: the frame looks different with the logo taken away.
  const icon = page.locator('.infobox-icon svg.icon');
  const drawn = await icon.screenshot();
  await use.evaluate((el) => el.remove());
  expect((await icon.screenshot()).equals(drawn)).toBe(false);
});
