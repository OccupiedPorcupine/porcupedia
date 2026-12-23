import { gzipSync } from 'node:zlib';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

const themes = ['paper', 'ink', 'broadsheet', 'teletype', 'descent'] as const;
const names = { paper: 'Paper', ink: 'Ink', broadsheet: 'Broadsheet', teletype: 'Teletype', descent: 'Descent' };
const loadedLater = ['broadsheet', 'teletype', 'descent'];
const article = '/wiki/paper-lantern/';

const save = (page: Page, theme: string) =>
  page.addInitScript((value) => {
    if (!sessionStorage.getItem('seeded')) localStorage.setItem('porcupedia-theme', value);
    sessionStorage.setItem('seeded', '1');
  }, theme);

const open = async (page: Page, theme: string, path = article) => {
  await save(page, theme);
  await page.goto(path);
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await expect(page.locator('body')).toBeVisible();
};

const themeButton = (page: Page) => page.getByRole('button', { name: 'Theme' });
const sheetRequests = (page: Page) => {
  const seen: string[] = [];
  page.on('request', (request) => {
    const match = /\/(broadsheet|teletype|descent)\.[\w-]+\.css/.exec(request.url());
    if (match) seen.push(match[1]!);
  });
  return seen;
};

/** Every colour the browser computed, on every element and pseudo-element. */
const colouredValues = (page: Page) =>
  page.evaluate(() => {
    const properties = [
      'color', 'background-color', 'background-image', 'border-top-color', 'border-right-color',
      'border-bottom-color', 'border-left-color', 'border-image-source', 'outline-color',
      'text-decoration-color', 'text-emphasis-color', 'column-rule-color', 'caret-color', 'accent-color',
      'box-shadow', 'text-shadow', 'fill', 'stroke',
    ];
    const bad: string[] = [];
    for (const element of document.querySelectorAll('*')) {
      // Content images keep their colours; these are elements, not their styles.
      for (const pseudo of [null, '::before', '::after', '::backdrop', '::marker', '::first-letter']) {
        const style = getComputedStyle(element, pseudo);
        for (const property of properties) {
          const value = style.getPropertyValue(property).replaceAll('%23', '#');
          const colours = [
            ...[...value.matchAll(/rgba?\((\d+), (\d+), (\d+)/g)].map((m) => [m[1], m[2], m[3]]),
            ...[...value.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)].map((m) =>
              m[1]!.length === 3 ? [...m[1]!] : [m[1]!.slice(0, 2), m[1]!.slice(2, 4), m[1]!.slice(4)],
            ),
          ];
          const other = /\b(hsla?|hwb|lab|lch|oklab|oklch|color)\(/.test(value);
          if (other || colours.some(([r, g, b]) => r !== g || g !== b)) {
            bad.push(`${element.tagName}.${element.getAttribute('class')}${pseudo ?? ''} ${property}: ${value}`);
          }
        }
      }
    }
    return bad;
  });

for (const theme of themes) {
  test(`${theme}: only neutral greys, strong contrast and no sideways scrolling`, async ({ page }) => {
    for (const path of ['/', article, '/item/moon-phase/', '/all/']) {
      await open(page, theme, path);
      expect(await colouredValues(page), path).toEqual([]);
      for (const width of [1280, 320]) {
        await page.setViewportSize({ width, height: 800 });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `${path} at ${width}`).toBeLessThanOrEqual(0);
        const results = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
        expect(results.violations, `${path} at ${width}`).toEqual([]);
      }
    }
    // Body text is held to the stricter 7:1.
    await page.goto(article);
    const body = await new AxeBuilder({ page }).include('.article-body').withRules(['color-contrast-enhanced']).analyze();
    expect(body.violations).toEqual([]);

    await themeButton(page).click();
    expect(await colouredValues(page), 'menu').toEqual([]);
    const menu = await new AxeBuilder({ page }).include('#theme-menu').withRules(['color-contrast']).analyze();
    expect(menu.violations).toEqual([]);
  });
}

test('the picker works by keyboard and the choice is remembered', async ({ page }) => {
  const sheets = sheetRequests(page);
  await page.goto(article);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'paper');
  await page.waitForLoadState('networkidle');
  expect(sheets, 'nothing extra is fetched for Paper').toEqual([]);

  await themeButton(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('group', { name: 'Theme' })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'Paper' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'ink');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'broadsheet');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('group', { name: 'Theme' })).toBeHidden();
  expect(sheets).toEqual(['broadsheet']);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'broadsheet');
  await themeButton(page).click();
  await expect(page.getByRole('radio', { name: 'Broadsheet' })).toBeChecked();
});

test('the picker works by touch', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(article);
  for (const theme of themes) {
    await themeButton(page).tap();
    await page.locator('#theme-menu').getByText(names[theme], { exact: true }).tap();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    // A tap outside closes the menu. In the corner, where there is nothing else
    // to hit: on the search field, Safari's engine also opens search.
    await page.touchscreen.tap(4, 4);
    await expect(page.getByRole('group', { name: 'Theme' })).toBeHidden();
  }
  await context.close();
});

for (const theme of loadedLater) {
  test(`a saved ${theme} theme is there at the first paint, even on a slow line`, async ({ page }) => {
    await page.route(`**/${theme}.*.css`, async (route) => {
      await new Promise((done) => setTimeout(done, 600));
      await route.continue();
    });
    // Notes how the page looked in every frame in which anything was visible.
    await page.addInitScript(() => {
      const frames: string[] = [];
      Object.assign(window, { frames_: frames });
      const look = () => {
        const body = document.body;
        if (body && getComputedStyle(body).visibility === 'visible') {
          frames.push(getComputedStyle(body, null).getPropertyValue('--sheet-ready'));
        }
        if (frames.length < 5) requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await save(page, theme);
    await page.goto(article);
    await page.waitForFunction(() => (window as unknown as { frames_: string[] }).frames_.length >= 5);
    const frames = await page.evaluate(() => (window as unknown as { frames_: string[] }).frames_);
    expect(new Set(frames)).toEqual(new Set([theme]));
  });
}

test('with no saved choice the page follows the system, without the script too', async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: 'dark' });
  const page = await context.newPage();
  await page.goto(article);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'ink');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'paper');
  await context.close();

  const plain = await browser.newContext({ colorScheme: 'dark', javaScriptEnabled: false });
  const still = await plain.newPage();
  await still.goto(article);
  await expect(still.locator('body')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await expect(still.locator('[data-theme-picker]')).toBeHidden();
  await plain.close();
});

test('blocked storage still gets the system theme and a working picker', async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: 'dark' });
  await context.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });
  const page = await context.newPage();
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  await page.goto(article);
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await themeButton(page).click();
  await expect(page.getByRole('radio', { name: 'Ink' })).toBeChecked();
  await page.getByRole('radio', { name: 'Teletype' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'teletype');
  expect(errors).toEqual([]);
  await context.close();
});

const shaft = (page: Page) =>
  page.evaluate(() => {
    const style = getComputedStyle(document.body, '::before');
    return { content: style.content, height: parseFloat(style.height), animation: style.animationName };
  });

test('Descent digs as the page scrolls, and stands still when asked to', async ({ page }) => {
  await open(page, 'descent');
  const height = page.viewportSize()!.height;
  expect((await shaft(page)).animation).toBe('descent-dig');
  const moved = () => page.evaluate(() => new DOMMatrix(getComputedStyle(document.body, '::before').transform).m42);
  expect(await moved()).toBe(0);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(moved).toBeCloseTo(-4 * height, -1);
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.body, '::after').getPropertyValue('--depth')))
    .toBe('640');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await shaft(page)).toEqual({ content: '""', height, animation: 'none' });
  await page.emulateMedia({ reducedMotion: 'no-preference', forcedColors: 'active' });
  expect((await shaft(page)).content).toBe('none');
});

test('printing uses Paper colours', async ({ page }) => {
  await open(page, 'ink');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});

test('scrolling a long Descent page on a slow processor makes no long task', { tag: '@timing' }, async ({ page }) => {
  await open(page, 'descent');
  await page.evaluate(() => {
    const body = document.querySelector('.article-body')!;
    const copy = body.innerHTML.replaceAll(/ id="[^"]*"/g, '');
    for (let i = 0; i < 40; i++) body.insertAdjacentHTML('beforeend', copy);
  });
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  // Let the layout of the added text finish before watching.
  await page.waitForTimeout(2000);
  await page.evaluate(() => {
    const tasks: number[] = [];
    Object.assign(window, { longTasks: tasks });
    new PerformanceObserver((list) => tasks.push(...list.getEntries().map((e) => e.duration))).observe({
      type: 'longtask',
    });
  });
  await page.mouse.move(600, 400);
  for (let i = 0; i < 60; i++) {
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(30);
  }
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(10000);
  expect(await page.evaluate(() => (window as unknown as { longTasks: number[] }).longTasks)).toEqual([]);
});

test('the theme scripts are 1.5 KB or less, compressed', async ({ page, request }) => {
  const html = await (await request.get(article)).text();
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
  const external = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]!);
  for (const src of external) scripts.push(await (await request.get(src)).text());
  const ours = scripts.filter((code) => /porcupedia-theme|data-sheet/.test(code));
  expect(ours.length).toBeGreaterThanOrEqual(3);
  expect(gzipSync(ours.join('\n')).length).toBeLessThanOrEqual(1536);
  await page.goto(article);
});

test('Broadsheet prints pictures as halftone until they are pointed at or focused', async ({ page }) => {
  await open(page, 'broadsheet');
  const link = page.locator('.infobox .media-link');
  const look = () =>
    link.evaluate((el) => ({
      screen: getComputedStyle(el, '::before').display,
      picture: getComputedStyle(el.querySelector('img')!).filter,
    }));
  expect((await look()).picture).toContain('grayscale(1)');
  await link.focus();
  await expect.poll(look).toEqual({ screen: 'none', picture: 'none' });
});

test('the header does not move when the page is drawn before the picker script runs', async ({ page }) => {
  // Holds the parser between the picker's markup and the script that shows it.
  await page.route(`**${article}`, async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    const held = html.replace(/<script>(?=\(function\(\)\{const sheets)/, '<script src="/hold.js"></script><script>');
    expect(held).not.toBe(html);
    await route.fulfill({ response, body: held });
  });
  let release = () => {};
  const released = new Promise<void>((done) => (release = done));
  await page.route('**/hold.js', async (route) => {
    await released;
    await route.fulfill({ contentType: 'text/javascript', body: '' });
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(article, { waitUntil: 'commit' });

  const field = page.locator('.search-box input');
  const where = () => field.evaluate((input) => input.getBoundingClientRect().x);
  await expect(page.locator('[data-theme-picker]')).toBeAttached();
  await expect(themeButton(page)).toBeHidden();
  const before = await where();
  release();
  await expect(themeButton(page)).toBeVisible();
  expect(await where()).toBe(before);
});

for (const theme of themes) {
  test(`${theme}: the search field's clear button is grey`, async ({ page, browserName }) => {
    test.skip(browserName === 'firefox', 'Firefox draws no clear button');
    await open(page, theme);
    const field = page.locator('.search-box input');
    // Spaces bring up the button without drawing any text, whose antialiasing can
    // be tinted on Linux. Without focus the button is not drawn, and focus alone
    // opens nothing.
    await field.evaluate((input: HTMLInputElement) => {
      input.value = '    ';
      input.focus();
    });
    await field.hover();
    const shot = await field.screenshot();
    const { data, info } = await sharp(shot).raw().toBuffer({ resolveWithObject: true });
    let tinted = 0;
    for (let i = 0; i < data.length; i += info.channels) {
      if (Math.max(data[i]!, data[i + 1]!, data[i + 2]!) - Math.min(data[i]!, data[i + 1]!, data[i + 2]!) > 24) tinted++;
    }
    expect(tinted).toBe(0);
    // And the button was there to be looked at.
    await page.addStyleTag({ content: 'input::-webkit-search-cancel-button { visibility: hidden; }' });
    expect((await field.screenshot()).equals(shot)).toBe(false);
  });

  test(`${theme}: the map, search dialog and preview card are grey and fit`, async ({ page }) => {
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await open(page, theme, '/map/');
      expect(await colouredValues(page), `map at ${width}`).toEqual([]);

      await page.goto(article);
      await page.locator('.article-body a.wikilink').first().focus();
      await expect(page.locator('.preview')).toBeVisible();
      expect(await colouredValues(page), `preview at ${width}`).toEqual([]);

      await page.locator('.search-box input').click();
      await page.locator('.search-dialog input[type="search"]').fill('lantern');
      await expect(page.locator('.search-results a').first()).toBeVisible();
      expect(await colouredValues(page), `search at ${width}`).toEqual([]);
      const results = await new AxeBuilder({ page }).include('.search-dialog').withRules(['color-contrast']).analyze();
      expect(results.violations, `search at ${width}`).toEqual([]);
    }
  });
}

test('Teletype keeps each sprite in its own space', async ({ page }) => {
  await open(page, 'teletype', '/');
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    const spilled = await page.evaluate(() =>
      [...document.querySelectorAll('.wikilink > .icon, .page-link > .icon, .slot-box > .icon')]
        .map((icon) => {
          const link = icon.parentElement!;
          const box = icon.getBoundingClientRect();
          const room = link.matches('.slot-box')
            ? link.getBoundingClientRect().width
            : parseFloat(getComputedStyle(link).paddingLeft);
          return box.width - room;
        })
        .filter((over) => over > 0.5),
    );
    expect(spilled, `at ${width}`).toEqual([]);
    const rows = await page.evaluate(() =>
      ['.site-name', '.search-box', '.theme-button'].map((selector) => {
        const box = document.querySelector(selector)!.getBoundingClientRect();
        return box.top + box.height / 2;
      }),
    );
    expect(Math.max(...rows) - Math.min(...rows), `header at ${width}`).toBeLessThan(12);
  }
  await expect(page.locator('.slot-link').first()).toHaveCSS('text-decoration-line', 'none');
});

for (const theme of themes) {
  test(`${theme}: a one-word name stays on one line in a recipe`, async ({ page }) => {
    await open(page, theme);
    const lines = (word: string) =>
      page.locator('.recipe .slot').first().evaluate((slot, text) => {
        const label = [...slot.childNodes].findLast((node) => node.textContent?.trim())!;
        label.textContent = text;
        const range = document.createRange();
        range.selectNodeContents(label);
        return new Set([...range.getClientRects()].map((box) => Math.round(box.top))).size;
      }, word);
    expect(await lines('WebAssembly')).toBe(1);
    await page.setViewportSize({ width: 320, height: 800 });
    expect(await lines('TypeScript'), 'at 320').toBe(1);
  });
}
