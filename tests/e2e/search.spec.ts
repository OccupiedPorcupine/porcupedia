import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Search' });
const field = (page: Page) => dialog(page).getByRole('searchbox');
const links = (page: Page) => dialog(page).locator('.search-results a');
const header = (page: Page) => page.getByRole('searchbox', { name: 'Search the wiki' });

test('an article loads no search code or index until search is used', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(new URL(request.url()).pathname));
  await page.goto('/wiki/paper-lantern/', { waitUntil: 'networkidle' });
  expect(requests.filter((path) => /pagefind|search|\.js$/i.test(path))).toEqual([]);
  const scripts = await page.locator('script').allTextContents();
  const opener = scripts.filter((code) => code.includes('search-box'));
  expect(opener).toHaveLength(1);
  expect(Buffer.byteLength(opener[0]!)).toBeLessThanOrEqual(1024);

  await header(page).focus();
  await expect.poll(() => requests.some((path) => path === '/pagefind/pagefind.js')).toBe(true);
  await expect(dialog(page)).toHaveCount(0);
});

test('opens with a click, a slash and Ctrl or Cmd+K, and closes with Escape', async ({ page }) => {
  await page.goto('/wiki/paper-lantern/');
  for (const open of [() => header(page).click(), () => page.keyboard.press('/'),
    () => page.keyboard.press('Control+k'), () => page.keyboard.press('Meta+k')]) {
    await page.locator('h1').click();
    await open();
    await expect(field(page)).toBeFocused();
    await field(page).fill('lantern');
    await expect(links(page).first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
  }
});

test('a slash typed into a field stays in the field', async ({ page }) => {
  await page.goto('/search/');
  const input = page.getByRole('searchbox', { name: 'Search terms' });
  await input.press('/');
  await expect(input).toHaveValue('/');
  await expect(dialog(page)).toHaveCount(0);
});

test('results show title, kind and text, work with the arrow keys and announce a count', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('/');
  await field(page).pressSequentially('moon');
  const first = links(page).first();
  await expect(first.locator('.search-title')).not.toBeEmpty();
  await expect(first.locator('.search-kind')).not.toBeEmpty();
  await expect(first.locator('mark').first()).toBeVisible();
  await expect(dialog(page).getByRole('status')).toHaveText(/^\d+ results?$/);

  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);

  await page.keyboard.press('ArrowDown');
  await expect(first).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(field(page)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  const target = await first.getAttribute('href');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`${target}$`));
});

test('Enter in the field opens the first result', async ({ page }) => {
  await page.goto('/');
  await header(page).click();
  await field(page).fill('Paper Lantern');
  await field(page).press('Enter');
  await expect(page).toHaveURL(/\/(wiki|item)\/[a-z-]+\/$/);
});

test('the first results appear within 200 ms once loaded', async ({ page }) => {
  await page.goto('/');
  await header(page).click();
  await field(page).fill('paper');
  await expect(links(page).first()).toBeVisible();
  await field(page).fill('');
  await expect(links(page)).toHaveCount(0);
  const elapsed = await field(page).evaluate(async (input: HTMLInputElement) => {
    const start = performance.now();
    input.value = 'tide';
    input.dispatchEvent(new Event('input'));
    while (!document.querySelector('.search-dialog li')) await new Promise(requestAnimationFrame);
    return performance.now() - start;
  });
  expect(elapsed).toBeLessThan(200);
});

test('says when nothing matches', async ({ page }) => {
  await page.goto('/');
  await header(page).click();
  await field(page).fill('zzqxv');
  await expect(dialog(page).getByRole('status')).toHaveText('No results for “zzqxv”.');
});

test('says when the index cannot load', async ({ page }) => {
  await page.route('**/pagefind/**', (route) => route.abort());
  await page.goto('/');
  await header(page).click();
  await field(page).fill('lantern');
  await expect(dialog(page).getByRole('status')).toContainText('Search could not load');
  await expect(dialog(page).getByRole('link', { name: 'browse all pages', exact: true })).toBeVisible();
  await page.goto('/search/?q=lantern');
  await expect(page.locator('main').getByRole('status')).toContainText('Search could not load');
});

test('the search page reads ?q= and filters by kind, status and category', async ({ page }) => {
  await page.goto('/search/?q=paper');
  const status = page.locator('main').getByRole('status');
  const results = page.locator('main .search-results a');
  await expect(status).toHaveText(/results?$/);
  const all = await results.count();
  expect(all).toBeGreaterThan(1);

  await page.getByLabel('Kind').selectOption('app');
  await expect.poll(() => results.count()).toBeLessThan(all);
  await expect(page).toHaveURL(/kind=app/);
  for (const kind of await results.locator('.search-kind').allTextContents()) expect(kind).toBe('App');

  await page.getByRole('searchbox', { name: 'Search terms' }).fill('');
  await page.getByLabel('Kind').selectOption('');
  await page.getByLabel('Status').selectOption('active');
  await expect(status).toHaveText(/results?$/);
  await page.getByLabel('Status').selectOption('');
  await page.getByLabel('Category').selectOption('lighting');
  await expect(page.locator('main .search-title', { hasText: /^Paper Lantern$/ })).toHaveCount(1);

  await page.reload();
  await expect(page.getByLabel('Category')).toHaveValue('lighting');
});

test('the search page has no accessibility problems and fits a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/search/?q=paper');
  await expect(page.locator('main .search-results a').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
});

test('without JavaScript the header form reaches the search page and A to Z', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  await header(page).fill('lantern');
  await header(page).press('Enter');
  await expect(page).toHaveURL(/\/search\/\?q=lantern$/);
  await expect(page.getByRole('link', { name: 'browse all pages from A to Z' })).toBeVisible();
  await expect(page.locator('.search-form')).toBeHidden();
  await context.close();
});
