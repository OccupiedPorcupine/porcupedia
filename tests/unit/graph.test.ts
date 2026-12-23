import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildGraph, formatProblem, href, type PageInput } from '../../src/lib/graph.ts';

const project = (slug: string, data: Partial<PageInput['data']> = {}, links: string[] = []): PageInput => ({
  collection: 'projects',
  slug,
  file: `projects/${slug}/index.md`,
  links,
  data: { title: slug, categories: ['things'], ...data },
});
const item = (slug: string, links: string[] = []): PageInput => ({
  collection: 'items',
  slug,
  file: `items/${slug}/index.md`,
  links,
  data: { title: slug },
});

const problemsOf = (pages: PageInput[], featured: string[] = []): string[] =>
  buildGraph(pages, { featured, file: 'site.json' }).problems.map(formatProblem);

test('builds a URL for every kind of page', () => {
  assert.equal(href({ collection: 'projects', slug: 'a' }), '/wiki/a/');
  assert.equal(href({ collection: 'items', slug: 'b' }), '/item/b/');
  assert.equal(href({ collection: 'categories', slug: 'c' }), '/category/c/');
  assert.equal(href('home'), '/');
  assert.equal(href('search'), '/search/');
});

test('records builtWith, relations and body links in both directions', () => {
  const { graph, problems } = buildGraph([
    project('lamp', { builtWith: ['wax'], related: [{ project: 'clock', relation: 'feeds', note: 'n' }] }, ['wax', 'wax']),
    project('clock'),
    item('wax', ['lamp']),
  ]);
  assert.deepEqual(problems, []);
  assert.deepEqual(graph.linksFrom('lamp').map((e) => `${e.type}:${e.to}`), ['builtWith:wax', 'relation:clock', 'body:wax']);
  assert.deepEqual(graph.linksTo('lamp').map((e) => `${e.type}:${e.from}`), ['body:wax']);
  assert.deepEqual(graph.usedIn('wax'), ['lamp']);
  assert.deepEqual(graph.relationsOf('lamp'), [{ slug: 'clock', relation: 'feeds', reverse: false, label: 'Feeds', note: 'n' }]);
  assert.deepEqual(graph.relationsOf('clock'), [{ slug: 'lamp', relation: 'feeds', reverse: true, label: 'Fed by', note: 'n' }]);
});

test('groups pages by category, sorted by title', () => {
  const { graph } = buildGraph([project('b', { title: 'Bee' }), project('a', { title: 'Ant', categories: ['things', 'desk-toys'] })]);
  assert.deepEqual(graph.categories.map((c) => [c.title, c.members.map((m) => m.slug)]), [
    ['Desk toys', ['a']],
    ['Things', ['a', 'b']],
  ]);
});

test('rejects an unknown item', () => {
  assert.deepEqual(problemsOf([project('a', { builtWith: ['nope'] })]), ['projects/a/index.md: builtWith[0]: unknown slug "nope"']);
});

test('rejects a project listed as an item', () => {
  assert.deepEqual(problemsOf([project('a', { builtWith: ['b'] }), project('b')]), ['projects/a/index.md: builtWith[0]: "b" is not in items']);
});

test('rejects an unknown or non-project relation target', () => {
  assert.deepEqual(
    problemsOf([project('a', { related: [{ project: 'nope', relation: 'feeds' }, { project: 'i', relation: 'feeds' }] }), item('i')]),
    [
      'projects/a/index.md: related[0].project: unknown slug "nope"',
      'projects/a/index.md: related[1].project: "i" is not in projects',
    ],
  );
});

test('rejects an unknown link in a body', () => {
  assert.deepEqual(problemsOf([item('a', ['nope'])]), ['items/a/index.md: body: unknown slug "nope"']);
});

test('rejects self-links', () => {
  assert.deepEqual(problemsOf([project('a', { related: [{ project: 'a', relation: 'feeds' }] }, ['a'])]), [
    'projects/a/index.md: related[0].project: "a" links to itself',
    'projects/a/index.md: body: "a" links to itself',
  ]);
});

test('rejects a slug used twice', () => {
  assert.deepEqual(problemsOf([project('a'), item('a')]), [
    'projects/a/index.md: folder name: duplicate slug "a", already used by items/a/index.md',
  ]);
});

test('rejects an invalid slug', () => {
  assert.match(problemsOf([item('Bad_Name')])[0]!, /not a valid slug/);
});

test('rejects an unknown featured project', () => {
  assert.deepEqual(problemsOf([item('i')], ['i']), ['site.json: featured[0]: unknown project "i"']);
});
