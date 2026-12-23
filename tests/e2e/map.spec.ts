import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readContent } from '../../src/lib/content-index.ts';
import { buildGraph } from '../../src/lib/graph.ts';

const content = readContent('sample-content');
const { graph } = buildGraph(content.pages);
const projects = content.pages.filter((p) => p.collection === 'projects');
const relations = projects.flatMap((p) => graph.linksFrom(p.slug)).filter((e) => e.type === 'relation');

for (const width of [320, 768, 1280, 2560]) {
  test(`the map scrolls inside its frame at ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/map/');
    for (const items of [false, true]) {
      await page.getByRole('checkbox', { name: 'Show items' }).setChecked(items);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });
}

for (const [width, scheme] of [[320, 'light'], [1280, 'light'], [1280, 'dark']] as const) {
  test(`axe finds nothing on the map at ${width} pixels, ${scheme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/map/');
    for (const items of [false, true]) {
      await page.getByRole('checkbox', { name: 'Show items' }).setChecked(items);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
    }
  });
}

test('items are off until switched on, without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/map/');
  await expect(page.locator('.map-projects .node')).toHaveCount(projects.length);
  await expect(page.locator('.map-projects .line')).toHaveCount(relations.length);
  await expect(page.locator('.map-all')).toBeHidden();
  await expect(page.locator('section.with-items')).toBeHidden();
  await page.getByRole('checkbox', { name: 'Show items' }).check();
  await expect(page.locator('.map-all')).toBeVisible();
  await expect(page.locator('.map-projects')).toBeHidden();
  await expect(page.locator('.map-all .node-items').first()).toBeVisible();
  await expect(page.locator('section.with-items')).toBeVisible();
  await context.close();
});

test('focus keeps the direct neighbours and fades the rest', async ({ page, browserName }) => {
  // Safari only tabs to links with Option held, unless the reader asked otherwise.
  const alt = browserName === 'webkit' ? 'Alt+' : '';
  await page.goto('/map/');
  const opacity = (slug: string) =>
    page.locator(`.map-projects .at-${slug}`).evaluate((el) => getComputedStyle(el).opacity);
  await page.getByRole('region', { name: 'Map drawing' }).focus();
  const first = page.locator('.map-projects a').first();
  await page.keyboard.press(`${alt}Tab`);
  await expect(first).toBeFocused();
  await first.blur();

  await page.locator('.map-projects .at-tide-clock').focus();
  await page.keyboard.press(`${alt}Shift+Tab`);
  await page.keyboard.press(`${alt}Tab`);
  expect(await opacity('tide-clock')).toBe('1');
  expect(await opacity('paper-lantern')).toBe('1');
  expect(await opacity('desk-garden')).toBe('0.2');
});

test('each node is a link and the list gives the same relations', async ({ page }) => {
  await page.goto('/map/');
  await expect(page.locator('section[aria-labelledby="relations"] li')).toHaveCount(relations.length);
  await page.locator('.map-projects .at-paper-lantern').click();
  await expect(page).toHaveURL(/\/wiki\/paper-lantern\/$/);
});
