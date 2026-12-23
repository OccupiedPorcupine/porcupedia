import { expect, test, type Page } from '@playwright/test';
import { listPages } from '../../src/lib/content-index.ts';
import { href } from '../../src/lib/graph.ts';

const links = (page: Page) =>
  page.locator('a[href^="/"]').evaluateAll((anchors) => anchors.map((a) => a.getAttribute('href')!));

test('every route can be reached from the main page', async ({ page }) => {
  const seen = new Set<string>();
  const queue = ['/'];
  for (let path = queue.shift(); path; path = queue.shift()) {
    if (seen.has(path)) continue;
    seen.add(path);
    const response = await page.goto(path);
    // Firefox revisits an image it holds and reports the server's "not modified".
    expect([200, 304], path).toContain(response?.status());
    queue.push(...(await links(page)));
  }
  const expected = [
    ...listPages('sample-content').map(href),
    href('all'),
    href('map'),
    href('search'),
  ];
  for (const path of expected) expect(seen, path).toContain(path);
  expect([...seen].some((path) => path.startsWith('/category/'))).toBe(true);
});

test('an unknown address shows the not found page', async ({ page }) => {
  const response = await page.goto('/wiki/no-such-page/');
  expect(response?.status()).toBe(404);
});

test('an article renders wiki links, images and reverse relations, with no other origin', async ({ page, baseURL }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto('/wiki/paper-lantern/');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Paper Lantern');
  await expect(page.locator('a.wikilink', { hasText: 'phase of the moon' })).toHaveAttribute('href', '/item/moon-phase/');
  await expect(page.locator('pre')).toContainText('[[inside-code]]');
  await expect(page.locator('main')).toContainText('Basis for:');
  // Icons beside links are decoration, with empty alt text on purpose.
  for (const image of await page.locator('main img:not(.icon)').all()) {
    await expect(image).toHaveAttribute('width');
    await expect(image).toHaveAttribute('height');
    await expect(image).not.toHaveAttribute('alt', '');
  }
  expect(requests.filter((url) => !url.startsWith(baseURL!) && !url.startsWith('data:'))).toEqual([]);
});

test('works without JavaScript and fits a narrow screen', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 640 } });
  const page = await context.newPage();
  for (const path of ['/', '/wiki/rooftop-cartographer/', '/wiki/paper-lantern/']) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
  await context.close();
});

test('the tab icons are served', async ({ page, request }) => {
  await page.goto('/');
  const icons = await page.locator('link[rel="icon"]').evaluateAll((all) => all.map((el) => el.getAttribute('href')!));
  expect(icons).toEqual(['/favicon-32.png', '/favicon.svg']);
  for (const icon of icons) expect((await request.get(icon)).status(), icon).toBe(200);
});
