import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readContent } from '../../src/lib/content-index.ts';
import { itemKinds, projectKinds } from '../../src/lib/schema.ts';
import { silhouettes, spritePath, spriteRows, type SpriteKind } from '../../src/lib/sprite.ts';

const kinds: SpriteKind[] = [...projectKinds, ...itemKinds];
// A repeatable list of "random" slugs.
const slugs = Array.from({ length: 500 }, (_, i) => `page-${(i * 2654435761 % 2 ** 32).toString(36)}`);

test('every kind has a 16 by 8 half with room for detail', () => {
  assert.deepEqual(Object.keys(silhouettes).sort(), [...kinds].sort());
  for (const kind of kinds) {
    const rows = silhouettes[kind].split(' ');
    assert.equal(rows.length, 16, kind);
    for (const row of rows) assert.match(row, /^[#.?]{8}$/, kind);
    assert.ok(silhouettes[kind].split('?').length - 1 >= 22, kind);
  }
  assert.equal(new Set(Object.values(silhouettes)).size, kinds.length);
});

test('the same slug always gives the same sprite', () => {
  assert.equal(spritePath('paper-lantern', 'app'), spritePath('paper-lantern', 'app'));
  assert.notEqual(spritePath('paper-lantern', 'app'), spritePath('paper-lanterns', 'app'));
});

for (const kind of kinds) {
  test(`${kind}: 500 slugs give at least 495 sprites, mirrored, never blank or solid`, () => {
    assert.ok(new Set(slugs.map((s) => spritePath(s, kind))).size >= 495);
    for (const slug of slugs) {
      const rows = spriteRows(slug, kind);
      for (const row of rows) assert.deepEqual(row, row.toReversed());
      const filled = rows.flat().filter(Boolean).length;
      assert.ok(filled > 32 && filled < 224, `${slug}: ${filled}`);
    }
  });
}

test('the path covers exactly the filled pixels', () => {
  for (const kind of kinds) {
    const drawn = Array.from({ length: 16 }, () => Array<boolean>(16).fill(false));
    for (const [, x, y, w, h] of spritePath('check', kind).matchAll(/M(\d+) (\d+)h(\d+)v(\d+)h-\d+z/g)) {
      for (let dy = 0; dy < Number(h); dy++) {
        for (let dx = 0; dx < Number(w); dx++) {
          assert.equal(drawn[Number(y) + dy]![Number(x) + dx], false, 'boxes overlap');
          drawn[Number(y) + dy]![Number(x) + dx] = true;
        }
      }
    }
    assert.deepEqual(drawn, spriteRows('check', kind), kind);
  }
});

/** The sample pages, plus one of every kind the sample set lacks. */
function contactSheet(): string {
  const { pages } = readContent(fileURLToPath(new URL('../../sample-content', import.meta.url)));
  const entries = pages.map((p) => ({ slug: p.slug, kind: (p.data as unknown as { kind: SpriteKind }).kind }));
  for (const kind of kinds) {
    if (!entries.some((e) => e.kind === kind)) entries.push({ slug: `any-${kind}`, kind });
  }
  entries.sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || a.slug.localeCompare(b.slug, 'en'));
  const cells = entries.map(({ slug, kind }, i) => {
    const x = (i % 4) * 190 + 10;
    const y = Math.floor(i / 4) * 104 + 10;
    return `<g transform="translate(${x} ${y})"><path transform="translate(58) scale(4)" shape-rendering="crispEdges" d="${spritePath(slug, kind)}"/><text x="90" y="80">${slug}</text><text x="90" y="94" fill="#555">${kind}</text></g>`;
  });
  const height = Math.ceil(entries.length / 4) * 104 + 20;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="770" height="${height}" font-family="sans-serif" font-size="11" text-anchor="middle" fill="#111"><rect width="100%" height="100%" fill="#fff"/>\n${cells.join('\n')}\n</svg>\n`;
}

// Run with UPDATE_SPRITE_SHEET=1 after changing a silhouette on purpose.
test('the contact sheet of sample sprites is up to date', () => {
  const file = fileURLToPath(new URL('./sprite-contact-sheet.svg', import.meta.url));
  if (process.env['UPDATE_SPRITE_SHEET']) writeFileSync(file, contactSheet());
  assert.equal(readFileSync(file, 'utf8'), contactSheet());
});
