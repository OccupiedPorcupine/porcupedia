// The finished site as one thing: every route, in every theme, at every width.
import { expect, test, type Page } from '@playwright/test';
import { listPages, readContent } from '../../src/lib/content-index.ts';
import { href } from '../../src/lib/graph.ts';

const themes = ['paper', 'ink', 'broadsheet', 'teletype', 'descent'];
const widths = [320, 768, 1280, 2560];
const categories = [...new Set(readContent('sample-content').pages.flatMap((p) => p.data.categories ?? []))];
export const routes = [
  '/',
  href('all'),
  href('map'),
  href('search'),
  '/404.html',
  ...categories.map((slug) => href({ collection: 'categories', slug })),
  ...listPages('sample-content').map(href),
];

const use = (page: Page, theme: string) =>
  page.addInitScript((value) => localStorage.setItem('porcupedia-theme', value), theme);

/** Parts that stick out of the screen with nothing to scroll them into view. */
const clipped = (page: Page) =>
  page.evaluate(() => {
    const root = document.documentElement;
    const wide = root.scrollWidth - root.clientWidth;
    const out = wide > 0 ? [`the page scrolls sideways by ${wide}px`] : [];
    for (const element of document.querySelectorAll('header *, main *, footer *')) {
      const box = element.getBoundingClientRect();
      if (box.width === 0 || (box.right <= root.clientWidth + 1 && box.left >= -1)) continue;
      let parent = element.parentElement;
      while (parent && parent !== document.body && getComputedStyle(parent).overflowX === 'visible') {
        parent = parent.parentElement;
      }
      // Inside a box that scrolls or clips on purpose, or hidden from sight.
      if (parent && parent !== document.body) continue;
      out.push(`${element.tagName.toLowerCase()}.${element.getAttribute('class') ?? ''}`);
    }
    return [...new Set(out)];
  });

for (const theme of themes) {
  test(`${theme}: every route fits every width, with no errors or other origins`, async ({ page, baseURL }) => {
    test.setTimeout(180_000);
    await use(page, theme);
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(`${page.url()}: ${error.message}`));
    page.on('console', (message) => {
      // The not found page answers with 404, which the browser reports.
      if (message.type() === 'error' && !page.url().endsWith('/404.html')) {
        problems.push(`${page.url()}: ${message.text()}`);
      }
    });
    page.on('request', (request) => {
      const url = request.url();
      if (!url.startsWith(baseURL!) && !url.startsWith('data:')) problems.push(`another origin: ${url}`);
    });
    for (const route of routes) {
      await page.goto(route);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      // Leaving while search is still fetching its index reads as a failure in WebKit.
      await page.waitForLoadState('networkidle');
      for (const width of widths) {
        await page.setViewportSize({ width, height: 800 });
        for (const problem of await clipped(page)) problems.push(`${route} at ${width}: ${problem}`);
      }
    }
    expect(problems).toEqual([]);
  });

  test(`${theme}: the search page leaves room to type`, async ({ page }) => {
    await use(page, theme);
    await page.goto(href('search'));
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      const field = await page.locator('.search-form input').boundingBox();
      expect(field!.width, `at ${width}`).toBeGreaterThanOrEqual(180);
    }
  });
}

const sample = ['/', href('all'), href('map'), href('search'), '/category/lighting/', '/item/moon-phase/', '/wiki/paper-lantern/', '/wiki/tide-clock/', '/404.html'];

// Safari only reaches links with Option+Tab unless the reader has asked otherwise.
const tab = (browserName: string) => (browserName === 'webkit' ? 'Alt+Tab' : 'Tab');

test('every control can be reached by keyboard, and shows where the focus is', async ({ page, browserName }) => {
  for (const route of sample) {
    await page.goto(route);
    const expected = await page.evaluate(() => {
      const controls = document.querySelectorAll<HTMLElement>('a[href], button, input, select, summary, [tabindex="0"]');
      let number = 0;
      for (const control of controls) {
        const style = getComputedStyle(control);
        if (control.checkVisibility() && style.visibility === 'visible') control.dataset['reach'] = String(number++);
      }
      return number;
    });
    const seen = new Set<string>();
    const unmarked: string[] = [];
    for (let i = 0; i < expected * 2 + 10 && seen.size < expected; i++) {
      await page.keyboard.press(tab(browserName));
      const focus = await page.evaluate(() => {
        const element = document.activeElement as HTMLElement | SVGElement | null;
        if (!element || element === document.body) return undefined;
        const style = getComputedStyle(element);
        const box = element.getBoundingClientRect();
        return {
          id: element.dataset['reach'],
          name: `${element.tagName} ${element.textContent?.trim().slice(0, 30)}`,
          shown: style.outlineStyle !== 'none' && box.width > 0 && box.right > 0 && box.bottom > 0 && box.top < innerHeight,
        };
      });
      if (focus?.id !== undefined) seen.add(focus.id);
      if (focus && !focus.shown) unmarked.push(focus.name);
    }
    expect(unmarked, route).toEqual([]);
    expect(seen.size, `${route}: controls reached`).toBe(expected);
  }
});

test('at 200% zoom nothing scrolls sideways', async ({ browser, baseURL }) => {
  // A 1280 by 800 window at twice the size has half the room.
  const context = await browser.newContext({ viewport: { width: 640, height: 400 }, deviceScaleFactor: 2, baseURL: baseURL! });
  const page = await context.newPage();
  for (const theme of themes) {
    await use(page, theme);
    for (const route of sample) {
      await page.goto(route);
      expect(await clipped(page), `${theme} ${route}`).toEqual([]);
    }
  }
  await context.close();
});

test('with reduced motion nothing on the site moves', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce', baseURL: baseURL! });
  const page = await context.newPage();
  for (const theme of themes) {
    await use(page, theme);
    for (const route of sample) {
      await page.goto(route);
      const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
      expect(moving, `${theme} ${route}`).toBe(0);
    }
  }
  await context.close();
});

test('printing is black on white without the site around it', async ({ page }) => {
  for (const theme of themes) {
    await use(page, theme);
    await page.goto('/wiki/paper-lantern/');
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(page.locator('.sidebar')).toBeHidden();
    await expect(page.locator('.site-header form')).toBeHidden();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.emulateMedia({ media: 'screen' });
  }
});

test('forced colours and no JavaScript still show every page', async ({ browser, baseURL }) => {
  for (const options of [{ forcedColors: 'active' as const }, { javaScriptEnabled: false }]) {
    const context = await browser.newContext({ ...options, baseURL: baseURL! });
    const page = await context.newPage();
    for (const route of sample) {
      await page.goto(route);
      await expect(page.locator('h1')).toBeVisible();
      expect(await clipped(page), `${route} ${JSON.stringify(options)}`).toEqual([]);
    }
    await context.close();
  }
});
