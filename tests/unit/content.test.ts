import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { bodyRefs } from '../../src/lib/body.ts';
import { resolveContentDir } from '../../src/lib/content-dir.ts';
import { readContent } from '../../src/lib/content-index.ts';
import { buildGraph, formatProblem } from '../../src/lib/graph.ts';
import { itemKinds, relations, statuses, visibilities } from '../../src/lib/schema.ts';

const root = fileURLToPath(new URL('../..', import.meta.url));
const temp = mkdtempSync(path.join(tmpdir(), 'porcupedia [01] '));
after(() => rmSync(temp, { recursive: true, force: true }));

const write = (file: string, text: string) => {
  mkdirSync(path.dirname(path.join(temp, file)), { recursive: true });
  writeFileSync(path.join(temp, file), text);
};

test('reads links and images but not code', () => {
  const refs = bodyRefs('[[a]] and [[b|Bee]] `[[c]]`\n\n```\n[[d]]\n```\n\n![alt](./x.png)\n\n| h |\n| - |\n| [[e\\|E]] |\n');
  assert.deepEqual(refs.links, ['a', 'b', 'e']);
  assert.deepEqual(refs.images, [{ src: './x.png', alt: 'alt' }]);
});

test('uses content/ only when it has a project', () => {
  write('repo/sample-content/.keep', '');
  write('repo/content/items/only-an-item/index.md', '');
  const repo = path.join(temp, 'repo');
  assert.equal(resolveContentDir(repo, '').relative, './sample-content');
  write('repo/content/projects/real/index.md', '');
  assert.equal(resolveContentDir(repo, '').relative, './content');
  assert.equal(resolveContentDir(repo, './sample-content').isSample, true);
  assert.throws(() => resolveContentDir(repo, './missing'), /Content folder not found/);
});

test('lists every problem at once', () => {
  write('bad/projects/one/index.md', '---\ntitle: One\nstatus: lost\nicon: ./none.png\n---\n[[nowhere]] ![](./none.png)\n');
  write('bad/items/two/index.md', '---\ntitle: Two\nsummary: S\nkind: concept\nextra: 1\n---\n');
  write('bad/projects/_draft/index.md', 'ignored');
  const { pages, site, problems } = readContent(path.join(temp, 'bad'));
  const all = [...problems, ...buildGraph(pages, site).problems].map(formatProblem).join('\n');
  for (const expected of [
    /items\/two\/index\.md: frontmatter: Unrecognized key/,
    /projects\/one\/index\.md: summary:/,
    /projects\/one\/index\.md: status:/,
    /projects\/one\/index\.md: body: missing file "\.\/none\.png"/,
    /projects\/one\/index\.md: body: image "\.\/none\.png" has no alt text/,
    /projects\/one\/index\.md: body: unknown slug "nowhere"/,
  ]) {
    assert.match(all, expected);
  }
  assert.equal(pages.length, 2);
});

test('the sample set is valid and covers every value', () => {
  const { pages, site, problems } = readContent(path.join(root, 'sample-content'));
  const built = buildGraph(pages, site);
  assert.deepEqual([...problems, ...built.problems], []);
  assert.equal(pages.filter((p) => p.collection === 'projects').length >= 6, true);
  assert.equal(pages.filter((p) => p.collection === 'items').length >= 8, true);
  const data = pages.map((p) => p.data as unknown as Record<string, string>);
  const has = (key: string, values: readonly string[]) =>
    values.filter((v) => !data.some((d) => d[key] === v));
  assert.deepEqual(has('status', statuses), []);
  assert.deepEqual(has('visibility', visibilities), []);
  assert.deepEqual(has('kind', itemKinds), []);
  const used = pages.flatMap((p) => p.data.related?.map((r) => r.relation) ?? []);
  assert.deepEqual(relations.filter((r) => !used.includes(r)), []);
});
