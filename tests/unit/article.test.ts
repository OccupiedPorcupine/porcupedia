import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contents, sectionId } from '../../src/components/article/contents.ts';
import { month } from '../../src/components/article/format.ts';
import { enhance, splitLead } from '../../src/components/article/html.ts';

const h = (depth: number, slug: string) => ({ depth, slug, text: slug });

test('nests ### under ## and appends the added sections', () => {
  const entries = contents([h(2, 'a'), h(3, 'b'), h(4, 'c'), h(2, 'footnote-label')], [{ id: 'recipe', text: 'Recipe' }]);
  assert.deepEqual(entries.map((e) => [e.id, e.children.map((c) => c.id)]), [['a', ['b']], ['recipe', []]]);
});

test('keeps added section ids clear of the body headings', () => {
  assert.equal(sectionId('gallery', [h(2, 'gallery'), h(2, 'gallery-2')]), 'gallery-3');
});

test('writes months in words', () => {
  assert.equal(month('2030-01'), 'January 2030');
});

test('adds heading anchors and reachable scroll regions', () => {
  const out = enhance('<h2 id="a">A <a href="/x/">"b"</a></h2><table><thead></thead></table><pre><code>x</code></pre>');
  assert.match(out, /<a class="anchor" href="#a" aria-label="Link to section: A &quot;b&quot;" data-pagefind-ignore>#<\/a><\/h2>/);
  assert.match(out, /<div class="table-scroll" tabindex="0" role="region" aria-label="Table 1"><table><thead><\/thead><\/table><\/div>/);
  assert.match(out, /<pre tabindex="0" role="region" aria-label="Code 1"><code>/);
});

test('leaves the hidden footnote heading alone', () => {
  const html = '<h2 class="sr-only" id="footnote-label">Footnotes</h2>';
  assert.equal(enhance(html), html);
});

test('splits off an opening paragraph only', () => {
  assert.deepEqual(splitLead('<p>a</p>\n<p>b</p>'), ['<p>a</p>', '\n<p>b</p>']);
  assert.deepEqual(splitLead('<h2 id="a">A</h2><p>b</p>'), ['', '<h2 id="a">A</h2><p>b</p>']);
});
