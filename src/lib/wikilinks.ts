// Turns [[slug]] and [[slug|label]] into links. A stub: the sprite beside the
// link and the hover preview come with the sprites issue.
import { readFileSync } from 'node:fs';
import { defineMdastPlugin } from 'satteri';
import { wikiLinkPattern } from './body.ts';
import { listPages, splitFrontmatter } from './content-index.ts';
import { href, type PageRef } from './graph.ts';

const escapeAttribute = (value: string): string =>
  value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

export function wikilinks(contentDir: string) {
  let index: Map<string, PageRef & { title: string }> | undefined;
  const load = () =>
    new Map(
      listPages(contentDir).map(({ collection, slug, path }) => {
        const { title } = splitFrontmatter(readFileSync(path, 'utf8')).data;
        return [slug, { collection, slug, title: typeof title === 'string' ? title : slug }] as const;
      }),
    );

  return defineMdastPlugin({
    name: 'wikilinks',
    text(node, ctx) {
      const matches = [...node.value.matchAll(wikiLinkPattern)];
      if (matches.length === 0) return;
      index ??= load();
      // A page added while the dev server runs is not in the index yet.
      if (matches.some((m) => !index!.has(m[1]!.trim()))) index = load();

      const parts: ({ type: 'text'; value: string } | { type: 'html'; value: string })[] = [];
      let last = 0;
      for (const match of matches) {
        const slug = match[1]!.trim();
        const page = index.get(slug);
        // Left as typed: getWiki() fails the build and names the file.
        if (!page) continue;
        if (match.index > last) parts.push({ type: 'text', value: node.value.slice(last, match.index) });
        parts.push(
          { type: 'html', value: `<a class="wikilink" href="${escapeAttribute(href(page))}">` },
          { type: 'text', value: match[2]?.trim() || page.title },
          { type: 'html', value: '</a>' },
        );
        last = match.index + match[0].length;
      }
      if (last === 0) return;
      if (last < node.value.length) parts.push({ type: 'text', value: node.value.slice(last) });
      ctx.replaceNode(node, parts);
    },
  });
}
