import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { listPages } from '../../src/lib/content-index.ts';
import { href } from '../../src/lib/graph.ts';

const paths = listPages('sample-content').map(href);

for (const width of [320, 768, 1280, 2560]) {
  test(`no article scrolls sideways at ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of paths) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
  });
}

for (const [width, scheme] of [[320, 'light'], [1280, 'light'], [1280, 'dark']] as const) {
  test(`axe finds nothing on any article at ${width} pixels, ${scheme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: scheme });
    for (const path of paths) {
      await page.goto(path);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`), path).toEqual([]);
    }
  });
}

test('a page with no optional fields has nothing empty', async ({ page }) => {
  await page.goto('/wiki/pebble-patience/');
  await expect(page.locator('.infobox tr')).toHaveCount(3);
  // Another page relates to it, so "Related" is the only section it has.
  await expect(page.locator('main h2, main h3')).toHaveText(['Related']);
  await expect(page.locator('.navbox, .recipe, .gallery, .media')).toHaveCount(0);
  const empty = await page
    .locator('main :is(div, p, ul, ol, dl, section, nav, table, td)')
    .evaluateAll((all) => all.filter((el) => !el.textContent?.trim() && !el.querySelector('img, .icon')).length);
  expect(empty).toBe(0);
});

test('the parts of a full article, without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto('/wiki/paper-lantern/');
  await expect(page.locator('.recipe .ingredients li')).toHaveCount(4);
  await expect(page.locator('.relations')).toContainText('Basis for:');
  await expect(page.locator('.navbox')).toContainText('Desk Garden');
  const contents = page.locator('.toc-side');
  await expect(contents).toBeVisible();
  await contents.getByRole('link', { name: 'Trivia' }).click();
  await expect(page).toHaveURL(/#trivia$/);
  await expect(page.getByRole('link', { name: 'Link to section: History' })).toHaveAttribute('href', '#history');

  await page.setViewportSize({ width: 320, height: 700 });
  await expect(contents).toBeHidden();
  await page.locator('.toc-inline summary').click();
  await expect(page.locator('.toc-inline').getByRole('link', { name: 'Recipe' })).toBeVisible();
  const top = async (selector: string) => (await page.locator(selector).first().boundingBox())!.y;
  expect(await top('.article-body > p')).toBeLessThan(await top('.infobox'));
  await context.close();
});

test('headings share the paragraph column, and contents follow the opening', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/wiki/paper-lantern/');
  const widths = await page.locator('.article-body > :is(p, h2, pre)').evaluateAll((all) => all.map((el) => el.getBoundingClientRect().width));
  const column = await page.locator('.article > section').first().evaluate((el) => el.getBoundingClientRect().width);
  for (const width of widths) expect(width).toBeLessThanOrEqual(column + 1);

  await page.setViewportSize({ width: 768, height: 900 });
  const top = async (selector: string) => (await page.locator(selector).first().boundingBox())!.y;
  expect(await top('.article-body > p')).toBeLessThan(await top('.toc-inline'));
});

test('a wide picture stays beside the infobox, with no gap above it', async ({ page }) => {
  for (const width of [800, 1000, 1200]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/wiki/paper-lantern/');
    const picture = page.locator('.article-body > p:has(> img)');
    const before = (await picture.evaluate((el) => el.previousElementSibling!.getBoundingClientRect().bottom));
    const top = (await picture.locator('img').boundingBox())!.y;
    expect(top - before, `${width}`).toBeLessThan(40);
  }
});

test('item pages show the recipes they are used in', async ({ page }) => {
  await page.goto('/item/moon-phase/');
  await expect(page.getByRole('heading', { name: 'Used in' })).toBeVisible();
  await expect(page.locator('.recipe')).toHaveCount(2);
  await expect(page.locator('.slot-current').first()).toContainText('Moon phase');
});

test('print keeps the infobox and drops navigation', async ({ page }) => {
  await page.goto('/wiki/paper-lantern/');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.infobox')).toBeVisible();
  for (const hidden of ['.site-header', '.sidebar', '.navbox', '.toc-inline']) {
    await expect(page.locator(hidden)).toBeHidden();
  }
});

test('on a small screen only the first paragraph comes before the infobox', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/wiki/paper-lantern/');
  // The sample page has one opening paragraph, so give it a second.
  await page.locator('.toc-inline').evaluate((contents) => {
    const second = document.createElement('p');
    second.id = 'second';
    second.textContent = 'A second opening paragraph.';
    contents.after(second);
  });
  const top = async (selector: string) => (await page.locator(selector).first().boundingBox())!.y;
  expect(await top('.article-body > .infobox + p')).toBeLessThan(await top('.infobox'));
  expect(await top('#second')).toBeGreaterThan(await top('.toc-inline'));
});
