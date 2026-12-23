import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { markdownToHtml } from 'satteri';
import { lineOf, wikilinks } from '../../src/lib/wikilinks.ts';

const content = fileURLToPath(new URL('../../sample-content', import.meta.url));
const from = pathToFileURL(path.join(content, 'projects', 'tide-clock', 'index.md'));

const render = async (markdown: string): Promise<string> =>
  (await markdownToHtml(markdown, { mdastPlugins: [wikilinks(content)], fileURL: from })).html;

/** href and visible text of each wiki link. */
const links = (html: string) =>
  [...html.matchAll(/<a class="wikilink" href="([^"]+)">(.*?)<\/a>/g)].map((m) => [m[1], m[2]!.replace(/<[^>]*>/g, '')]);

test('links carry a sprite, the title and the summary', async () => {
  const html = await render('[[candle]]');
  assert.deepEqual(links(html), [['/item/candle/', 'Candle']]);
  assert.match(html, /<svg class="icon"[^>]*data-title="Candle" data-summary="A stick of wax with a wick\."><path d="M/);
});

test("a page's own icon is used instead of a sprite", async () => {
  const html = await render('[[paper]]');
  assert.match(html, /<img [^>]*src="\.\.\/\.\.\/items\/paper\/icon\.png"[^>]*>/);
  assert.match(html, /<img [^>]*class="icon"/);
  assert.doesNotMatch(html, /<svg/);
});

test('links work in lists, tables, headings and emphasis, several to a line', async () => {
  const html = await render(
    '## About [[candle]]\n\n- [[candle|one]] and [[tide-clock|two]], then [[moth-post]]\n\n| a |\n| - |\n| [[candle\\|in a table]] |\n\n*[[candle|slanted]]* and **[[candle|bold]]**\n',
  );
  assert.deepEqual(links(html).map((l) => l[1]), ['Candle', 'one', 'two', 'Moth Post', 'in a table', 'slanted', 'bold']);
  assert.match(html, /<li>.*then <a class="wikilink"/s);
  assert.match(html, /<em><a class="wikilink"/);
});

test('code is left as typed', async () => {
  const html = await render('`[[candle]]` and\n\n```\n[[nope]]\n```\n\n    [[nope]]\n');
  assert.equal(links(html).length, 0);
  assert.match(html, /<code>\[\[candle\]\]<\/code>/);
});

test('link text is escaped', async () => {
  const html = await render('[[candle|a < b & "c"]]');
  assert.doesNotMatch(html, /a < b/);
  assert.match(html, /a &(lt|#x3C|#60);/i);
});

test('an unknown slug fails with the file', async () => {
  await assert.rejects(async () => render('[[nope]]'), /projects\/tide-clock\/index\.md.*unknown slug "nope"/);
});

test('finds the line of a link, skipping code', () => {
  const source = '---\ntitle: A\n---\n\n```\n[[x]]\n```\n`[[x]]`\ntext [[x]]\n';
  assert.equal(lineOf(source, '[[x]]'), 9);
});
