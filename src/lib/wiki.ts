// Everything a page needs to know about the content, loaded once.
import { getCollection, type CollectionEntry } from 'astro:content';
import { readContent } from './content-index.ts';
import { resolveContentDir } from './content-dir.ts';
import { buildGraph, formatProblem, type Graph } from './graph.ts';
import type { SiteData } from './schema.ts';

export { categoryTitle, href, relationLabels } from './graph.ts';
export type { Category, Collection, Edge, PageRef, Ref, RelatedPage } from './graph.ts';

interface PageBase {
  slug: string;
}
export type Project = PageBase & {
  collection: 'projects';
  data: CollectionEntry<'projects'>['data'];
  entry: CollectionEntry<'projects'>;
};
export type Item = PageBase & {
  collection: 'items';
  data: CollectionEntry<'items'>['data'];
  entry: CollectionEntry<'items'>;
};
export type Page = Project | Item;

export interface Wiki extends Graph {
  site: SiteData;
  /** Sorted by title, as are items and pages. */
  projects: Project[];
  items: Item[];
  pages: Page[];
  /** Throws for an unknown slug. */
  page(slug: string): Page;
}

async function load(): Promise<Wiki> {
  const root = process.cwd();
  const content = readContent(resolveContentDir(root).dir);

  const byTitle = (a: Page, b: Page) => a.data.title.localeCompare(b.data.title, 'en');
  const projects = (await getCollection('projects'))
    .map((entry): Project => ({ collection: 'projects', slug: entry.id, data: entry.data, entry }))
    .sort(byTitle);
  const items = (await getCollection('items'))
    .map((entry): Item => ({ collection: 'items', slug: entry.id, data: entry.data, entry }))
    .sort(byTitle);

  const { graph, problems } = buildGraph(content.pages, content.site);
  const all = [...content.problems, ...problems];
  if (all.length > 0) {
    throw new Error(`Content problems:\n${all.map(formatProblem).join('\n')}`);
  }

  const pages = [...projects, ...items].sort(byTitle);
  const bySlug = new Map(pages.map((page) => [page.slug, page]));
  return {
    ...graph,
    site: content.site,
    projects,
    items,
    pages,
    page(slug) {
      const found = bySlug.get(slug);
      if (!found) throw new Error(`Unknown page "${slug}"`);
      return found;
    },
  };
}

let cached: Promise<Wiki> | undefined;

export function getWiki(): Promise<Wiki> {
  // The dev server reloads content between requests, so only a build may cache.
  if (import.meta.env.DEV) return load();
  return (cached ??= load());
}
