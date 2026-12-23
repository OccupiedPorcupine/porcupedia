// Markup shared by Icon.astro and the Markdown links, so that both look alike.
import { spritePath, type SpriteKind } from './sprite.ts';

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

export function spriteSvg(slug: string, kind: SpriteKind, attributes: Record<string, string>): string {
  const extra = Object.entries(attributes)
    .map(([name, value]) => ` ${name}="${escapeAttribute(value)}"`)
    .join('');
  return `<svg class="icon" width="16" height="16" viewBox="0 0 16 16" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true" focusable="false"${extra}><path d="${spritePath(slug, kind)}"/></svg>`;
}
