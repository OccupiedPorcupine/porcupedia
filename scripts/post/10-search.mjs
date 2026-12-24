// Builds the Pagefind index from the finished article pages, and writes the
// code that the header opens search with.
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import * as pagefind from 'pagefind';
import ts from 'typescript';
import { resolveContentDir } from '../../src/lib/content-dir.ts';
import { listPages, splitFrontmatter } from '../../src/lib/content-index.ts';
import { href } from '../../src/lib/graph.ts';
import { out as dist } from '../output.mjs';
import { root } from '../run.mjs';

const output = path.join(dist, 'pagefind');

const escape = (value) =>
  String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const meta = (key, value) => `<span data-pagefind-meta="${key}[data-value]" data-value="${escape(value)}"></span>`;
const filter = (key, value) => `<span data-pagefind-filter="${key}[data-value]" data-value="${escape(value)}"></span>`;

function check({ errors }) {
  if (errors.length > 0) throw new Error(`Pagefind: ${errors.join('; ')}`);
}

/** Kind, status, category and summary come from the frontmatter, not the layout. */
function tags(data) {
  const fields = [meta('summary', data.summary), meta('kind', data.kind), filter('kind', data.kind)];
  if (data.status) fields.push(filter('status', data.status));
  for (const category of new Set(data.categories ?? [])) fields.push(filter('category', category));
  return fields.join('');
}

const created = await pagefind.createIndex({
  forceLanguage: 'en',
  // Article text only: the boxes around it repeat other pages' names.
  excludeSelectors: [
    '.infobox',
    '.categories',
    // Whole sections, so that their headings do not end up in excerpts.
    ...['recipe', 'related', 'used-in'].map((id) => `section[aria-labelledby="${id}"]`),
  ],
});
check(created);
const { index } = created;

const pages = listPages(resolveContentDir(root).dir);
for (const page of pages) {
  const url = href(page);
  const html = readFileSync(path.join(dist, url, 'index.html'), 'utf8');
  const marked = html.replace(/<main\b[^>]*\sdata-pagefind-body[^>]*>/, (open) => {
    return open + tags(splitFrontmatter(readFileSync(page.path, 'utf8')).data);
  });
  if (marked === html) throw new Error(`No searchable body in ${url}`);
  check(await index.addHTMLFile({ url, content: marked }));
}

rmSync(output, { recursive: true, force: true });
check(await index.writeFiles({ outputPath: output }));
await pagefind.close();

// The default interface is not used, so it is not published.
for (const name of ['ui', 'modular-ui', 'component-ui']) {
  for (const extension of ['js', 'css']) rmSync(path.join(output, `pagefind-${name}.${extension}`), { force: true });
}
rmSync(path.join(output, 'pagefind-highlight.js'), { force: true });
console.log(`Search index: ${pages.length} pages`);

// It imports nothing, so compiling the one file is the whole build.
const source = readFileSync(path.join(root, 'src', 'scripts', 'search.ts'), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, removeComments: true },
});
writeFileSync(path.join(dist, 'search-ui.js'), outputText);
