import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { readContent } from '../../src/lib/content-index.ts';
import { buildGraph } from '../../src/lib/graph.ts';
import { publish } from '../../src/lib/publish.ts';

const temp = mkdtempSync(path.join(tmpdir(), 'publish-'));
after(() => rmSync(temp, { recursive: true, force: true }));

let count = 0;
function content(files: Record<string, string>): string {
  const dir = path.join(temp, String(count++));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    writeFileSync(path.join(dir, name), text);
  }
  return dir;
}

const project = (title: string, extra = '', body = '') =>
  `---\ntitle: ${title}\nsummary: A thing.\nkind: app\nstatus: active\nvisibility: public\ncategories: [things]\n${extra}---\n\n${body}\n`;
const config = { rule: 'listed' as const, include: ['shown'], exclude: [], credits: false, hide: [] as string[], allowMentions: [] };
const files = (extra = '', body = '') => ({
  'projects/shown/index.md': project('Shown', extra, body),
  'projects/hush/index.md': project('Quiet Harbour'),
  'projects/hush/secret.png': 'x',
  'site.json': '{ "featured": ["hush", "shown"] }',
});

test('the sample set keeps its public projects and stays valid', () => {
  const to = path.join(temp, 'sample');
  const { included, excluded } = publish(path.resolve('sample-content'), to);
  assert.ok(included.includes('projects/tide-clock'));
  assert.ok(excluded.includes('projects/moth-post'));
  const { pages, site, problems } = readContent(to);
  assert.deepEqual([...problems, ...buildGraph(pages, site).problems], []);
  assert.ok(!readFileSync(path.join(to, 'projects/tide-clock/index.md'), 'utf8').includes('moth-post'));
});

test('a left-out page leaves no trace in relations, featured or files', () => {
  const to = path.join(temp, 'out');
  publish(content(files('related:\n  - { project: hush, relation: feeds }\ncredits:\n  - { name: Sam Example }\n')), to, config);
  const page = readFileSync(path.join(to, 'projects/shown/index.md'), 'utf8');
  assert.doesNotMatch(page, /hush|Sam Example/);
  assert.doesNotMatch(readFileSync(path.join(to, 'site.json'), 'utf8'), /hush/);
  assert.ok(!existsSync(path.join(to, 'projects/hush')));
});

test('text that still names a left-out page stops the build', () => {
  for (const body of ['See [[hush]].', 'See [there](/wiki/hush/).', 'Like quiet\nharbour.']) {
    const to = path.join(temp, 'leak');
    assert.throws(() => publish(content(files('', body)), to, config), /names "/, body);
    assert.ok(!existsSync(to));
  }
});

test('private blocks are cut, and public.md replaces the page', () => {
  const to = path.join(temp, 'cut');
  publish(content(files('', 'Open.<!-- private --> Quiet Harbour.<!-- /private --><!-- hush -->')), to, config);
  assert.doesNotMatch(readFileSync(path.join(to, 'projects/shown/index.md'), 'utf8'), /Harbour|hush/);

  const replaced = content({ ...files('', 'Quiet Harbour.'), 'projects/shown/public.md': project('Shown', '', 'Safe.') });
  publish(replaced, to, config);
  assert.match(readFileSync(path.join(to, 'projects/shown/index.md'), 'utf8'), /Safe\./);
});

test('nothing is public without a rule, and a page cannot borrow another folder', () => {
  const to = path.join(temp, 'no');
  assert.throws(() => publish(content(files()), to), /Nothing is public/);
  assert.throws(() => publish(content(files('icon: ../hush/secret.png\n')), to, config), /outside/);
});

test('a hidden name takes its links with it, and cannot stay in text', () => {
  const to = path.join(temp, 'hide');
  const extra = 'links:\n  - { label: Source, url: "https://example.com/SamExample/thing" }\n';
  publish(content(files(extra)), to, { ...config, hide: ['samexample'] });
  assert.doesNotMatch(readFileSync(path.join(to, 'projects/shown/index.md'), 'utf8'), /SamExample/);
  assert.throws(() => publish(content(files('', 'With SamExample.')), to, { ...config, hide: ['samexample'] }), /names "/);
});
