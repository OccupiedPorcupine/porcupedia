// Reads links and images out of a Markdown body with the same parser the build
// uses, so that anything inside code is ignored by both.
import { markdownToMdast } from 'satteri';

export const wikiLinkPattern = /\[\[([^[\]|]+)(?:\|([^[\]]+))?\]\]/g;

export interface BodyRefs {
  links: string[];
  images: { src: string; alt: string }[];
}

interface Node {
  type: string;
  value?: string;
  url?: string;
  alt?: string | null;
  children?: Node[];
}

export function bodyRefs(markdown: string): BodyRefs {
  const refs: BodyRefs = { links: [], images: [] };
  const visit = (node: Node): void => {
    if (node.type === 'text') {
      for (const match of (node.value ?? '').matchAll(wikiLinkPattern)) {
        refs.links.push((match[1] ?? '').trim());
      }
    }
    if (node.type === 'image') refs.images.push({ src: node.url ?? '', alt: node.alt ?? '' });
    node.children?.forEach(visit);
  };
  visit(markdownToMdast(markdown) as unknown as Node);
  return refs;
}
