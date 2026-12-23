// A wiki of 80 projects, each with pictures, builds in under 30 seconds with
// nothing cached. Run by `pnpm verify`; it replaces dist/.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { node, root } from '../scripts/run.mjs';

const content = path.join(root, 'content-build-time');
const cache = path.join(root, '.cache', 'build-time');
const clean = () => [content, cache].forEach((folder) => rmSync(folder, { recursive: true, force: true }));
clean();
process.on('exit', clean);

for (const item of ['paper', 'candle']) {
  const folder = path.join(content, 'items', item);
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, 'index.md'), `---\ntitle: ${item}\nsummary: Generated.\nkind: technology\ncategories: [generated-0]\n---\n\nPlain ${item}.\n`);
}
for (let n = 0; n < 80; n++) {
  const folder = path.join(content, 'projects', `made-up-${n}`);
  mkdirSync(folder, { recursive: true });
  // A different shade each time, so that no two pictures share work.
  const shade = { r: n * 3, g: n * 3, b: n * 3 };
  await sharp({ create: { width: 1600, height: 1000, channels: 3, background: shade } })
    .png()
    .toFile(path.join(folder, 'screen.png'));
  writeFileSync(
    path.join(folder, 'index.md'),
    `---
title: Made-up project ${n}
summary: Generated to time the build.
kind: tool
status: active
visibility: local
hero: { src: ./screen.png, alt: A grey rectangle }
builtWith: [paper, candle]
related:
  - { project: made-up-${(n + 1) % 80}, relation: feeds }
categories: [generated-${n % 8}]
---

This one uses [[paper]] and sits beside [[made-up-${(n + 7) % 80}]].

## What it does

Nothing at all.
`,
  );
}

const start = Date.now();
node(['scripts/build.mjs'], { WIKI_CONTENT: './content-build-time', WIKI_CACHE_DIR: './.cache/build-time' });
const seconds = (Date.now() - start) / 1000;
console.log(`80 projects built in ${seconds.toFixed(1)} s`);
if (seconds > 30) {
  console.error('The build of 80 projects must take 30 s or less.');
  process.exit(1);
}
