// The performance budget of docs/ARCHITECTURE.md, on every built article page.
// Sizes are compressed here, because the preview server does not compress.
import { gzipSync } from 'node:zlib';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { listPages } from '../../src/lib/content-index.ts';
import { href } from '../../src/lib/graph.ts';

const get = async (request: APIRequestContext, url: string) => (await request.get(url)).text();
const all = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((match) => match[1]!);
const size = (parts: string[]) => gzipSync(parts.join('\n')).length;

test.skip(({ browserName }) => browserName !== 'chromium', 'the files are the same for every browser');

test('HTML and CSS are 40 KB or less, and JavaScript before search 4 KB or less', async ({ request }) => {
  for (const page of listPages('sample-content')) {
    const url = href(page);
    const html = await get(request, url);

    const css = [...all(html, /<style\b[^>]*>([\s\S]*?)<\/style>/g)];
    for (const link of all(html, /<link rel="stylesheet" href="([^"]+)"/g)) css.push(await get(request, link));
    // A chosen theme adds one sheet: count the largest.
    const themes = all(html, /\/_astro\/((?:broadsheet|teletype|descent)\.[\w-]+\.css)/g);
    const sheets = await Promise.all([...new Set(themes)].map((name) => get(request, `/_astro/${name}`)));
    sheets.sort((a, b) => b.length - a.length);
    expect(size([html, ...css, sheets[0] ?? '']), `${url}: HTML and CSS`).toBeLessThanOrEqual(40 * 1024);

    const scripts = all(html, /<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g);
    const queue = [...all(html, /<script\b[^>]*\bsrc="([^"]+)"/g), ...all(html, /<link rel="modulepreload"[^>]*href="([^"]+)"/g)];
    const fetched = new Set<string>();
    for (let src = queue.shift(); src; src = queue.shift()) {
      if (fetched.has(src)) continue;
      fetched.add(src);
      const code = await get(request, src);
      scripts.push(code);
      // What a module imports straight away is fetched too.
      queue.push(...all(code, /\bimport[^"'`()]*?["'`]\.\/([\w.-]+\.js)["'`]/g).map((name) => `/_astro/${name}`));
    }
    expect(size(scripts), `${url}: JavaScript`).toBeLessThanOrEqual(4 * 1024);
  }
});

test('every image has its size, and only the largest of the first screen is eager', async ({ page }) => {
  for (const entry of listPages('sample-content')) {
    await page.goto(href(entry));
    const images = await page.locator('main img:not(.icon)').evaluateAll((all) =>
      all.map((img) => ({
        sized: img.hasAttribute('width') && img.hasAttribute('height'),
        eager: img.getAttribute('loading') !== 'lazy',
        first: img.getBoundingClientRect().top < innerHeight,
        priority: img.getAttribute('fetchpriority'),
        hero: !!img.closest('.infobox'),
      })),
    );
    for (const image of images) {
      expect(image.sized, href(entry)).toBe(true);
      if (image.hero) expect(image, href(entry)).toMatchObject({ eager: true, priority: 'high' });
      else expect(image.eager, `${href(entry)}: only the infobox image is eager`).toBe(false);
    }
  }
});
