import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

const lantern = '/wiki/paper-lantern/';

/** Scrolls through the page so that lazy images load, and waits for them. */
async function loadImages(page: Page) {
  for (const image of await page.locator('main img').all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  }
}

test('an animation plays, carries a GIF mark and links to the full file', async ({ page, request }) => {
  await page.goto(lantern);
  const figure = page.locator('.media', { has: page.locator('.media-mark') });
  await expect(figure).toHaveCount(1);
  await expect(figure.locator('.media-mark')).toHaveText('GIF');
  await loadImages(page);

  const shown = await figure.locator('img').evaluate((el: HTMLImageElement) => el.currentSrc);
  const full = await figure.locator('a').getAttribute('href');
  for (const url of [shown, full!]) {
    const file = await (await request.get(url)).body();
    expect((await sharp(file).metadata()).pages, url).toBeGreaterThan(1);
  }
});

test('with reduced motion the animation is not requested', async ({ page, browser, baseURL, request }) => {
  await page.goto(lantern);
  const animated = await page.locator('.media:has(.media-mark) img').getAttribute('src');

  // A new browser context, so that nothing was loaded before the preference.
  const context = await browser.newContext({ reducedMotion: 'reduce', baseURL: baseURL! });
  const calm = await context.newPage();
  const requested: string[] = [];
  calm.on('request', (r) => requested.push(new URL(r.url()).pathname));
  await calm.goto(lantern);
  await loadImages(calm);

  expect(requested).not.toContain(animated);
  const still = await calm.locator('.media:has(.media-mark) img').evaluate((el: HTMLImageElement) => el.currentSrc);
  const file = await (await request.get(still)).body();
  expect((await sharp(file).metadata()).pages ?? 1).toBe(1);
  await context.close();
});

test('images are never enlarged, and only the first one is eager', async ({ page }) => {
  await page.goto(lantern);
  await loadImages(page);
  for (const image of await page.locator('.media img').all()) {
    const sizes = await image.evaluate((el: HTMLImageElement) => ({
      shown: el.getBoundingClientRect().width,
      stated: Number(el.getAttribute('width')),
    }));
    expect(sizes.shown).toBeLessThanOrEqual(sizes.stated + 1);
  }
  await expect(page.locator('.media img[loading="eager"]')).toHaveCount(1);
});

test('no sample page shifts its layout', async ({ page }) => {
  await page.addInitScript(() => {
    const shifts: number[] = [];
    (window as unknown as { shifts: number[] }).shifts = shifts;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) shifts.push((entry as unknown as { value: number }).value);
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto('/all/');
  const paths = await page
    .locator('main a[href^="/wiki/"], main a[href^="/item/"]')
    .evaluateAll((links) => [...new Set(links.map((a) => a.getAttribute('href')!))]);
  expect(paths).toContain(lantern);

  for (const viewport of [{ width: 1280, height: 800 }, { width: 375, height: 700 }]) {
    await page.setViewportSize(viewport);
    for (const path of ['/', ...paths]) {
      await page.goto(path, { waitUntil: 'load' });
      await loadImages(page);
      const total = await page.evaluate(() => (window as unknown as { shifts: number[] }).shifts.reduce((a, b) => a + b, 0));
      expect(total, `${path} at ${viewport.width}`).toBe(0);
    }
  }
});

const clock = '/wiki/tide-clock/';

test('an animated page icon is drawn still, beside links and on its page', async ({ page, request }) => {
  const places = [
    [clock, '.infobox-icon img.icon'],
    ['/all/', 'main img.icon[data-title="Tide Clock"]'],
    ['/wiki/paper-lantern/', '.article-body a.wikilink img.icon[data-title="Tide Clock"]'],
  ] as const;
  for (const [route, icon] of places) {
    await page.goto(route);
    const sources = await page.locator(icon).evaluateAll((all) => all.map((img) => img.getAttribute('src')!));
    expect(sources.length, route).toBeGreaterThan(0);
    for (const src of sources) {
      const file = await (await request.get(src)).body();
      expect((await sharp(file).metadata()).pages ?? 1, `${route} ${src}`).toBe(1);
    }
  }
});

test('a GIF written in the body carries the mark and keeps still under reduced motion', async ({ page, browser, baseURL, request }) => {
  await page.goto(clock);
  await loadImages(page);
  const swinging = { name: 'The hand swinging from high water to low' };
  const body = page.getByRole('link', swinging);
  await expect(body.locator('.media-mark')).toHaveText('GIF');
  const animated = await body.locator('img').getAttribute('src');
  const full = await (await request.get((await body.getAttribute('href'))!)).body();
  expect((await sharp(full).metadata()).pages).toBeGreaterThan(1);
  await expect(page.locator('[data-source]')).toHaveCount(0);

  const context = await browser.newContext({ reducedMotion: 'reduce', baseURL: baseURL! });
  const calm = await context.newPage();
  const requested: string[] = [];
  calm.on('request', (r) => requested.push(new URL(r.url()).pathname));
  await calm.goto(clock);
  await loadImages(calm);
  expect(requested).not.toContain(animated);
  const still = await calm.getByRole('link', swinging).locator('img').evaluate((el: HTMLImageElement) => el.currentSrc);
  const file = await (await request.get(still)).body();
  expect((await sharp(file).metadata()).pages ?? 1).toBe(1);
  await context.close();
});

test('the infobox picture has its caption right under it', async ({ page }) => {
  await page.goto(lantern);
  const figure = page.locator('.infobox .media');
  const link = (await figure.locator('.media-link').boundingBox())!;
  const caption = (await figure.locator('figcaption').boundingBox())!;
  expect(link.y - (await figure.boundingBox())!.y).toBeLessThan(2);
  expect(caption.y - (link.y + link.height)).toBeLessThan(2);
});

test('an SVG works as a page image', async ({ page }) => {
  await page.goto(clock);
  await loadImages(page);
  await expect(page.locator('.gallery img')).toHaveAttribute('src', /\.svg$/);
});

for (const [device, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 375, height: 700 }]] as const) {
  test(`an opened picture closes by button, outside click and Escape on a ${device}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(lantern);
    const link = page.locator('.infobox a.media-link');
    const dialog = page.getByRole('dialog', { name: 'Picture' });
    const ways = [
      () => dialog.getByRole('button', { name: 'Close' }).click(),
      () => page.mouse.click(4, viewport.height - 4),
      () => page.keyboard.press('Escape'),
    ];
    for (const close of ways) {
      await link.click();
      await expect(dialog.locator('img')).toHaveAttribute('src', /\/_astro\//);
      await expect(dialog.getByRole('button', { name: 'Close' })).toBeInViewport();
      await dialog.locator('img').click();
      await expect(dialog).toBeVisible();
      await close();
      await expect(dialog).toHaveCount(0);
      expect(new URL(page.url()).pathname).toBe(lantern);
    }
  });
}

test('under reduced motion a still animation can be played and stopped', async ({ browser, baseURL, request }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce', baseURL: baseURL! });
  const page = await context.newPage();
  for (const [route, figure] of [[lantern, '.infobox'], [clock, '.article-body']] as const) {
    await page.goto(route);
    const frame = page.locator(`${figure} .media-frame`).first();
    const frames = async () => {
      const src = await frame.locator('img').evaluate((el: HTMLImageElement) => el.currentSrc);
      return src ? (await sharp(await (await request.get(src)).body()).metadata()).pages ?? 1 : 0;
    };
    await frame.scrollIntoViewIfNeeded();
    await expect.poll(frames).toBe(1);
    await frame.getByRole('button', { name: 'Play GIF' }).click();
    await expect.poll(frames).toBeGreaterThan(1);
    await frame.getByRole('button', { name: 'Stop GIF' }).click();
    await expect.poll(frames).toBe(1);
  }
  await context.close();
});

test('with motion allowed there is nothing to press', async ({ page }) => {
  await page.goto(lantern);
  await expect(page.locator('.media-play')).toBeHidden();
});
