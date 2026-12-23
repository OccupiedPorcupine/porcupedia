// The link graph, with no dependency on Astro so that it can be tested and used
// by scripts. Pages use it through `wiki.ts`.
import { slugPattern, type Relation, type SiteData } from './schema.ts';

export type Collection = 'projects' | 'items';

export interface PageRef {
  collection: Collection;
  slug: string;
}

export type Ref =
  | PageRef
  | { collection: 'categories'; slug: string }
  | 'home' | 'all' | 'map' | 'search';

/** The only way to build an internal URL. */
export function href(ref: Ref): string {
  if (typeof ref === 'string') return ref === 'home' ? '/' : `/${ref}/`;
  const base = { projects: 'wiki', items: 'item', categories: 'category' }[ref.collection];
  return `/${base}/${ref.slug}/`;
}

export interface PageInput extends PageRef {
  data: {
    title: string;
    categories?: string[];
    builtWith?: string[];
    related?: { project: string; relation: Relation; note?: string | undefined }[];
  };
  /** Markdown links found in the body. */
  links: string[];
  /** Path shown in error messages. */
  file: string;
}

export interface Problem {
  file: string;
  field: string;
  message: string;
}

export function formatProblem(p: Problem): string {
  return `${p.file}: ${p.field}: ${p.message}`;
}

export interface Edge {
  from: string;
  to: string;
  type: 'relation' | 'builtWith' | 'body';
  relation?: Relation;
  note?: string;
}

export interface RelatedPage {
  slug: string;
  relation: Relation;
  /** True on the page the relation was not written on. */
  reverse: boolean;
  /** Wording for this direction, such as "Feeds" or "Fed by". */
  label: string;
  note?: string;
}

export const relationLabels: Record<Relation, [forward: string, reverse: string]> = {
  'part-of': ['Part of', 'Contains'],
  'runs-on': ['Runs on', 'Hosts'],
  feeds: ['Feeds', 'Fed by'],
  controls: ['Controls', 'Controlled by'],
  'shares-code-with': ['Shares code with', 'Shares code with'],
  'based-on': ['Based on', 'Basis for'],
  replaces: ['Replaces', 'Replaced by'],
  'related-to': ['Related to', 'Related to'],
};

export interface Category {
  slug: string;
  title: string;
  members: PageRef[];
}

export function categoryTitle(slug: string): string {
  const words = slug.replaceAll('-', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export interface Graph {
  linksFrom(slug: string): Edge[];
  linksTo(slug: string): Edge[];
  relationsOf(slug: string): RelatedPage[];
  /** Project slugs built with an item. */
  usedIn(itemSlug: string): string[];
  categories: Category[];
}

export function buildGraph(
  pages: PageInput[],
  site?: Pick<SiteData, 'featured'> & { file: string },
): { graph: Graph; problems: Problem[] } {
  const problems: Problem[] = [];
  const bySlug = new Map<string, PageInput>();
  const sorted = [...pages].sort((a, b) => a.file.localeCompare(b.file, 'en'));

  for (const page of sorted) {
    const { file, slug } = page;
    if (!slugPattern.test(slug)) {
      problems.push({ file, field: 'folder name', message: `"${slug}" is not a valid slug: use lower case letters, digits and hyphens` });
    }
    const other = bySlug.get(slug);
    if (other) {
      problems.push({ file, field: 'folder name', message: `duplicate slug "${slug}", already used by ${other.file}` });
    } else {
      bySlug.set(slug, page);
    }
  }

  const edges: Edge[] = [];
  const add = (page: PageInput, field: string, edge: Edge, want?: Collection): void => {
    const target = bySlug.get(edge.to);
    const message =
      edge.to === page.slug ? `"${edge.to}" links to itself`
      : !target ? `unknown slug "${edge.to}"`
      : want && target.collection !== want ? `"${edge.to}" is not in ${want}`
      : undefined;
    if (message) problems.push({ file: page.file, field, message });
    else edges.push(edge);
  };

  const members = new Map<string, PageRef[]>();
  for (const page of sorted) {
    const from = page.slug;
    page.data.builtWith?.forEach((to, i) => {
      add(page, `builtWith[${i}]`, { from, to, type: 'builtWith' }, 'items');
    });
    page.data.related?.forEach((entry, i) => {
      const edge: Edge = { from, to: entry.project, type: 'relation', relation: entry.relation };
      if (entry.note) edge.note = entry.note;
      add(page, `related[${i}].project`, edge, 'projects');
    });
    for (const to of new Set(page.links)) add(page, 'body', { from, to, type: 'body' });
    for (const category of new Set(page.data.categories)) {
      const list = members.get(category) ?? [];
      list.push({ collection: page.collection, slug: from });
      members.set(category, list);
    }
  }

  site?.featured.forEach((slug, i) => {
    if (bySlug.get(slug)?.collection !== 'projects') {
      problems.push({ file: site.file, field: `featured[${i}]`, message: `unknown project "${slug}"` });
    }
  });

  const title = (slug: string): string => bySlug.get(slug)?.data.title ?? slug;
  const byTitle = (a: string, b: string): number => title(a).localeCompare(title(b), 'en');

  const graph: Graph = {
    linksFrom: (slug) => edges.filter((e) => e.from === slug),
    linksTo: (slug) => edges.filter((e) => e.to === slug),
    relationsOf: (slug) =>
      edges
        .filter((e) => e.type === 'relation' && (e.from === slug || e.to === slug))
        .map((e) => {
          const reverse = e.to === slug;
          const relation = e.relation!;
          const related: RelatedPage = {
            slug: reverse ? e.from : e.to,
            relation,
            reverse,
            label: relationLabels[relation][reverse ? 1 : 0],
          };
          if (e.note) related.note = e.note;
          return related;
        })
        .sort((a, b) => a.label.localeCompare(b.label, 'en') || byTitle(a.slug, b.slug)),
    usedIn: (item) =>
      [...new Set(edges.filter((e) => e.type === 'builtWith' && e.to === item).map((e) => e.from))].sort(byTitle),
    categories: [...members]
      .map(([slug, list]) => ({
        slug,
        title: categoryTitle(slug),
        members: list.sort((a, b) => byTitle(a.slug, b.slug)),
      }))
      .sort((a, b) => a.title.localeCompare(b.title, 'en')),
  };

  return { graph, problems };
}
