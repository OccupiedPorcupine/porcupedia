import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const script = fileURLToPath(new URL('../../scripts/capture.mjs', import.meta.url));
const noFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0 ? false : 'ffmpeg is not installed';

const made: string[] = [];
after(() => made.forEach((folder) => rmSync(folder, { recursive: true, force: true })));

/** A throwaway content folder with one page, a local HTML file and a capture list. */
function content(entries: object[]) {
  const dir = mkdtempSync(path.join(tmpdir(), '[01] capture test '));
  made.push(dir);
  const page = path.join(dir, 'projects', 'paper-kite');
  mkdirSync(page, { recursive: true });
  writeFileSync(path.join(page, 'index.md'), '---\ntitle: Paper Kite\n---\n');
  writeFileSync(
    path.join(dir, 'kite.html'),
    `<!doctype html><style>
      body { margin: 0; background: #fff } #secret { width: 100px; height: 100px; background: #000 }
      #kite { width: 80px; height: 80px; background: #555; animation: fly 1s linear infinite alternate }
      @keyframes fly { to { margin-left: 400px } }
    </style><div id="secret"></div><div id="kite"></div>`,
  );
  writeFileSync(path.join(dir, 'capture.json'), JSON.stringify(entries));
  return { dir, out: (name: string) => path.join(page, name) };
}

function capture(dir: string, ...args: string[]) {
  return spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    env: { ...process.env, WIKI_CONTENT: dir },
  });
}

const entry = { page: 'paper-kite', file: 'kite.html', viewport: { width: 800, height: 400 } };

test('a still is saved beside its page, with the chosen elements hidden', async () => {
  const { dir, out } = content([{ ...entry, name: 'still.png', hide: ['#secret'] }]);
  const result = capture(dir);
  assert.equal(result.status, 0, result.stderr);
  const image = await sharp(out('still.png')).raw().toBuffer({ resolveWithObject: true });
  assert.equal(image.info.width, 800);
  assert.equal(image.data[0], 255, 'the hidden black square is visible');
});

test('a wide still is brought down to 1600 pixels', async () => {
  const { dir, out } = content([{ ...entry, name: 'wide.jpg', viewport: { width: 2000, height: 600 } }]);
  assert.equal(capture(dir).status, 0);
  assert.equal((await sharp(out('wide.jpg')).metadata()).width, 1600);
});

test('a recording is an animated GIF within the limits', { skip: noFfmpeg }, async () => {
  const { dir, out } = content([
    { ...entry, name: 'fly.gif', viewport: { width: 1200, height: 400 }, record: { seconds: 2 }, steps: [{ wait: 200 }] },
  ]);
  const result = capture(dir);
  assert.equal(result.status, 0, result.stderr);
  const gif = await sharp(out('fly.gif')).metadata();
  assert.equal(gif.width, 960);
  assert.ok((gif.pages ?? 1) > 3, 'the GIF does not move');
  const seconds = (gif.delay ?? []).reduce((sum, ms) => sum + ms, 0) / 1000;
  assert.ok(seconds > 1 && seconds <= 12, `lasts ${seconds} s`);
  assert.ok(statSync(out('fly.gif')).size <= 8 * 1024 * 1024);
});

test('a dry run lists the work and writes nothing', () => {
  const { dir, out } = content([{ ...entry, name: 'still.png' }]);
  const result = capture(dir, '--dry-run');
  assert.match(result.stdout, /would\s+paper-kite\/still\.png/);
  assert.equal(existsSync(out('still.png')), false);
});

test('an existing file is kept unless --force is given', () => {
  const { dir, out } = content([{ ...entry, name: 'still.png' }]);
  writeFileSync(out('still.png'), 'old');
  assert.match(capture(dir).stdout, /exists/);
  assert.equal(statSync(out('still.png')).size, 3);
  assert.equal(capture(dir, '--force').status, 0);
  assert.ok(statSync(out('still.png')).size > 3);
});

test('an address that does not answer is reported, and the rest is still taken', async () => {
  // A port that was just free, so nothing is listening on it.
  const port = await new Promise<number>((resolve) => {
    const server = createServer().listen(0, () => {
      const { port } = server.address() as { port: number };
      server.close(() => resolve(port));
    });
  });
  const { dir, out } = content([
    { page: 'paper-kite', name: 'gone.png', url: `http://localhost:${port}/` },
    { ...entry, name: 'still.png' },
  ]);
  const result = capture(dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /gone\.png: no answer/);
  assert.equal(existsSync(out('gone.png')), false);
  assert.equal(existsSync(out('still.png')), true);
});

test('a selector that matches nothing saves nothing', () => {
  const { dir, out } = content([{ ...entry, name: 'still.png', blur: ['#secrte'] }]);
  const result = capture(dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /nothing matches/);
  assert.equal(existsSync(out('still.png')), false);
});

test('a bad list is refused before anything is taken', () => {
  const { dir } = content([{ ...entry, name: '../outside.png' }]);
  const result = capture(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /capture\.json/);
});

/** A made-up dashboard: nothing is on it until well after it has loaded. */
function dashboard(dir: string, script: string) {
  writeFileSync(
    path.join(dir, 'late.html'),
    `<!doctype html><body style="margin:0;background:#fff"><canvas width="800" height="400"></canvas><script>
      const draw = () => { const c = document.querySelector('canvas').getContext('2d'); c.fillStyle = '#000'; c.fillRect(100, 100, 200, 100); };
      ${script}
    </script>`,
  );
}

const darkest = async (file: string) => (await sharp(file).stats()).channels[0]!.min;

test('a page that draws itself after loading is waited for', async () => {
  const { dir, out } = content([{ ...entry, file: 'late.html', name: 'late.png' }]);
  dashboard(dir, 'setTimeout(draw, 1500);');
  const result = capture(dir);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(await darkest(out('late.png')), 0);
});

test('an image of one colour is reported as failed and not saved', () => {
  const { dir, out } = content([{ ...entry, file: 'late.html', name: 'empty.png' }]);
  dashboard(dir, '');
  const result = capture(dir);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /empty\.png: .*single colour/);
  assert.equal(existsSync(out('empty.png')), false);
});
