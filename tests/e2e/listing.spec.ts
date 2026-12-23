import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { listPages, readContent } from '../../src/lib/content-index.ts';
import { buildGraph, href } from '../../src/lib/graph.ts';

const content = readContent('sample-content');
const { graph } = buildGraph(content.pages);
const paths = [
  '/',
  '/all/',
  '/404.html',
  ...graph.categories.map((c) => href({ collection: 'categories', slug: c.slug })),
];
const projects = listPages('sample-content').filter((p) => p.collection === 'projects');

for (const width of [320, 768, 1280, 2560]) {
  test(`no listing scrolls sideways at ${width} pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of paths) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
  });
}

for (const [width, scheme] of [[320, 'light'], [1280, 'light'], [1280, 'dark']] as const) {
  test(`axe finds nothing on any listing at ${width} pixels, ${scheme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: scheme });
    for (const path of paths) {
      await page.goto(path);
      // Open everything, so that the hidden lists are checked too.
      await page.locator('details').evaluateAll((all) => all.forEach((d) => d.setAttribute('open', '')));
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`), path).toEqual([]);
    }
  });
}

test('the main page has its parts, without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Welcome to ${content.site.title}`);
  await expect(page.locator('.counts')).toContainText(`${projects.length} projects`);
  await expect(page.locator('main h2')).toHaveText([
    'Featured project', 'Did you know', 'Recently updated', 'Inventory', 'Browse',
  ]);
  const featured = await page.locator('.featured h3 a').getAttribute('href');
  expect(content.site.featured.map((slug) => `/wiki/${slug}/`)).toContain(featured);
  await expect(page.locator('.inventory li')).toHaveCount(projects.length);
  await expect(page.locator('.recent li').first()).toContainText('Paper Lantern');

  const active = page.locator('details', { hasText: /^Active/ });
  await active.locator('summary').click();
  await expect(active.getByRole('link', { name: 'Paper Lantern' })).toBeVisible();
  await context.close();
});

test('a slot shows one preview on focus and on hover, inside a narrow screen', async ({ page, browserName }) => {
  // Safari only tabs to links with Option held, unless the reader asked otherwise.
  const alt = browserName === 'webkit' ? 'Alt+' : '';
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/');
  const slots = page.locator('.inventory a');
  const card = page.getByRole('tooltip');
  for (let i = 0; i < projects.length; i++) {
    const slot = slots.nth(i);
    await slot.focus();
    await page.keyboard.press(`${alt}Shift+Tab`);
    await page.keyboard.press(`${alt}Tab`);
    await expect(card).toHaveCount(1);
    await expect(card).toContainText((await slot.innerText()).trim());
    const box = (await card.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  await slots.first().hover();
  await expect(card).toHaveCount(1);
});

test('the A to Z page jumps to a letter', async ({ page }) => {
  await page.goto('/all/');
  await expect(page.locator('.index li')).toHaveCount(listPages('sample-content').length);
  await page.getByRole('navigation', { name: 'Jump to letter' }).getByRole('link', { name: 'P' }).click();
  await expect(page).toHaveURL(/#letter-p$/);
  await expect(page.locator('#letter-p')).toBeInViewport();
});

test('the not found page links to search', async ({ page }) => {
  await page.goto('/wiki/no-such-page/');
  await expect(page.getByRole('link', { name: 'Search the wiki' })).toHaveAttribute('href', '/search/');
});
