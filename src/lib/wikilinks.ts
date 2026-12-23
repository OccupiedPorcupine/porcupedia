// Turns [[slug]] and [[slug|label]] into links that carry the page's picture.
// Code is left alone because only text nodes are visited.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineMdastPlugin } from 'satteri';
import { wikiLinkPattern } from './body.ts';
import { listPages, splitFrontmatter } from './content-index.ts';
import { href, type PageRef } from './graph.ts';
import { escapeAttribute, spriteSvg } from './icon.ts';
import { findLogo } from './logo.ts';
import { silhouettes, type SpriteKind } from './sprite.ts';

interface Target extends PageRef {
  title: string;
  summary: string;
  kind: SpriteKind;
  /** Absolute path of the page's own icon. */
  icon?: string;
}

function index(contentDir: string): Map<string, Target> {
  return new Map(
    listPages(contentDir).map(({ collection, slug, path: file }) => {
      const { data } = splitFrontmatter(readFileSync(file, 'utf8'));
      const text = (key: string) => (typeof data[key] === 'string' ? (data[key] as string) : '');
      const kind = text('kind');
      const target: Target = {
        collection,
        slug,
        title: text('title') || slug,
        summary: text('summary'),
        // A wrong kind is reported by the schema; draw something meanwhile.
        kind: kind in silhouettes ? (kind as SpriteKind) : 'concept',
      };
      if (text('icon')) target.icon = path.resolve(path.dirname(file), text('icon'));
      return [slug, target] as const;
    }),
  );
}

/**
 * The line a link is written on, counted from the top of the file, skipping
 * code. Searched for in the file, because the parser gives plugins no positions.
 */
export function lineOf(source: string, link: string): number | undefined {
  let fence = '';
  const found = source.split('\n').findIndex((line) => {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (mark?.startsWith(fence)) fence = '';
      return false;
    }
    if (mark) {
      fence = mark;
      return false;
    }
    return line.replace(/(`+)[^`]*?\1/g, '').includes(link);
  });
  return found < 0 ? undefined : found + 1;
}

/** "file:line" of a link, for error messages. */
function where(fileURL: URL | undefined, contentDir: string, link: string): string {
  if (!fileURL) return 'a page';
  const file = fileURLToPath(fileURL);
  const name = path.relative(contentDir, file).split(path.sep).join('/');
  const line = lineOf(readFileSync(file, 'utf8'), link);
  return line === undefined ? name : `${name}:${line}`;
}

export function wikilinks(contentDir: string) {
  let pages: Map<string, Target> | undefined;

  return defineMdastPlugin({
    name: 'wikilinks',
    text(node, ctx) {
      const matches = [...node.value.matchAll(wikiLinkPattern)];
      if (matches.length === 0) return;
      pages ??= index(contentDir);
      // A page added while the dev server runs is not in the index yet.
      if (matches.some((m) => !pages!.has(m[1]!.trim()))) pages = index(contentDir);

      type Part =
        | { type: 'text'; value: string }
        | { type: 'html'; value: string }
        | { type: 'image'; url: string; alt: string; data: { hProperties: Record<string, string | number> } };
      const parts: Part[] = [];
      let last = 0;
      for (const match of matches) {
        const slug = match[1]!.trim();
        const page = pages.get(slug);
        if (!page) {
          throw new Error(`${where(ctx.fileURL, contentDir, match[0])}: unknown slug "${slug}" in ${match[0]}`);
        }
        if (match.index > last) parts.push({ type: 'text', value: node.value.slice(last, match.index) });

        const card = { 'data-title': page.title, 'data-summary': page.summary };
        parts.push({ type: 'html', value: `<a class="wikilink" href="${escapeAttribute(href(page))}">` });
        if (page.icon && ctx.fileURL) {
          // An image node, so that Astro optimises the icon like any other image.
          const url = path.relative(path.dirname(fileURLToPath(ctx.fileURL)), page.icon).split(path.sep).join('/');
          parts.push({
            type: 'image',
            url: encodeURI(url.startsWith('.') ? url : `./${url}`),
            alt: '',
            data: {
              hProperties: {
                class: 'icon', width: 32, height: 32, ...card,
                // Lets the article draw an animated icon still.
                ...(/\.(gif|webp)$/i.test(page.icon) ? { 'data-source': page.icon } : {}),
              },
            },
          });
        } else {
          parts.push({ type: 'html', value: spriteSvg(page.slug, page.kind, card, findLogo(contentDir, page) !== undefined) });
        }
        parts.push({ type: 'text', value: match[2]?.trim() || page.title }, { type: 'html', value: '</a>' });
        last = match.index + match[0].length;
      }
      if (last < node.value.length) parts.push({ type: 'text', value: node.value.slice(last) });
      ctx.replaceNode(node, parts);
    },
  });
}
