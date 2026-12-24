// What `hero`, `gallery` and body images need to know about animations.
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

export async function isAnimated(input: Buffer): Promise<boolean> {
  return ((await sharp(input).metadata()).pages ?? 1) > 1;
}

/**
 * The frame to show in place of the whole animation: the first, unless that one
 * is nearly blank beside the rest, as when a drawing starts from an empty
 * screen. Then the first of the frames with nearly the most on it.
 */
export async function stillPage(input: Buffer): Promise<number> {
  const { pages = 1 } = await sharp(input).metadata();
  const { data } = await sharp(input, { animated: true })
    .flatten()
    .resize({ width: 64 })
    .toColourspace('b-w')
    .raw()
    .toBuffer({ resolveWithObject: true });
  const size = data.length / pages;
  // How much is on a frame: how far its pixels stray from their average.
  const detail = Array.from({ length: pages }, (_, page) => {
    const frame = data.subarray(page * size, (page + 1) * size);
    const mean = frame.reduce((sum, v) => sum + v, 0) / size;
    return Math.sqrt(frame.reduce((sum, v) => sum + (v - mean) ** 2, 0) / size);
  });
  const most = Math.max(...detail);
  return detail[0]! >= most / 2 ? 0 : detail.findIndex((d) => d >= most * 0.9);
}

/**
 * That frame, for readers who ask for reduced motion, as an address. Astro's
 * image service keeps every frame, so this one is made here and written beside
 * its images.
 */
export async function stillFrame(input: Buffer, width: number): Promise<string> {
  const page = await stillPage(input);
  const still = await sharp(input, { page }).resize({ width, withoutEnlargement: true }).webp().toBuffer();
  if (import.meta.env?.DEV) return `data:image/webp;base64,${still.toString('base64')}`;
  const name = `still.${createHash('sha256').update(still).digest('hex').slice(0, 16)}.webp`;
  const folder = path.resolve(process.env['WIKI_OUT'] || 'dist', '_astro');
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, name), still);
  return `${(import.meta.env?.BASE_URL ?? '/').replace(/\/$/, '')}/_astro/${name}`;
}
