// What `hero`, `gallery` and body images need to know about animations.
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

export async function isAnimated(input: Buffer): Promise<boolean> {
  return ((await sharp(input).metadata()).pages ?? 1) > 1;
}

/**
 * The first frame, for readers who ask for reduced motion, as an address. Astro's
 * image service keeps every frame, so this one is made here and written beside
 * its images.
 */
export async function firstFrame(input: Buffer, width: number): Promise<string> {
  const still = await sharp(input).resize({ width, withoutEnlargement: true }).webp().toBuffer();
  if (import.meta.env?.DEV) return `data:image/webp;base64,${still.toString('base64')}`;
  const name = `still.${createHash('sha256').update(still).digest('hex').slice(0, 16)}.webp`;
  const folder = path.resolve(process.env['WIKI_OUT'] || 'dist', '_astro');
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, name), still);
  return `${(import.meta.env?.BASE_URL ?? '/').replace(/\/$/, '')}/_astro/${name}`;
}
