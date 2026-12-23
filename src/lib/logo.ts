// The real logo of a technology or service, for the middle of its symbol: a
// `logo.svg` beside the page, or else the one Simple Icons (CC0) has under the
// page's name. Only the logos a page draws reach the built site.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import * as simpleIcons from 'simple-icons';

export interface Logo {
  viewBox: string;
  paths: { d: string; evenOdd: boolean }[];
}

/** The kinds that stand for a product, and so can have a logo. */
export const logoKinds = ['technology', 'service'] as const;

const library = new Map(Object.values(simpleIcons).map((icon) => [icon.slug, icon]));

/** A name as Simple Icons writes it: "Notepad++" is `notepadplusplus`, "Node.js" `nodedotjs`. */
export const librarySlug = (name: string): string =>
  name
    .toLowerCase()
    .replaceAll('+', 'plus')
    .replaceAll('.', 'dot')
    .replaceAll('&', 'and')
    .normalize('NFD')
    .replace(/[^a-z0-9]/g, '');

const attribute = (tag: string, name: string): string | undefined =>
  new RegExp(`\\s${name}\\s*=\\s*(["'])([\\s\\S]*?)\\1`).exec(tag)?.[2];

/**
 * Takes the outlines out of an SVG file and nothing else, so that a logo is
 * always one colour and can carry no script or outside reference. Files that
 * draw with anything but plain paths are refused rather than drawn wrongly.
 */
export function parseLogo(source: string): Logo {
  const svg = source.replace(/<!--[\s\S]*?-->/g, '');
  const viewBox = attribute(/<svg\b[^>]*>/.exec(svg)?.[0] ?? '', 'viewBox');
  if (!viewBox || !/^[-\d.eE\s,]+$/.test(viewBox)) throw new Error('needs a viewBox');
  const other = /<(circle|ellipse|rect|polygon|polyline|line|use|image|text|mask|clipPath)\b|\stransform\s*=/.exec(svg);
  if (other) throw new Error(`draw with plain paths only, found "${other[0].trim()}"`);
  const evenOddFile = /fill-rule\s*=\s*["']evenodd/.test(/<svg\b[^>]*>/.exec(svg)![0]);
  const paths = [...svg.matchAll(/<path\b[^>]*>/g)].map(([tag]) => {
    const d = attribute(tag, 'd') ?? '';
    if (!/^[MmZzLlHhVvCcSsQqTtAa\d\s,.+\-eE]+$/.test(d)) throw new Error('has a path with no usable outline');
    return { d, evenOdd: evenOddFile || attribute(tag, 'fill-rule') === 'evenodd' };
  });
  if (paths.length === 0) throw new Error('has no paths');
  return { viewBox, paths };
}

const escape = (value: string): string => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

/** The file the site serves for a logo, to be drawn with `<use href="...#logo">`. */
export function logoSvg({ viewBox, paths }: Logo): string {
  const drawn = paths
    .map(({ d, evenOdd }) => `<path d="${escape(d)}"${evenOdd ? ' fill-rule="evenodd"' : ''}/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg"><symbol id="logo" viewBox="${escape(viewBox)}" overflow="visible">${drawn}</symbol></svg>`;
}

export const logoFile = (contentDir: string, slug: string): string =>
  path.join(contentDir, 'items', slug, 'logo.svg');

export function findLogo(
  contentDir: string,
  page: { slug: string; title: string; kind: string },
): Logo | undefined {
  if (!(logoKinds as readonly string[]).includes(page.kind)) return undefined;
  const own = logoFile(contentDir, page.slug);
  if (existsSync(own)) return parseLogo(readFileSync(own, 'utf8'));
  const icon = library.get(librarySlug(page.title)) ?? library.get(librarySlug(page.slug));
  return icon && { viewBox: '0 0 24 24', paths: [{ d: icon.path, evenOdd: false }] };
}
