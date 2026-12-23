// Takes the screenshots and recordings listed in capture.json in the content
// folder and saves each beside its page. See docs/CAPTURE.md.
//
// It only visits what you list: it never starts, stops or changes the projects
// it photographs, and every capture gets an empty browser with no saved state.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { z } from 'astro/zod';
import { resolveContentDir } from '../src/lib/content-dir.ts';
import { root } from './run.mjs';

const STILL_WIDTH = 1600;
const GIF_WIDTH = 960;
const GIF_SECONDS = 12;
const GIF_BYTES = 8 * 1024 * 1024;

const text = z.string().trim().min(1);
const step = z.union([
  z.strictObject({ click: text }),
  z.strictObject({ type: z.strictObject({ selector: text, text: z.string() }) }),
  z.strictObject({ press: text }),
  z.strictObject({ wait: z.union([z.number().int().min(0).max(60_000), text]) }),
  z.strictObject({ scroll: z.union([z.number(), text]) }),
]);
const entry = z
  .strictObject({
    page: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'use a page slug'),
    name: z.string().regex(/^[\w-]+(?:\.[\w-]+)*\.(png|jpg|webp|gif)$/, 'use a file name ending in png, jpg, webp or gif'),
    url: z.url({ protocol: /^https?$/ }).optional(),
    file: text.optional(),
    viewport: z
      .strictObject({ width: z.number().int().min(100).max(3840), height: z.number().int().min(100).max(2400) })
      .default({ width: 1280, height: 800 }),
    scheme: z.enum(['light', 'dark']).default('light'),
    steps: z.array(step).default([]),
    hide: z.array(text).default([]),
    blur: z.array(text).default([]),
    record: z
      .strictObject({ seconds: z.number().positive().max(GIF_SECONDS), fps: z.number().int().min(1).max(20).default(10) })
      .optional(),
  })
  .refine((e) => (e.url === undefined) !== (e.file === undefined), 'give either url or file')
  .refine((e) => (e.record !== undefined) === e.name.endsWith('.gif'), 'record goes with a .gif name, and only with one');

function load(dir) {
  const list = path.join(dir, 'capture.json');
  if (!existsSync(list)) return undefined;
  const parsed = z.array(entry).safeParse(JSON.parse(readFileSync(list, 'utf8')));
  if (!parsed.success) throw new Error(`capture.json:\n${z.prettifyError(parsed.error)}`);
  return parsed.data;
}

function pageFolder(dir, slug) {
  return ['projects', 'items']
    .map((kind) => path.join(dir, kind, slug))
    .find((folder) => existsSync(path.join(folder, 'index.md')));
}

const source = (dir, e) => e.url ?? pathToFileURL(path.resolve(dir, e.file)).href;

/**
 * Hides and blurs from the first moment of every document, so that a recording
 * never holds an uncovered frame.
 */
function cover(css) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  const apply = () => {
    if (!document.adoptedStyleSheets.includes(sheet)) {
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    }
  };
  apply();
  // A page may replace the list with its own.
  new MutationObserver(apply).observe(document, { childList: true, subtree: true });
}

const coverCss = (e) =>
  [
    ...e.hide.map((s) => `${s} { visibility: hidden !important; }`),
    ...e.blur.map((s) => `${s} { filter: blur(12px) !important; }`),
  ].join('\n');

/** A selector that matches nothing is probably a typo that would leave something showing. */
async function checkCovered(page, e) {
  for (const selector of [...e.hide, ...e.blur]) {
    const found = await page.evaluate((s) => document.querySelectorAll(s).length, selector);
    if (found === 0) throw new Error(`nothing matches the selector ${selector}, so nothing was saved`);
  }
}

/** Nothing but one colour: a page that had not drawn yet, or never does. */
async function isBlank(image) {
  const { default: sharp } = await import('sharp');
  const { channels } = await sharp(image).stats();
  return channels.every((channel) => channel.min === channel.max);
}

const BLANK = 'the image is a single colour, so nothing was saved. If the page draws itself late, add a wait step';

/**
 * The page once it has stopped changing. Many pages draw after they have loaded,
 * from a script or from data they fetch. One that never stops moving is taken
 * after a few seconds.
 */
async function settled(page) {
  // A page with a live connection is never idle, so this is not waited for long.
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  const start = Date.now();
  let before;
  for (;;) {
    const image = await page.screenshot({ animations: 'disabled' });
    const waited = Date.now() - start;
    const blank = await isBlank(image);
    if (!blank && (before?.equals(image) || waited > 3000)) return image;
    if (blank && waited > 10_000) throw new Error(BLANK);
    before = image;
    await page.waitForTimeout(500);
  }
}

async function run(page, steps) {
  for (const s of steps) {
    if ('click' in s) await page.click(s.click);
    else if ('type' in s) await page.locator(s.type.selector).pressSequentially(s.type.text, { delay: 40 });
    else if ('press' in s) await page.keyboard.press(s.press);
    else if ('wait' in s) await (typeof s.wait === 'number' ? page.waitForTimeout(s.wait) : page.waitForSelector(s.wait));
    else if (typeof s.scroll === 'number') await page.evaluate((y) => window.scrollBy({ top: y, behavior: 'smooth' }), s.scroll);
    else await page.locator(s.scroll).scrollIntoViewIfNeeded();
  }
}

/** Screenshots while the steps run, then ffmpeg joins them with their real timing. */
async function record(page, e, out) {
  const frames = mkdtempSync(path.join(tmpdir(), 'porcupedia-capture-'));
  try {
    const { seconds, fps } = e.record;
    const shots = [];
    let failure;
    const steps = run(page, e.steps).catch((error) => {
      failure = error;
    });
    const start = Date.now();
    let at = 0;
    while (at < seconds && !failure) {
      const name = `${shots.length}.png`;
      await page.screenshot({ path: path.join(frames, name), caret: 'initial' });
      shots.push({ name, at });
      await page.waitForTimeout(Math.max(0, shots.length * (1000 / fps) - (Date.now() - start)));
      at = (Date.now() - start) / 1000;
    }
    // Steps still running when the time is up are cut off with the page.
    if (failure) throw failure;
    await checkCovered(page, e);
    void steps;

    const drawn = await Promise.all(shots.map((shot) => isBlank(path.join(frames, shot.name))));
    if (drawn.every(Boolean)) throw new Error(BLANK);

    const lines = shots.flatMap((shot, i) => [
      `file '${shot.name}'`,
      `duration ${((shots[i + 1]?.at ?? seconds) - shot.at).toFixed(3)}`,
    ]);
    // The last file is repeated so that its duration counts.
    lines.push(`file '${shots.at(-1).name}'`);
    const list = path.join(frames, 'frames.txt');
    writeFileSync(list, lines.join('\n'));

    const gif = path.join(frames, 'out.gif');
    // Smaller attempts follow only if the file is over the size limit.
    for (const [widest, rate] of [[GIF_WIDTH, fps], [720, Math.min(fps, 8)], [480, Math.min(fps, 6)]]) {
      const filter =
        `fps=${rate},scale='min(${widest},iw)':-1:flags=lanczos,` +
        'split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer';
      const made = spawnSync(
        'ffmpeg',
        ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-vf', filter, '-t', String(seconds), '-loop', '0', gif],
        { encoding: 'utf8' },
      );
      if (made.error) throw new Error('ffmpeg is needed for recordings and could not be run');
      if (made.status !== 0) throw new Error(`ffmpeg failed: ${made.stderr.trim()}`);
      if (statSync(gif).size <= GIF_BYTES) {
        writeFileSync(out, readFileSync(gif));
        return;
      }
    }
    throw new Error('the GIF is over 8 MB even at 480 pixels wide: record fewer seconds');
  } finally {
    rmSync(frames, { recursive: true, force: true });
  }
}

async function still(page, e, out) {
  await run(page, e.steps);
  await checkCovered(page, e);
  let image = await settled(page);
  const { default: sharp } = await import('sharp');
  if (e.viewport.width > STILL_WIDTH || !out.endsWith('.png')) {
    const resized = sharp(image).resize({ width: STILL_WIDTH, withoutEnlargement: true });
    const format = path.extname(out).slice(1);
    image = await resized.toFormat(format === 'jpg' ? 'jpeg' : format).toBuffer();
  }
  writeFileSync(out, image);
}

async function capture(browser, dir, e, out) {
  const context = await browser.newContext({ viewport: e.viewport, colorScheme: e.scheme });
  try {
    const css = coverCss(e);
    if (css) await context.addInitScript(cover, css);
    const page = await context.newPage();
    let response;
    try {
      response = await page.goto(source(dir, e), { timeout: 15_000 });
    } catch (error) {
      throw new Error(`no answer from ${e.url ?? e.file}: ${error.message.split('\n')[0]}`);
    }
    if (response && response.status() >= 400) throw new Error(`${e.url} answered ${response.status()}`);
    await (e.record ? record(page, e, out) : still(page, e, out));
  } finally {
    await context.close();
  }
}

async function main() {
  const { values } = parseArgs({
    options: { force: { type: 'boolean' }, 'dry-run': { type: 'boolean' }, only: { type: 'string' } },
  });
  const content = resolveContentDir(root);
  console.log(`Content: ${content.relative}${content.isSample ? ' (sample set)' : ''}`);
  const entries = load(content.dir);
  if (!entries) {
    console.log('No capture.json in the content folder. See docs/CAPTURE.md.');
    return;
  }

  let browser;
  let failed = 0;
  try {
    for (const e of entries) {
      if (values.only && e.page !== values.only) continue;
      const label = `${e.page}/${e.name}`;
      const folder = pageFolder(content.dir, e.page);
      if (!folder) {
        console.error(`failed  ${label}: there is no page called ${e.page}`);
        failed += 1;
        continue;
      }
      const out = path.join(folder, e.name);
      if (existsSync(out) && !values.force) {
        console.log(`exists  ${label} (use --force to replace it)`);
        continue;
      }
      if (values['dry-run']) {
        console.log(`would   ${label} from ${e.url ?? e.file}`);
        continue;
      }
      try {
        browser ??= await (await import('@playwright/test')).chromium.launch();
        await capture(browser, content.dir, e, out);
        console.log(`saved   ${label}`);
      } catch (error) {
        console.error(`failed  ${label}: ${error.message.split('\n')[0]}`);
        failed += 1;
      }
    }
  } finally {
    await browser?.close();
  }
  if (failed > 0) process.exitCode = 1;
}

await main();
