// A GIF written in a page's body gets what `hero` and `gallery` give one: a
// mark, a link to the whole file, and a still frame under reduced motion. The
// Markdown plugin notes where each such file is; the article then finishes the
// HTML, once Astro has made the images.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineMdastPlugin } from 'satteri';
import { stillFrame, isAnimated } from './animation.ts';

export const bodyImages = defineMdastPlugin({
  name: 'body-images',
  image(node, ctx) {
    const { url } = node;
    if (!ctx.fileURL || !/\.(gif|webp)$/i.test(url) || /^([a-z]+:|\/)/i.test(url)) return;
    // Icons in wiki links are images too; the wikilinks plugin marks its own.
    const properties = (node.data as { hProperties?: Record<string, unknown> } | undefined)?.hProperties;
    if (properties) return;
    const source = path.resolve(path.dirname(fileURLToPath(ctx.fileURL)), decodeURI(url));
    ctx.replaceNode(node, {
      type: 'image',
      url,
      alt: node.alt ?? '',
      ...(node.title ? { title: node.title } : {}),
      data: { hProperties: { 'data-source': source } },
    });
  },
});

// Either a link around anything, to know whether an image is already inside one,
// or a marked image.
const linkOrImage = /<a\b[^>]*>[\s\S]*?<\/a>|<img\b[^>]*\sdata-source="[^"]*"[^>]*>/g;
const marked = /<img\b[^>]*\sdata-source="([^"]*)"[^>]*>/g;

const unescape = (text: string) =>
  text.replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&#x27;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&#38;', '&').replaceAll('&#x26;', '&').replaceAll('&amp;', '&');

async function finish(tag: string, source: string, linked: boolean): Promise<string> {
  const img = tag.replace(/\sdata-source="[^"]*"/, '');
  const input = await readFile(unescape(source));
  if (!(await isAnimated(input))) return img;
  // An icon beside a link is only ever drawn still.
  if (/\sclass="icon"/.test(img)) {
    return img.replace(/\ssrcset="[^"]*"/, '').replace(/\ssrc="[^"]*"/, ` src="${await stillFrame(input, 64)}"`);
  }
  const src = /\ssrc="([^"]*)"/.exec(img)![1]!;
  const width = Number(/\swidth="(\d+)"/.exec(img)![1]);
  const inside =
    `<picture><source media="(prefers-reduced-motion: reduce)" srcset="${await stillFrame(input, width)}">${img}</picture>` +
    '<span class="media-mark" aria-hidden="true">GIF</span>';
  // A link cannot hold a link: an image already in one only gets the still.
  return linked ? `<span class="media-link">${inside}</span>` : `<a class="media-link" href="${src}">${inside}</a>`;
}

export async function finishAnimations(html: string): Promise<string> {
  const parts = await Promise.all(
    [...html.matchAll(linkOrImage)].map(async (match) => {
      const [whole] = match;
      const linked = whole.startsWith('<a');
      let done = whole;
      for (const [tag, source] of whole.matchAll(marked)) {
        const finished = await finish(tag, source!, linked);
        // A function, because `$` in a replacement string has a meaning of its own.
        done = done.replace(tag, () => finished);
      }
      return { from: match.index, to: match.index + whole.length, done };
    }),
  );
  let out = '';
  let last = 0;
  for (const { from, to, done } of parts) {
    out += html.slice(last, from) + done;
    last = to;
  }
  return out + html.slice(last);
}
