// Reads a content folder straight from disk, for the check script, the
// Markdown plugin and the tests. Astro pages use `wiki.ts` instead.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { z } from 'astro/zod';
import { parse as parseYaml } from 'yaml';
import { bodyRefs } from './body.ts';
import type { Collection, PageInput, Problem } from './graph.ts';
import { logoFile, parseLogo } from './logo.ts';
import { itemSchema, projectSchema, siteSchema, type SiteData } from './schema.ts';

export interface ContentIndex {
  pages: PageInput[];
  site: SiteData & { file: string };
  problems: Problem[];
}

export interface SourceFile {
  collection: Collection;
  slug: string;
  path: string;
}

export function listPages(dir: string): SourceFile[] {
  return (['projects', 'items'] as const).flatMap((collection) => {
    const base = path.join(dir, collection);
    if (!existsSync(base)) return [];
    return readdirSync(base)
      .filter((slug) => !slug.startsWith('_') && existsSync(path.join(base, slug, 'index.md')))
      .sort()
      .map((slug) => ({ collection, slug, path: path.join(base, slug, 'index.md') }));
  });
}

export function splitFrontmatter(source: string): { data: Record<string, unknown>; body: string } {
  const match = /^﻿?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(source);
  if (!match) return { data: {}, body: source };
  const data: unknown = parseYaml(match[1] ?? '');
  return {
    data: typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {},
    body: source.slice(match[0].length),
  };
}

const fieldName = (parts: PropertyKey[]): string =>
  parts.reduce<string>(
    (name, part) => (typeof part === 'number' ? `${name}[${part}]` : name ? `${name}.${String(part)}` : String(part)),
    '',
  ) || 'frontmatter';

const issues = (file: string, error: z.ZodError): Problem[] =>
  error.issues.map((issue) => ({ file, field: fieldName(issue.path), message: issue.message }));

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

/** Keeps enough of an invalid page for the graph, so one mistake is reported once. */
function salvage(slug: string, data: Record<string, unknown>): PageInput['data'] {
  return {
    title: typeof data['title'] === 'string' ? data['title'] : slug,
    builtWith: strings(data['builtWith']),
    categories: strings(data['categories']),
  };
}

export function readContent(dir: string): ContentIndex {
  const problems: Problem[] = [];
  const shown = (file: string): string => path.relative(dir, file).split(path.sep).join('/');

  const pages = listPages(dir).map(({ collection, slug, path: source }): PageInput => {
    const file = shown(source);
    const checkImage = (from: string, src: string, field: string): void => {
      if (/^(https?:|data:|\/)/.test(src)) {
        problems.push({ file, field, message: `"${src}" must be a file beside the page` });
      } else if (!existsSync(path.resolve(path.dirname(from), decodeURI(src)))) {
        problems.push({ file, field, message: `missing file "${src}"` });
      }
    };

    let data: Record<string, unknown> = {};
    let body = '';
    try {
      ({ data, body } = splitFrontmatter(readFileSync(source, 'utf8')));
    } catch (error) {
      problems.push({ file, field: 'frontmatter', message: (error as Error).message.split('\n')[0]! });
    }

    const image = () => z.string().min(1);
    const schema = collection === 'projects' ? projectSchema(image) : itemSchema(image);
    const parsed = schema.safeParse(data);
    if (parsed.success) {
      const d = parsed.data as z.infer<ReturnType<typeof projectSchema<z.ZodString>>>;
      if (d.icon) checkImage(source, d.icon, 'icon');
      if (d.hero) checkImage(source, d.hero.src, 'hero.src');
      d.gallery?.forEach((g, i) => checkImage(source, g.src, `gallery[${i}].src`));
    } else {
      problems.push(...issues(file, parsed.error));
    }

    if (collection === 'items' && existsSync(logoFile(dir, slug))) {
      try {
        parseLogo(readFileSync(logoFile(dir, slug), 'utf8'));
      } catch (error) {
        problems.push({ file: shown(logoFile(dir, slug)), field: 'svg', message: (error as Error).message });
      }
    }

    const refs = bodyRefs(body);
    for (const img of refs.images) {
      checkImage(source, img.src, 'body');
      if (!img.alt.trim()) problems.push({ file, field: 'body', message: `image "${img.src}" has no alt text` });
    }

    return {
      collection,
      slug,
      file,
      links: refs.links,
      data: parsed.success ? parsed.data : salvage(slug, data),
    };
  });

  const siteFile = path.join(dir, 'site.json');
  let site: SiteData = siteSchema.parse({});
  if (existsSync(siteFile)) {
    try {
      const parsed = siteSchema.safeParse(JSON.parse(readFileSync(siteFile, 'utf8')));
      if (parsed.success) site = parsed.data;
      else problems.push(...issues('site.json', parsed.error));
    } catch (error) {
      problems.push({ file: 'site.json', field: 'json', message: (error as Error).message });
    }
  }

  return { pages, site: { ...site, file: 'site.json' }, problems };
}
