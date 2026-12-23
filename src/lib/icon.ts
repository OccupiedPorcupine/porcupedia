// Markup shared by Icon.astro and the Markdown links, so that both look alike.
import { logoKinds } from './logo.ts';
import { logoFrames, spritePath, type SpriteKind } from './sprite.ts';

export const escapeAttribute = (value: string): string =>
  value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/**
 * The sprite as inline SVG, scaled by a whole number. At 24 pixels it is drawn
 * at 16 with a margin, because 1.5 times would blur its edges.
 */
export function spriteBox(size: number): { viewBox: string } {
  const margin = size === 24 ? 4 : 0;
  return { viewBox: margin ? `-${margin} -${margin} ${16 + 2 * margin} ${16 + 2 * margin}` : '0 0 16 16' };
}

// Where the logo goes in each frame, on the 16 by 16 grid.
const logoBoxes = {
  technology: 'x="3" y="3" width="10" height="10"',
  service: 'x="4" y="3" width="8" height="8"',
};

/**
 * What goes inside the 16 by 16 drawing: the slug's sprite, or the frame for
 * its kind around its logo. The frame keeps its hard pixel edges; the logo is
 * smoothed, because so few pixels of it would not otherwise be readable.
 */
export function iconBody(slug: string, kind: SpriteKind, hasLogo = false): string {
  const framed = logoKinds.find((k) => k === kind);
  if (!hasLogo || !framed) return `<path d="${spritePath(slug, kind)}"/>`;
  return (
    `<path d="${logoFrames[framed]}"/>` +
    `<use href="/logos/${escapeAttribute(slug)}.svg#logo" ${logoBoxes[framed]} shape-rendering="geometricPrecision"/>`
  );
}

export function spriteSvg(slug: string, kind: SpriteKind, attributes: Record<string, string>, hasLogo = false): string {
  const extra = Object.entries(attributes)
    .map(([name, value]) => ` ${name}="${escapeAttribute(value)}"`)
    .join('');
  return `<svg class="icon" width="16" height="16" viewBox="0 0 16 16" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true" focusable="false"${extra}>${iconBody(slug, kind, hasLogo)}</svg>`;
}
