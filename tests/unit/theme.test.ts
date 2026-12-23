import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const folder = 'src/styles/themes';
const sheets = readdirSync(folder)
  .filter((name) => name.endsWith('.css'))
  .map((name) => ({ name, css: readFileSync(`${folder}/${name}`, 'utf8') }));
const picker = { name: 'ThemePicker.astro', css: readFileSync('src/components/ThemePicker.astro', 'utf8') };

const grey = (hex: string) => {
  const full = hex.length <= 4 ? [...hex].map((c) => c + c).join('') : hex;
  return full.slice(0, 2) === full.slice(2, 4) && full.slice(2, 4) === full.slice(4, 6);
};

test('every colour written in a theme is a neutral grey, also inside SVG', () => {
  for (const { name, css } of [...sheets, picker]) {
    for (const [, hex] of css.matchAll(/(?:#|%23)([0-9a-f]{3,8})\b/gi)) assert.ok(grey(hex!), `${name}: #${hex}`);
    for (const [all, r, g, b] of css.matchAll(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/g)) {
      assert.ok(r === g && g === b, `${name}: ${all}`);
    }
  }
});

test('no theme uses an image over 2 KB or one from another file', () => {
  for (const { name, css } of sheets) {
    for (const [, url] of css.matchAll(/url\("([^"]*)"\)/g)) {
      assert.ok(url!.startsWith('data:image/svg+xml,'), `${name}: ${url}`);
      assert.ok(url!.length <= 2048, `${name}: ${url!.length} characters`);
    }
  }
});
