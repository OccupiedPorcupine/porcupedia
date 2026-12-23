// A 16 by 16 one-bit picture for a page with no icon of its own: a hand-drawn
// silhouette for its kind, with detail taken from a hash of its slug. Pure, and
// the same everywhere for the same slug.
import type { itemKinds, projectKinds } from './schema.ts';

export type SpriteKind = (typeof projectKinds)[number] | (typeof itemKinds)[number];

// The left half of each sprite; the right half is its mirror image.
// "#" is always filled, "." is always empty, "?" is decided by the slug.
export const silhouettes: Record<SpriteKind, string> = {
  app: '........ .####### .####### .#...... .#.????? .#.????? .#.????? .#.????? .#.????? .#.????? .#...... .####### ......## ......## ...##### ........',
  tool: '........ .....### .....#.. .....#.. .####### .#...... .#.????? .#.????? .#.????? ######## .#.????? .#.????? .#.????? .#...... .####### ........',
  game: '........ ........ ...##### ..##.... .##.???? .#..???? .#.????? #..????? #..????? #..????? #......# #...#### #..##... .###.... ........ ........',
  bot: '.......# .......# ......## ..###### ..#.???? ..#.##.. ..#.##.. ###..... #.#.???? #.#.???? ###.???? ..#.???? ..#.???? ..#..... ..###### ...##...',
  library: '........ .######. .#....## .#.????# .#.????# .#.????# .#.????# .#.????# .#.????# .#.????# .#.????# .#.????# .#....## .####### .......# ........',
  site: '........ .....### ...##... ..#..??? .#..???? .#.????? #..????? ######## #..????? .#.????? .#..???? ..#..??? ...##... .....### ........ ........',
  infrastructure: '.####### .#.????? .#.????? .####### ........ .####### .#.????? .#.????? .####### ........ .####### .#.????? .#.????? .####### ..##.... ........',
  research: '....#### .....#.. .....#.. .....#.. .....#.. ....#... ....#... ...#.??? ...#.??? ..#.???? ..#.???? .#.????? .#.????? #..????? #....... ########',
  coursework: '.......# .....### ...##.?? .##.???? #..????? .##.???? ...##.?? .....### ..#..... ..#.???? ..#.???? ..#.???? ..##.??? ....#### ........ ........',
  hackathon: '........ ..###### ###.???? #.#.???? #.#.???? ###.???? ..#.???? ...#.??? ....#.?? .....### ......#. ......#. ....#### ...#.??? ...##### ........',
  experiment: '.......# .....##. ....#.?? ...#.??? ...#.??? ...#.??? ...#.??? ...#.??? ...#.??? ..##.??? .#.#.??? #..#.??? #..#.... ####.### .....#.# ......#.',
  technology: '....#.#. ....#.#. ....#.#. ..###### .##..... ..#.???? .##.???? ..#.???? .##.???? ..#.???? .##.???? ..#..... ..###### ....#.#. ....#.#. ....#.#.',
  service: '........ ........ .....### ....#.?? ..##.??? .#..???? #..????? #..????? #..????? #..????? #....... .####### ........ ....#.#. ...#.#.. ........',
  device: '..###### ..#..... ..#.???? ..#.???? ..#.???? ..#.???? ..#.???? ..#.???? ..#.???? ..#.???? ..#.???? ..#..... ..#...## ..#..... ..###### ........',
  concept: '........ ........ ...##### ..#.???? .#.????? ######## .#.????? ..#.???? ..#.???? ...#.??? ....#.?? .....#.? ......#. .......# ........ ........',
};

/** FNV-1a. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    value = Math.imul(value ^ text.charCodeAt(i), 0x01000193);
  }
  return value >>> 0;
}

/** mulberry32: a repeatable stream of numbers in [0, 1). */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The pixels as 16 rows of 16. */
export function spriteRows(slug: string, kind: SpriteKind): boolean[][] {
  const rows = silhouettes[kind].split(' ');
  const free = rows.join('').split('?').length - 1;
  for (let salt = 0; ; salt++) {
    const next = random(hash(salt ? `${slug}\n${salt}` : slug));
    let filled = 0;
    const half = rows.map((row) =>
      [...row].map((cell) => {
        if (cell !== '?') return cell === '#';
        const on = next() < 0.5;
        if (on) filled++;
        return on;
      }),
    );
    // Detail that is nearly blank or nearly solid does not tell pages apart.
    if (filled >= free * 0.25 && filled <= free * 0.75) {
      return half.map((row) => [...row, ...row.toReversed()]);
    }
  }
}

/** The sprite as one SVG path on a 16 by 16 grid. */
export function spritePath(slug: string, kind: SpriteKind): string {
  // Horizontal runs, then identical runs on adjoining rows joined into one.
  const open = new Map<string, { x: number; y: number; width: number; height: number }>();
  const boxes: { x: number; y: number; width: number; height: number }[] = [];
  spriteRows(slug, kind).forEach((row, y) => {
    for (let x = 0; x < 16; x++) {
      if (!row[x]) continue;
      const start = x;
      while (row[x + 1]) x++;
      const key = `${start},${x - start + 1}`;
      const above = open.get(key);
      if (above && above.y + above.height === y) {
        above.height++;
      } else {
        const box = { x: start, y, width: x - start + 1, height: 1 };
        boxes.push(box);
        open.set(key, box);
      }
    }
  });
  return boxes.map((b) => `M${b.x} ${b.y}h${b.width}v${b.height}h-${b.width}z`).join('');
}
