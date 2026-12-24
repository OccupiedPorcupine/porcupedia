import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { stillPage } from '../../src/lib/animation.ts';

const width = 40;
const height = 30;

/** A GIF with one frame for each number: how many of its rows are drawn on. */
const gif = (...rows: number[]) =>
  sharp(
    Buffer.concat(
      rows.map((drawn, frame) => {
        const pixels = Buffer.alloc(width * height * 3, 10);
        for (let i = 0; i < drawn * width; i++) pixels.fill((i + frame) % 2 ? 250 : 120, i * 3, i * 3 + 3);
        return pixels;
      }),
    ),
    { raw: { width, height: height * rows.length, channels: 3, pageHeight: height } },
  )
    .gif()
    .toBuffer();

test('the still is the first frame when that one has something on it', async () => {
  assert.equal(await stillPage(await gif(12, 15, 16)), 0);
});

test('a nearly blank first frame gives way to a full one', async () => {
  assert.equal(await stillPage(await gif(0, 1, 15, 15)), 2);
});
