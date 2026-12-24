// Makes a copy of a content folder that holds only what may be published. The
// public site is an ordinary build of that copy, so a page that was left out
// cannot turn up in search, on the map, in a link preview or as an image.
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'astro/zod';
import { stringify as toYaml } from 'yaml';
import { bodyRefs } from './body.ts';
import { listPages, splitFrontmatter, type SourceFile } from './content-index.ts';
import { logoFile } from './logo.ts';

export const publishFile = 'publish.json';

const schema = z.strictObject({
  /**
   * Which projects are public: only those in `include`, also those whose
   * `visibility` is `public`, or every one.
   */
  rule: z.enum(['listed', 'public-source', 'all']),
  include: z.array(z.string()).default([]),
  /** Wins over everything else. */
  exclude: z.array(z.string()).default([]),
  /** Credits name other people, so they are left out unless this is true. */
  credits: z.boolean().default(false),
  /**
   * Other names that must not be published, such as a person's or their account.
   * Links and credits containing one are dropped; text containing one stops the build.
   */
  hide: z.array(z.string().min(1)).default([]),
  /** Names of left-out pages that are also ordinary words, so may appear. */
  allowMentions: z.array(z.string()).default([]),
});

export type PublishConfig = z.infer<typeof schema>;

export interface Published {
  included: string[];
  excluded: string[];
}

interface Page extends SourceFile {
  data: Record<string, unknown>;
  body: string;
}

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

export function readPublishConfig(contentDir: string): PublishConfig {
  const file = path.join(contentDir, publishFile);
  if (!existsSync(file)) {
    throw new Error(`Nothing is public until ${publishFile} in the content folder says so. See docs/HOSTING.md.`);
  }
  return schema.parse(JSON.parse(readFileSync(file, 'utf8')));
}

/** `public.md` replaces `index.md`, and private blocks and comments are cut. */
function readPage(source: SourceFile): Page {
  const override = path.join(path.dirname(source.path), 'public.md');
  const text = readFileSync(existsSync(override) ? override : source.path, 'utf8');
  const { data, body } = splitFrontmatter(text);
  const cut = body.replace(/<!--\s*private\s*-->[\s\S]*?<!--\s*\/private\s*-->/g, '');
  if (/<!--\s*\/?private\s*-->/.test(cut)) {
    throw new Error(`${source.collection}/${source.slug}: a private block is not closed, or closed twice`);
  }
  return { ...source, data, body: cut.replace(/<!--[\s\S]*?-->/g, '') };
}

/** The projects the rule lets through, and the items those pages use. */
function choose(pages: Page[], config: PublishConfig): Set<string> {
  const bySlug = new Map(pages.map((page) => [page.slug, page]));
  for (const slug of [...config.include, ...config.exclude]) {
    if (!bySlug.has(slug)) throw new Error(`${publishFile}: there is no page "${slug}"`);
  }
  const excluded = new Set(config.exclude);
  const chosen = new Set<string>();
  const queue: Page[] = [];
  const take = (page: Page | undefined): void => {
    if (!page || chosen.has(page.slug) || excluded.has(page.slug)) return;
    chosen.add(page.slug);
    queue.push(page);
  };

  for (const page of pages) {
    const wanted =
      config.include.includes(page.slug) ||
      (page.collection === 'projects' &&
        (config.rule === 'all' || (config.rule === 'public-source' && page.data['visibility'] === 'public')));
    if (wanted || (config.rule === 'all' && page.collection === 'items')) take(page);
  }
  // Grows while it is read: an item may link to another item.
  for (const page of queue) {
    for (const slug of [...list(page.data['builtWith']).map(String), ...bodyRefs(page.body).links]) {
      const target = bySlug.get(slug);
      if (target?.collection === 'items') take(target);
    }
  }
  return chosen;
}

/** The frontmatter without anything that points at a page that is left out. */
function prune(page: Page, chosen: Set<string>, config: PublishConfig): Record<string, unknown> {
  const data = { ...page.data };
  if (data['builtWith']) data['builtWith'] = list(data['builtWith']).filter((slug) => chosen.has(String(slug)));
  if (data['related']) data['related'] = list(data['related']).filter((r) => chosen.has(String(record(r)['project'])));
  if (!config.credits) delete data['credits'];
  const hidden = (entry: unknown): boolean => {
    const text = JSON.stringify(entry).toLowerCase();
    return config.hide.some((name) => text.includes(name.toLowerCase()));
  };
  for (const key of ['links', 'credits']) {
    if (data[key]) data[key] = list(data[key]).filter((entry) => !hidden(entry));
  }
  return data;
}

function mediaOf(page: Page): string[] {
  const src = (value: unknown) => record(value)['src'];
  return [page.data['icon'], src(page.data['hero']), ...list(page.data['gallery']).map(src), ...bodyRefs(page.body).images.map((i) => i.src)]
    .filter((v): v is string => typeof v === 'string' && !/^(https?:|data:|\/)/.test(v))
    .map((v) => decodeURI(v));
}

// What may stand between the words of a name: spaces, dashes, underscores, or
// Markdown and HTML that a reader does not see. Also nothing, as in "QuietHarbour".
const gap = String.raw`(?:[\s\p{Pd}_*~\x60./+]|%20|&nbsp;|&#160;|</?\w+>)*`;

/**
 * Every place in `text` that names something that must not be published, however
 * its words are joined: `quiet-harbour-api` and `**Quiet** Harbour` name Quiet Harbour.
 */
export function mentions(text: string, names: string[]): { name: string; line: number }[] {
  return names.flatMap((name) => {
    const words = name.match(/[\p{L}\p{N}]+/gu) ?? [];
    if (words.length === 0) return [];
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${words.join(gap)}(?![\\p{L}\\p{N}])`, 'giu');
    return [...text.matchAll(pattern)].map((m) => ({ name, line: text.slice(0, m.index).split('\n').length }));
  });
}

export function publish(from: string, to: string, config = readPublishConfig(from)): Published {
  if (path.resolve(to) === path.resolve(from)) throw new Error('The copy cannot replace the content itself');
  const pages = listPages(from).map(readPage);
  const chosen = choose(pages, config);
  if (!pages.some((p) => p.collection === 'projects' && chosen.has(p.slug))) {
    throw new Error(`${publishFile} lets no project through`);
  }

  // Projects left out, items named in `exclude`, and people in dropped credits.
  const hidden = pages.filter((p) => !chosen.has(p.slug) && (p.collection === 'projects' || config.exclude.includes(p.slug)));
  const allowed = new Set(config.allowMentions.map((name) => name.toLowerCase()));
  const names = [
    ...new Set([
      ...hidden.flatMap((p) => [p.slug, String(p.data['title'] ?? p.slug)]),
      ...(config.credits ? [] : pages.flatMap((p) => list(p.data['credits']).map((c) => String(record(c)['name'] ?? '')))),
    ]),
    // Asked for by name, so `allowMentions` does not let it back.
  ].filter((name) => name.trim() && !allowed.has(name.toLowerCase())).concat(config.hide);

  const leaks: string[] = [];
  const check = (file: string, text: string): void => {
    // The line is quoted because the copy's line numbers are not the source's.
    for (const { name, line } of mentions(text, names)) {
      leaks.push(`${file}: names "${name}" in: ${text.split('\n')[line - 1]!.trim().slice(0, 120)}`);
    }
  };

  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });

  for (const page of pages) {
    if (!chosen.has(page.slug)) continue;
    const source = path.dirname(page.path);
    const shown = `${page.collection}/${page.slug}`;
    const target = path.join(to, page.collection, page.slug);
    mkdirSync(target, { recursive: true });

    const text = `---\n${toYaml(prune(page, chosen, config), { lineWidth: 0 })}---\n${page.body}`;
    check(`${shown}/index.md`, text);
    writeFileSync(path.join(target, 'index.md'), text);

    const media = mediaOf(page);
    if (existsSync(logoFile(from, page.slug)) && page.collection === 'items') media.push('logo.svg');
    for (const name of new Set(media)) {
      const file = path.resolve(source, name);
      if (!existsSync(file)) throw new Error(`${shown}: missing file "${name}"`);
      // Another page's folder may belong to a page that is left out.
      if (path.relative(realpathSync(source), realpathSync(file)).startsWith('..')) {
        throw new Error(`${shown}: "${name}" is outside the page's own folder`);
      }
      const copy = path.join(target, path.relative(source, file));
      mkdirSync(path.dirname(copy), { recursive: true });
      copyFileSync(file, copy);
      if (copy.endsWith('.svg')) check(`${shown}/${name}`, readFileSync(copy, 'utf8'));
    }
  }

  const siteFile = path.join(from, 'site.json');
  if (existsSync(siteFile)) {
    const site = record(JSON.parse(readFileSync(siteFile, 'utf8')));
    if (site['featured']) site['featured'] = list(site['featured']).filter((slug) => chosen.has(String(slug)));
    const text = `${JSON.stringify(site, null, 2)}\n`;
    check('site.json', text);
    writeFileSync(path.join(to, 'site.json'), text);
  }

  if (leaks.length > 0) {
    rmSync(to, { recursive: true, force: true });
    throw new Error(
      `The public pages still name things that are left out:\n${leaks.join('\n')}\n` +
        `Wrap the words in <!-- private --> and <!-- /private -->, write a public.md beside the page, ` +
        `or add the name to allowMentions in ${publishFile}.`,
    );
  }

  return {
    included: pages.filter((p) => chosen.has(p.slug)).map((p) => `${p.collection}/${p.slug}`),
    excluded: pages.filter((p) => !chosen.has(p.slug)).map((p) => `${p.collection}/${p.slug}`),
  };
}
