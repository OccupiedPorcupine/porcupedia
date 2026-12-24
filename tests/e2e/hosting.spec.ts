// Runs the real compose setup against the sample build. Skipped where there is
// no Docker.
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { connect } from 'node:net';
import { networkInterfaces } from 'node:os';
import { listPages } from '../../src/lib/content-index.ts';
import { href } from '../../src/lib/graph.ts';

const docker = (() => {
  try {
    execFileSync('docker', ['compose', 'version'], { stdio: 'ignore' });
    execFileSync('docker', ['info'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

// Its own project name and port, so that a real site is left alone.
const folder = createHash('sha256').update(process.cwd()).digest().readUInt16BE();
const port = 30000 + (folder % 10000);
const base = `http://localhost:${port}`;
const compose = (...args: string[]) =>
  execFileSync('docker', ['compose', '-p', `porcupedia-test-${port}`, ...args], {
    env: { ...process.env, WIKI_PORT: String(port) },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });

test.describe.configure({ mode: 'serial' });
test.skip(!docker, 'Docker is not available');

test.beforeAll(() => {
  test.setTimeout(300_000);
  compose('up', '-d', '--build', '--wait', 'web');
});
test.afterAll(() => {
  if (docker) compose('down');
});

test('status codes, caching and compression', async ({ request }) => {
  // The port can accept connections a moment before Caddy answers.
  await expect.poll(async () => (await request.get(base).catch(() => undefined))?.status()).toBe(200);

  const home = await request.get(base);
  expect(home.headers()['cache-control']).toBe('no-cache');
  const etag = home.headers()['etag']!;
  expect(etag).toBeTruthy();
  expect((await request.get(base, { headers: { 'If-None-Match': etag } })).status()).toBe(304);
  expect(['br', 'gzip', 'zstd']).toContain(home.headers()['content-encoding']);
  const packed = await request.get(base, { headers: { 'Accept-Encoding': 'br' } });
  expect(packed.headers()['content-encoding']).toBe('br');

  expect(home.headers()['content-security-policy']).toBe("frame-ancestors 'none'");
  expect(home.headers()['x-content-type-options']).toBe('nosniff');
  expect(home.headers()['x-robots-tag']).toBe('noindex');
  expect(await home.text()).toMatch(/http-equiv="Content-Security-Policy" content="[^"]*script-src 'self' 'wasm-unsafe-eval' 'sha256-/);

  const asset = readdirSync('dist/_astro')[0]!;
  const hashed = await request.get(`${base}/_astro/${asset}`);
  expect(hashed.status()).toBe(200);
  expect(hashed.headers()['cache-control']).toBe('public, max-age=31536000, immutable');

  // These keep their names between builds, so they must not be held for a year.
  for (const path of ['/search-ui.js', '/pagefind/pagefind.js', '/pagefind/pagefind-entry.json']) {
    const named = await request.get(base + path);
    expect(named.status(), path).toBe(200);
    expect(named.headers()['cache-control'], path).toBe('no-cache');
  }

  const redirect = await request.get(`${base}/wiki/tide-clock`, { maxRedirects: 0 });
  expect(redirect.status()).toBe(308);
});

test("the site's own 404 page, with a 404 status and no long cache", async ({ request }) => {
  for (const path of ['/wiki/no-such-page/', '/_astro/no-such-file.css']) {
    const missing = await request.get(base + path);
    expect(missing.status(), path).toBe(404);
    expect(await missing.text(), path).toContain('No page has this address.');
    expect(missing.headers()['cache-control'], path).toBe('no-cache');
  }
});

test('the port is not open to the network', async () => {
  expect(compose('port', 'web', '8080').trim()).toBe(`127.0.0.1:${port}`);
  const outside = Object.values(networkInterfaces())
    .flat()
    .find((address) => address && address.family === 'IPv4' && !address.internal);
  test.skip(!outside, 'this machine has no network address');
  const reached = await new Promise<boolean>((resolve) => {
    const socket = connect({ host: outside!.address, port, timeout: 2000 });
    const done = (value: boolean) => {
      socket.destroy();
      resolve(value);
    };
    socket.on('connect', () => done(true)).on('error', () => done(false)).on('timeout', () => done(false));
  });
  expect(reached).toBe(false);
});

test('running up again publishes again, without stopping the server', async ({ request }) => {
  const before = (await request.get(base)).headers()['etag'];
  compose('up', '-d', '--wait', 'web');
  await expect.poll(async () => (await request.get(base)).headers()['etag']).not.toBe(before);
});

test('no console errors on any route, or after a search', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`${page.url()}: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`${page.url()}: ${error.message}`));

  const paths = ['/', href('all'), href('map'), href('search'), ...listPages('sample-content').map(href), '/category/games/'];
  for (const path of paths) await page.goto(base + path, { waitUntil: 'networkidle' });

  await page.goto(base);
  await page.getByRole('searchbox', { name: 'Search the wiki' }).click();
  const dialog = page.getByRole('dialog', { name: 'Search' });
  await dialog.getByRole('searchbox').fill('paper');
  await expect(dialog.locator('.search-results a').first()).toBeVisible();
  expect(errors).toEqual([]);
});
